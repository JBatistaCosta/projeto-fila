import { formatTimestamp } from '../../utils/helpers.js';

export const inpatient = (patients, userUid, state) => {
    const admissions = state.activeInpatients || [];
    const waitlist = patients.filter(p => p.status === 'aguardando-internamento');
    const hospitalLocations = state.hospitalLocations || [];
    const instId = state.establishmentId || 'default';

    // --- Use is_bed flag instead of hardcoded type check ---
    const rawBeds = hospitalLocations.filter(loc => loc.is_bed === true);

    // --- Resolve sector ancestor: walk up parent chain until finding a WARD/FLOOR/BUILDING ---
    const sectorTypeCodes = ['WARD', 'FLOOR', 'BUILDING', 'HOSPITAL', 'CLINIC'];
    const findSectorAncestor = (bed) => {
        let current = bed;
        let visited = new Set();
        while (current && current.parent_id && !visited.has(current.parent_id)) {
            visited.add(current.parent_id);
            const parent = hospitalLocations.find(l => l.id === current.parent_id);
            if (!parent) break;
            if (sectorTypeCodes.some(code => (parent.type_code || '').includes(code))) {
                return parent;
            }
            current = parent;
        }
        // Fallback: use direct parent
        if (bed.parent_id) {
            const directParent = hospitalLocations.find(l => l.id === bed.parent_id);
            if (directParent) return directParent;
        }
        return null;
    };

    // --- Sector filter: load saved preferences from localStorage ---
    const storageKey = `bedmap_sectors_${instId}`;
    let savedSectors = null;
    try {
        const raw = localStorage.getItem(storageKey);
        if (raw) savedSectors = JSON.parse(raw);
    } catch (e) { /* ignore parse errors */ }

    // --- View mode: 'table' | 'grid' ---
    const viewModeKey = `inpatient_view_mode_${instId}`;
    const viewMode = localStorage.getItem(viewModeKey) || 'table';

    // --- Selection state ---
    if (!window._inpatientSelected) window._inpatientSelected = new Set();
    const selMode = !!window._inpatientSelMode;
    const selected = window._inpatientSelected;

    // --- Group beds by resolved sector ---
    const sectorMap = new Map(); // sectorId -> { name, beds[] }
    const unassignedBeds = [];

    rawBeds.forEach(bed => {
        const admission = admissions.find(a => a.bed === bed.id);
        let status = 'livre';
        if (admission) {
            status = 'ocupado';
        } else if (bed.hygiene_status === 'DIRTY' || (state.config && state.config.dirtyBeds && state.config.dirtyBeds.includes(bed.id))) {
            status = 'sujo';
        } else if (bed.hygiene_status === 'CLEANING' || (state.config && state.config.cleaningBeds && state.config.cleaningBeds.includes(bed.id))) {
            status = 'higienizacao';
        }

        const bedObj = { id: bed.id, label: bed.name, status, admission, type_code: bed.type_code };

        const sector = findSectorAncestor(bed);
        if (sector) {
            if (!sectorMap.has(sector.id)) {
                sectorMap.set(sector.id, { name: sector.name, beds: [] });
            }
            sectorMap.get(sector.id).beds.push(bedObj);
        } else {
            unassignedBeds.push(bedObj);
        }
    });

    // Build sector list for filter
    const allSectors = Array.from(sectorMap.entries()).map(([id, data]) => ({ id, name: data.name, bedCount: data.beds.length }));
    allSectors.sort((a, b) => a.name.localeCompare(b.name));

    // Determine which sectors are visible
    const visibleSectorIds = savedSectors && Array.isArray(savedSectors)
        ? new Set(savedSectors)
        : new Set(allSectors.map(s => s.id)); // All visible by default

    const TOTAL_BEDS = rawBeds.length;

    // --- Status Styles ---
    const getStatusStyles = (status) => {
        if (status === 'livre') return 'border-emerald-200 bg-emerald-50 hover:border-emerald-400';
        if (status === 'ocupado') return 'border-blue-300 bg-blue-50';
        if (status === 'higienizacao') return 'border-yellow-300 bg-yellow-50';
        if (status === 'sujo') return 'border-amber-700/50 bg-amber-900/10';
        return 'border-gray-200 bg-gray-50';
    };

    const getStatusBadge = (status) => {
        if (status === 'livre') return '<span class="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded shadow-sm border border-emerald-200">Livre</span>';
        if (status === 'ocupado') return '<span class="text-[10px] font-bold uppercase tracking-wider text-blue-600 bg-blue-100 px-2 py-0.5 rounded shadow-sm border border-blue-200">Ocupado</span>';
        if (status === 'higienizacao') return '<span class="text-[10px] font-bold uppercase tracking-wider text-yellow-700 bg-yellow-200 px-2 py-0.5 rounded shadow-sm border border-yellow-300 animate-pulse">Limpando</span>';
        if (status === 'sujo') return '<span class="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-200 px-2 py-0.5 rounded shadow-sm border border-amber-300 text-center">Aguardando<br>Limpeza</span>';
        return '';
    };

    // --- Render individual bed card (grid view) ---
    const renderBed = (bed) => {
        let contentHtml = '';

        if (bed.status === 'ocupado' && bed.admission) {
            const adm = bed.admission;
            let timeStr = '--';
            if (adm.admissionDate?.seconds) {
                const secs = adm.admissionDate.seconds;
                const diffMins = Math.floor((Date.now() - secs * 1000) / 60000);
                const hours = Math.floor(diffMins / 60);
                const days = Math.floor(hours / 24);
                const label = days > 0 ? `${days}d ${hours % 24}h` : `${hours}h ${diffMins % 60}m`;
                timeStr = `<span data-wait-from="${secs}" data-wait-format="long">${label}</span>`;
            }

            const isSelected = selected.has(adm.id);

            contentHtml = `
                 <div class="mt-2 p-2 bg-white rounded-lg border shadow-sm cursor-grab active:cursor-grabbing border-blue-200 hover:shadow-md transition ${isSelected ? 'ring-2 ring-blue-500' : ''}"
                      draggable="true"
                      ondragstart="event.dataTransfer.setData('text/plain', '${adm.id}'); event.dataTransfer.effectAllowed='move'; this.style.opacity='0.5';"
                      ondragend="this.style.opacity='1';">
                     ${selMode ? `
                     <div class="flex items-center gap-2 mb-2 pb-2 border-b border-slate-100">
                         <input type="checkbox" ${isSelected ? 'checked' : ''}
                             onchange="window._inpatientToggleSelect('${adm.id}', this.checked)"
                             class="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer">
                         <span class="text-[10px] text-slate-500">Selecionar</span>
                     </div>` : ''}
                     <p class="font-bold text-slate-800 text-sm truncate" title="${adm.patientName}">${adm.patientName}</p>
                     <div class="text-[10px] text-slate-500 mt-1 flex justify-between items-center bg-slate-50 px-1 py-0.5 rounded border border-slate-100">
                        <span class="font-semibold text-blue-600 flex items-center gap-1">⌚ ${timeStr}</span>
                        <span class="truncate max-w-[80px]" title="${adm.doctorName || ''}">Dr(a). ${adm.doctorName ? adm.doctorName.split(' ')[0] : '-'}</span>
                     </div>
                     <div class="mt-2 pt-2 border-t border-slate-100 flex gap-1 justify-end flex-wrap">
                         <button data-action="print-aih" data-id="${adm.patientId}" class="text-[10px] px-2 py-1 bg-violet-100 hover:bg-violet-200 text-violet-700 font-bold rounded" title="Imprimir Laudo AIH">AIH</button>
                         <button onclick="window.openDischargeModal('${adm.id}')" class="text-[10px] px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded" title="Dar Alta / Transferência">ALTA</button>
                         <button onclick="window.openPatientChart('${adm.patientId}')" class="text-[10px] px-2 py-1 bg-blue-100 hover:bg-blue-200 text-blue-700 font-bold rounded" title="Ver Prontuário">PRONTUÁRIO</button>
                     </div>
                 </div>
             `;
        } else if (bed.status === 'livre') {
            contentHtml = `
                <div class="mt-4 flex flex-col items-center justify-center opacity-50">
                    <span class="text-3xl text-emerald-500/50">🛏️</span>
                    <span class="text-xs font-bold text-emerald-600 mt-1">Disponível</span>
                    <button onclick="window.openAdmissionModal(null, '${bed.id}')" class="mt-2 text-[10px] w-full px-2 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-sm transition">+ ADMITIR AQUI</button>
                </div>
            `;
        } else if (bed.status === 'higienizacao') {
            contentHtml = `
                <div class="mt-4 flex flex-col items-center justify-center opacity-70">
                    <span class="text-3xl">🧼</span>
                    <span class="text-xs font-bold text-yellow-700 mt-1 uppercase tracking-wider">Equipe no Local</span>
                </div>
            `;
        } else if (bed.status === 'sujo') {
            contentHtml = `
                <div class="mt-4 flex flex-col items-center justify-center opacity-90">
                    <span class="text-3xl mb-1">🧹</span>
                    <span class="text-xs font-bold text-amber-800 mt-1 uppercase">Sujo</span>
                     <button onclick="window.startBedCleaning('${bed.id}')" class="mt-3 text-[10px] px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-lg shadow-sm transition">INICIAR LIMPEZA</button>
                </div>
            `;
        }

        return `
            <div class="border-2 rounded-xl p-3 flex flex-col transition-all duration-200 ${getStatusStyles(bed.status)}"
                 ondragover="event.preventDefault(); this.classList.add('border-blue-400', 'bg-blue-50')"
                 ondragleave="this.classList.remove('border-blue-400', 'bg-blue-50')"
                 ondrop="event.preventDefault(); this.classList.remove('border-blue-400', 'bg-blue-50'); window.inpatientDropBed(event, '${bed.id}');">
                <div class="flex justify-between items-start">
                    <h3 class="font-black text-slate-700">${bed.label}</h3>
                    ${getStatusBadge(bed.status)}
                </div>
                <div class="flex-1">
                    ${contentHtml}
                </div>
            </div>
        `;
    };

    // --- Render expanded admissions TABLE ---
    const renderAdmissionsTable = () => {
        if (admissions.length === 0) {
            return `
                <div class="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col items-center justify-center p-16 text-center">
                    <span class="text-5xl mb-4 opacity-30">🛏️</span>
                    <h3 class="text-lg font-bold text-slate-600 mb-1">Nenhum paciente internado</h3>
                    <p class="text-sm text-slate-400">Quando pacientes forem admitidos, aparecerão aqui.</p>
                </div>
            `;
        }

        const allSelected = admissions.length > 0 && admissions.every(a => selected.has(a.id));

        const typeColors = {
            'Clinico':    'bg-blue-50 text-blue-700 border-blue-200',
            'Cirurgico':  'bg-red-50 text-red-700 border-red-200',
            'Pediatrico': 'bg-green-50 text-green-700 border-green-200',
            'Obstetrico': 'bg-pink-50 text-pink-700 border-pink-200',
        };

        // Sort: by sector name then by admission date (oldest first)
        const enriched = admissions.map(adm => {
            const bed = rawBeds.find(b => b.id === adm.bed);
            const sector = bed ? findSectorAncestor(bed) : null;
            return { adm, bed, sector, sectorName: sector?.name || 'Sem Setor' };
        }).sort((a, b) => {
            const sc = a.sectorName.localeCompare(b.sectorName);
            if (sc !== 0) return sc;
            return (a.adm.admissionDate?.seconds || 0) - (b.adm.admissionDate?.seconds || 0);
        });

        const rows = enriched.map(({ adm, bed, sector, sectorName }) => {
            let timeStr = '--';
            let admDateStr = '';
            if (adm.admissionDate?.seconds) {
                const secs = adm.admissionDate.seconds;
                const diffMins = Math.floor((Date.now() - secs * 1000) / 60000);
                const hours = Math.floor(diffMins / 60);
                const days = Math.floor(hours / 24);
                timeStr = days > 0 ? `${days}d ${hours % 24}h` : `${hours}h ${diffMins % 60}m`;
                admDateStr = new Date(secs * 1000).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
            }

            const isSelected = selected.has(adm.id);
            const typeColor = typeColors[adm.type] || 'bg-slate-50 text-slate-600 border-slate-200';

            return `
                <tr class="border-b border-slate-100 hover:bg-slate-50/80 transition-colors ${isSelected ? 'bg-blue-50 hover:bg-blue-50' : ''}">
                    ${selMode ? `
                    <td class="py-3.5 pl-4 pr-2 w-10">
                        <input type="checkbox" ${isSelected ? 'checked' : ''}
                            onchange="window._inpatientToggleSelect('${adm.id}', this.checked)"
                            class="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer">
                    </td>` : ''}
                    <td class="py-3.5 px-4">
                        <div class="font-bold text-slate-800 text-sm">${bed?.name || adm.bed || '—'}</div>
                        <div class="text-[10px] text-slate-400 mt-0.5 font-medium">${sectorName}</div>
                    </td>
                    <td class="py-3.5 px-4 min-w-[180px]">
                        <div class="font-semibold text-slate-800 leading-tight">${adm.patientName}</div>
                        ${adm.patientCpf ? `<div class="text-[10px] text-slate-400 font-mono mt-0.5">${adm.patientCpf}</div>` : ''}
                    </td>
                    <td class="py-3.5 px-4">
                        <span class="text-xs font-bold px-2 py-1 rounded-full border ${typeColor}">${adm.type || '—'}</span>
                    </td>
                    <td class="py-3.5 px-4">
                        <span class="font-mono text-sm font-bold text-violet-700">${adm.admissionCid || '—'}</span>
                    </td>
                    <td class="py-3.5 px-4 text-sm text-slate-600 whitespace-nowrap">
                        ${adm.doctorName ? `Dr(a). ${adm.doctorName.split(' ')[0]}` : '—'}
                    </td>
                    <td class="py-3.5 px-4 whitespace-nowrap">
                        <div class="text-sm font-bold text-blue-600 flex items-center gap-1">
                            <span>⌚</span>
                            <span data-wait-from="${adm.admissionDate?.seconds || ''}" data-wait-format="long">${timeStr}</span>
                        </div>
                        ${admDateStr ? `<div class="text-[10px] text-slate-400 mt-0.5">desde ${admDateStr}</div>` : ''}
                    </td>
                    <td class="py-3.5 px-4">
                        <div class="flex gap-1 justify-end">
                            <button data-action="print-aih" data-id="${adm.patientId}"
                                class="text-xs px-2.5 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-700 font-bold rounded-lg transition whitespace-nowrap" title="Imprimir AIH">
                                📋 AIH
                            </button>
                            <button onclick="window.openDischargeModal('${adm.id}')"
                                class="text-xs px-2.5 py-1.5 bg-slate-100 hover:bg-red-50 hover:text-red-700 text-slate-700 font-bold rounded-lg transition whitespace-nowrap border border-transparent hover:border-red-200" title="Alta individual">
                                Alta
                            </button>
                            <button onclick="window.openPatientChart('${adm.patientId}')"
                                class="text-xs px-2.5 py-1.5 bg-blue-100 hover:bg-blue-200 text-blue-700 font-bold rounded-lg transition" title="Prontuário">
                                📂
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

        return `
            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div class="overflow-x-auto">
                    <table class="w-full text-left border-collapse">
                        <thead>
                            <tr class="bg-slate-50 border-b-2 border-slate-200">
                                ${selMode ? `
                                <th class="py-3.5 pl-4 pr-2 w-10">
                                    <input type="checkbox" ${allSelected ? 'checked' : ''}
                                        onchange="window._inpatientSelectAll(this.checked)"
                                        class="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                                        title="Selecionar todos">
                                </th>` : ''}
                                <th class="py-3.5 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">Leito / Setor</th>
                                <th class="py-3.5 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Paciente</th>
                                <th class="py-3.5 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Tipo</th>
                                <th class="py-3.5 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider">CID</th>
                                <th class="py-3.5 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">Médico Resp.</th>
                                <th class="py-3.5 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">Internado há</th>
                                <th class="py-3.5 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right whitespace-nowrap">Ações</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rows}
                        </tbody>
                    </table>
                </div>
                <div class="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                    <span class="text-xs text-slate-400">${admissions.length} paciente${admissions.length !== 1 ? 's' : ''} internado${admissions.length !== 1 ? 's' : ''}</span>
                    ${selMode && selected.size > 0 ? `
                    <span class="text-xs font-bold text-blue-600">${selected.size} selecionado${selected.size > 1 ? 's' : ''}</span>
                    ` : ''}
                </div>
            </div>
        `;
    };

    // --- Waitlist ---
    let waitlistHtml = '';
    if (waitlist.length > 0) {
        waitlistHtml = `
            <div class="mb-6 bg-red-50 border-l-4 border-red-500 p-4 rounded-r-xl shadow-sm">
                <h3 class="text-red-800 font-bold flex items-center gap-2 mb-2">
                    <span>🚨</span> Pacientes Aguardando Vaga de Internamento (${waitlist.length})
                </h3>
                <div class="flex gap-3 overflow-x-auto pb-2 custom-scrollbar">
                    ${waitlist.map(w => `
                        <div class="min-w-[220px] bg-white border border-red-200 p-2 rounded-lg shadow-sm">
                            <p class="font-bold text-slate-800 text-sm truncate">${w.name}</p>
                            <p class="text-xs text-slate-500 mt-1">Chegada: ${formatTimestamp(w.receptionTimestamp)}</p>
                            ${w.aihData?.cidPrincipal ? `<p class="text-[10px] text-violet-700 font-bold mt-0.5">CID: ${w.aihData.cidPrincipal} — ${w.aihData.clinica || ''}</p>` : ''}
                            <div class="mt-2 flex gap-1">
                                <button onclick="window.openAdmissionModal('${w.id}')" class="flex-1 text-xs font-bold bg-red-100 hover:bg-red-200 text-red-700 py-1.5 rounded transition">
                                    🛏️ Admissão
                                </button>
                                <button data-action="print-aih" data-id="${w.id}" class="text-xs font-bold bg-violet-100 hover:bg-violet-200 text-violet-700 py-1.5 px-2 rounded transition" title="Imprimir Laudo AIH">
                                    📋 AIH
                                </button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    // --- Admission Modal ---
    const admissionModalHtml = `
        <div id="inpatient-admission-modal" class="hidden fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div class="bg-white rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 flex flex-col overflow-hidden animate-fade-in-up">
                <div class="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                    <h2 class="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <span class="text-blue-600">📥</span> Admissão de Paciente
                    </h2>
                    <button onclick="document.getElementById('inpatient-admission-modal').classList.add('hidden')" class="text-slate-400 hover:text-slate-600">
                        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
                </div>
                <div class="p-5 overflow-y-auto">
                    <div class="space-y-4">
                        <div>
                            <label class="block text-sm font-bold text-slate-700 mb-1">Paciente</label>
                            <select id="adm-patient-id" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500">
                                <option value="">-- Selecione o Paciente --</option>
                                ${waitlist.map(w => `<option value="${w.id}">${w.name} (CPF: ${w.cpf || 'SD'})</option>`).join('')}
                            </select>
                            <p class="text-[10px] text-slate-500 mt-1 italic">Vêm da fila "Aguardando Vaga".</p>
                        </div>
                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <label class="block text-sm font-bold text-slate-700 mb-1">Leito Físico</label>
                                <select id="adm-bed-id" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500">
                                    <option value="">-- N/A --</option>
                                    ${rawBeds.filter(b => !admissions.find(a => a.bed === b.id) && b.hygiene_status !== 'DIRTY' && b.hygiene_status !== 'CLEANING').map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                                </select>
                            </div>
                            <div>
                                <label class="block text-sm font-bold text-slate-700 mb-1">Tipo da Internação</label>
                                <select id="adm-type" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500">
                                    <option value="Clinico">Médica / Clínica</option>
                                    <option value="Cirurgico">Cirúrgica</option>
                                    <option value="Pediatrico">Pediátrica</option>
                                    <option value="Obstetrico">Obstétrica</option>
                                </select>
                            </div>
                        </div>
                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <label class="block text-sm font-bold text-slate-700 mb-1">Médico Responsável</label>
                                <input type="text" id="adm-doctor" value="${state.userTitle || ''}${state.userDisplayName || ''}" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500">
                            </div>
                            <div>
                                <label class="block text-sm font-bold text-slate-700 mb-1">CID Admissão</label>
                                <input type="text" id="adm-cid" placeholder="Ex: J18.9" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 uppercase">
                            </div>
                        </div>
                    </div>
                </div>
                <div class="p-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-3">
                    <button onclick="document.getElementById('inpatient-admission-modal').classList.add('hidden')" class="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 font-bold hover:bg-slate-100 transition">Cancelar</button>
                    <button data-action="inpatient-admit" class="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-sm transition">Finalizar Admissão</button>
                </div>
            </div>
        </div>
    `;

    // --- Sector Filter Dropdown ---
    const sectorFilterHtml = allSectors.length > 0 ? `
        <div class="relative" id="sector-filter-wrapper">
            <button onclick="document.getElementById('sector-filter-dropdown').classList.toggle('hidden')"
                class="bg-white border border-slate-200 hover:border-blue-400 text-slate-700 font-bold py-2 px-4 rounded-xl shadow-sm transition flex items-center gap-2 text-sm shrink-0">
                <svg class="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"></path></svg>
                Setores
                <span class="bg-blue-100 text-blue-700 text-[10px] font-black px-1.5 py-0.5 rounded-full">${visibleSectorIds.size}/${allSectors.length}</span>
            </button>
            <div id="sector-filter-dropdown" class="hidden absolute right-0 top-full mt-2 bg-white border border-slate-200 rounded-xl shadow-xl z-50 w-72 max-h-80 overflow-y-auto">
                <div class="p-3 border-b border-slate-100 flex justify-between items-center">
                    <span class="text-xs font-bold text-slate-500 uppercase tracking-wider">Filtrar Setores</span>
                    <div class="flex gap-1">
                        <button onclick="window.toggleAllSectors(true)" class="text-[10px] px-2 py-1 bg-blue-50 text-blue-600 font-bold rounded hover:bg-blue-100 transition">Todos</button>
                        <button onclick="window.toggleAllSectors(false)" class="text-[10px] px-2 py-1 bg-slate-50 text-slate-500 font-bold rounded hover:bg-slate-100 transition">Nenhum</button>
                    </div>
                </div>
                <div class="p-2 space-y-1">
                    ${allSectors.map(s => `
                        <label class="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-50 cursor-pointer transition group">
                            <input type="checkbox" value="${s.id}" ${visibleSectorIds.has(s.id) ? 'checked' : ''}
                                onchange="window.toggleSectorFilter('${s.id}', this.checked)"
                                class="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4">
                            <div class="flex-1 min-w-0">
                                <div class="text-sm font-semibold text-slate-700 truncate">${s.name}</div>
                                <div class="text-[10px] text-slate-400">${s.bedCount} leito${s.bedCount !== 1 ? 's' : ''}</div>
                            </div>
                        </label>
                    `).join('')}
                </div>
            </div>
        </div>
    ` : '';

    // --- Render grid wards (filtered, for grid view) ---
    let wardsHtml = '';
    const sortedSectorIds = Array.from(sectorMap.keys()).sort((a, b) => {
        const na = sectorMap.get(a).name;
        const nb = sectorMap.get(b).name;
        return na.localeCompare(nb);
    });

    sortedSectorIds.forEach(sectorId => {
        if (!visibleSectorIds.has(sectorId)) return;

        const sectorData = sectorMap.get(sectorId);
        const wardBeds = sectorData.beds;
        const occupiedCount = wardBeds.filter(b => b.status === 'ocupado').length;
        const occupancyPct = wardBeds.length > 0 ? Math.round((occupiedCount / wardBeds.length) * 100) : 0;

        let occupancyColor = 'text-emerald-600 bg-emerald-50 border-emerald-200';
        if (occupancyPct >= 80) occupancyColor = 'text-red-600 bg-red-50 border-red-200';
        else if (occupancyPct >= 50) occupancyColor = 'text-amber-600 bg-amber-50 border-amber-200';

        wardsHtml += `
            <div class="mb-8 last:mb-0">
                <div class="flex items-center justify-between mb-3 border-b border-blue-100 pb-2">
                    <h2 class="text-sm font-bold text-blue-800 uppercase tracking-widest flex items-center gap-2">
                        <span class="w-2 h-2 rounded-full bg-blue-500"></span>
                        ${sectorData.name} <span class="text-xs text-blue-400 font-normal normal-case">(${wardBeds.length} leitos)</span>
                    </h2>
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded border ${occupancyColor}">${occupancyPct}% ocupação</span>
                </div>
                <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 select-none xl:grid-cols-5 gap-4">
                    ${wardBeds.map(renderBed).join('')}
                </div>
            </div>
         `;
    });

    if (unassignedBeds.length > 0) {
        wardsHtml += `
            <div class="mb-8 last:mb-0 mt-8">
                <h2 class="text-sm font-bold text-slate-500 uppercase tracking-widest mb-3 flex items-center gap-2 border-b border-slate-200 pb-2">
                    <span class="w-2 h-2 rounded-full bg-slate-400"></span>
                    Leitos Avulsos (Sem Setor)
                </h2>
                <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 select-none xl:grid-cols-5 gap-4 opacity-80">
                    ${unassignedBeds.map(renderBed).join('')}
                </div>
            </div>
        `;
    }

    if (TOTAL_BEDS === 0) {
        wardsHtml = `
            <div class="flex flex-col items-center justify-center p-12 bg-white rounded-2xl border border-dashed border-slate-300 text-center">
                <i data-lucide="layout-grid" class="w-12 h-12 text-slate-300 mb-4"></i>
                <h3 class="text-lg font-bold text-slate-700 mb-2">Nenhum Leito Configurado</h3>
                <p class="text-slate-500 text-sm max-w-sm mb-6">A sua instituição ainda não possui leitos registrados na Estrutura Física. Marque locais como "Leito" usando os badges na árvore de estrutura.</p>
                <a href="/admin.html" class="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow-sm">Configurar Leitos no Painel Central</a>
            </div>
        `;
    }

    // --- Define window functions ---
    const allSectorIds = allSectors.map(s => s.id);

    window.toggleSectorFilter = function (sectorId, isChecked) {
        let current = [];
        try { current = JSON.parse(localStorage.getItem(storageKey)) || []; } catch (e) { }
        if (!Array.isArray(current) || current.length === 0) current = [...allSectorIds];
        if (isChecked && !current.includes(sectorId)) current.push(sectorId);
        else if (!isChecked) current = current.filter(id => id !== sectorId);
        localStorage.setItem(storageKey, JSON.stringify(current));
        if (window.renderCurrentView) window.renderCurrentView();
    };

    window.toggleAllSectors = function (selectAll) {
        localStorage.setItem(storageKey, JSON.stringify(selectAll ? [...allSectorIds] : []));
        if (window.renderCurrentView) window.renderCurrentView();
    };

    window._inpatientToggleSelect = function (admId, isChecked) {
        if (!window._inpatientSelected) window._inpatientSelected = new Set();
        if (isChecked) window._inpatientSelected.add(admId);
        else window._inpatientSelected.delete(admId);
        if (window.renderCurrentView) window.renderCurrentView();
    };

    window._inpatientSelectAll = function (checked) {
        if (!window._inpatientSelected) window._inpatientSelected = new Set();
        const adms = window.state?.activeInpatients || [];
        if (checked) adms.forEach(a => window._inpatientSelected.add(a.id));
        else window._inpatientSelected.clear();
        if (window.renderCurrentView) window.renderCurrentView();
    };

    window._inpatientSetView = function (mode) {
        localStorage.setItem(viewModeKey, mode);
        if (mode === 'grid') {
            // When switching to grid, exit selection mode
            window._inpatientSelMode = false;
            if (window._inpatientSelected) window._inpatientSelected.clear();
        }
        if (window.renderCurrentView) window.renderCurrentView();
    };

    window._inpatientToggleSelMode = function () {
        window._inpatientSelMode = !window._inpatientSelMode;
        if (!window._inpatientSelMode && window._inpatientSelected) {
            window._inpatientSelected.clear();
        }
        if (window.renderCurrentView) window.renderCurrentView();
    };

    // Close dropdown when clicking outside
    if (!window._sectorFilterClickHandler) {
        window._sectorFilterClickHandler = function (e) {
            const wrapper = document.getElementById('sector-filter-wrapper');
            const dropdown = document.getElementById('sector-filter-dropdown');
            if (wrapper && dropdown && !wrapper.contains(e.target)) {
                dropdown.classList.add('hidden');
            }
        };
        document.addEventListener('click', window._sectorFilterClickHandler);
    }

    // --- Header action buttons ---
    const viewToggleBtn = `
        <button onclick="window._inpatientSetView('${viewMode === 'table' ? 'grid' : 'table'}')"
            class="bg-white border border-slate-200 hover:border-blue-400 text-slate-700 font-bold py-2 px-4 rounded-xl shadow-sm transition flex items-center gap-2 text-sm shrink-0">
            ${viewMode === 'table'
                ? `<svg class="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"></path></svg> Mapa`
                : `<svg class="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h18M3 14h18M3 6h18M3 18h18"></path></svg> Lista`}
        </button>
    `;

    const selToggleBtn = viewMode === 'table' && admissions.length > 0 ? `
        <button onclick="window._inpatientToggleSelMode()"
            class="${selMode
                ? 'bg-blue-600 border-blue-700 text-white shadow-inner'
                : 'bg-white border-slate-200 hover:border-blue-400 text-slate-700'} border font-bold py-2 px-4 rounded-xl shadow-sm transition flex items-center gap-2 text-sm shrink-0">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
            ${selMode ? 'Cancelar seleção' : 'Selecionar'}
        </button>
    ` : '';

    const batchDischargeBtn = selMode && selected.size > 0 ? `
        <button onclick="window.inpatientBatchDischarge()"
            class="bg-red-600 hover:bg-red-700 border border-red-700 text-white font-bold py-2 px-5 rounded-xl shadow-md transition flex items-center gap-2 text-sm shrink-0 animate-pulse-once">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg>
            Encerrar (${selected.size})
        </button>
    ` : '';

    return `
        <div class="h-full flex flex-col bg-slate-50">
            <div class="p-4 lg:p-6 border-b bg-white flex flex-wrap justify-between items-center gap-3 shadow-sm shrink-0">
                <div class="flex items-center gap-3">
                    <div class="p-2.5 bg-blue-100 text-blue-600 rounded-xl">
                       <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"></path></svg>
                    </div>
                    <div>
                        <h1 class="text-xl lg:text-2xl font-black text-slate-800 tracking-tight">Enfermaria</h1>
                        <p class="text-xs text-slate-500 font-medium">Gestão de pacientes internados em tempo real.</p>
                    </div>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    ${batchDischargeBtn}
                    ${selToggleBtn}
                    ${viewToggleBtn}
                    ${viewMode === 'grid' ? sectorFilterHtml : ''}
                    <div class="bg-blue-50 text-blue-700 px-4 py-2 rounded-xl text-sm font-bold border border-blue-200 shadow-inner flex items-center gap-2 shrink-0">
                        <span>Ocupação:</span>
                        <span class="text-lg font-black">${TOTAL_BEDS > 0 ? Math.round((admissions.length / TOTAL_BEDS) * 100) : 0}%</span>
                        <span class="text-xs font-medium text-blue-500 ml-1">(${admissions.length} / ${TOTAL_BEDS})</span>
                    </div>
                    <button onclick="window.openAdmissionModal()" class="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-5 rounded-xl shadow-md transition flex items-center gap-2 border border-blue-500 shrink-0 text-sm">
                        <span class="text-base leading-none">+</span> Nova Admissão
                    </button>
                </div>
            </div>
            <div class="p-4 lg:p-6 flex-1 overflow-y-auto bg-slate-100">
                ${waitlistHtml}

                <div class="max-w-[1800px] mx-auto">
                    ${viewMode === 'table' ? renderAdmissionsTable() : wardsHtml}
                </div>
            </div>

            ${admissionModalHtml}
        </div>
    `;
};
