import { formatTimestamp } from '../../utils/helpers.js';

export const inpatient = (patients, userUid, state) => {
    // We expect state.activeInpatients to contain the current admissions
    const admissions = state.activeInpatients || [];

    // We also need the waitlist (status === 'aguardando-internamento')
    const waitlist = patients.filter(p => p.status === 'aguardando-internamento');

    // Mapeamento Dinâmico de Leitos baseados no "hospital_locations"
    const hospitalLocations = state.hospitalLocations || [];

    // Filtramos apenas locais que são do tipo 'Leito'
    const isBedType = (code) => code && (code.includes('BED') || code.includes('ICU') || code.includes('WARD') || code.includes('CRIB'));
    const rawBeds = hospitalLocations.filter(loc => isBedType(loc.type_code));

    // Agora agrupamos os leitos pelos seus "Pais" (Que são os Quartos / Alas / Enfermarias)
    const groupedBeds = {};
    const unassignedBeds = [];

    rawBeds.forEach(bed => {
        // Encontra o ocupante se houver
        const admission = admissions.find(a => a.bed === bed.id);

        // Define o status cruzando com o "bed_hygiene_status" ou "config"
        let status = 'livre';
        if (admission) {
            status = 'ocupado';
        } else if (bed.hygiene_status === 'DIRTY' || (state.config && state.config.dirtyBeds && state.config.dirtyBeds.includes(bed.id))) {
            status = 'sujo';
        } else if (bed.hygiene_status === 'CLEANING' || (state.config && state.config.cleaningBeds && state.config.cleaningBeds.includes(bed.id))) {
            status = 'higienizacao';
        }

        const bedObj = {
            id: bed.id,
            label: bed.name,
            status,
            admission
        };

        if (bed.parent_id) {
            if (!groupedBeds[bed.parent_id]) groupedBeds[bed.parent_id] = [];
            groupedBeds[bed.parent_id].push(bedObj);
        } else {
            unassignedBeds.push(bedObj);
        }
    });

    // Auxiliar: Buscar nome do "Pai"
    const getParentName = (parentId) => {
        const p = hospitalLocations.find(l => l.id === parentId);
        return p ? p.name : 'Ala Desconhecida';
    };

    const TOTAL_BEDS = rawBeds.length;

    const getStatusStyles = (status) => {
        if (status === 'livre') return 'border-emerald-200 bg-emerald-50 hover:border-emerald-400';
        if (status === 'ocupado') return 'border-indigo-300 bg-indigo-50';
        if (status === 'higienizacao') return 'border-yellow-300 bg-yellow-50';
        if (status === 'sujo') return 'border-amber-700/50 bg-amber-900/10';
        return 'border-gray-200 bg-gray-50';
    };

    const getStatusBadge = (status) => {
        if (status === 'livre') return '<span class="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded shadow-sm border border-emerald-200">Livre</span>';
        if (status === 'ocupado') return '<span class="text-[10px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-100 px-2 py-0.5 rounded shadow-sm border border-indigo-200">Ocupado</span>';
        if (status === 'higienizacao') return '<span class="text-[10px] font-bold uppercase tracking-wider text-yellow-700 bg-yellow-200 px-2 py-0.5 rounded shadow-sm border border-yellow-300 animate-pulse">Limpando</span>';
        if (status === 'sujo') return '<span class="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-200 px-2 py-0.5 rounded shadow-sm border border-amber-300 text-center">Aguardando<br>Limpeza</span>';
        return '';
    };

    const renderBed = (bed) => {
        let contentHtml = '';

        if (bed.status === 'ocupado' && bed.admission) {
            const adm = bed.admission;
            let timeStr = '--';
            if (adm.admissionDate?.seconds) {
                const diffMins = Math.floor((Date.now() - (adm.admissionDate.seconds * 1000)) / 60000);
                const hours = Math.floor(diffMins / 60);
                const days = Math.floor(hours / 24);
                if (days > 0) timeStr = `${days}d ${hours % 24}h`;
                else timeStr = `${hours}h ${diffMins % 60}m`;
            }

            contentHtml = `
                 <div class="mt-2 p-2 bg-white rounded-lg border shadow-sm cursor-grab active:cursor-grabbing border-indigo-200 hover:shadow-md transition"
                      draggable="true" 
                      ondragstart="event.dataTransfer.setData('text/plain', '${adm.id}'); event.dataTransfer.effectAllowed='move'; this.style.opacity='0.5';"
                      ondragend="this.style.opacity='1';">
                     <p class="font-bold text-slate-800 text-sm truncate" title="${adm.patientName}">${adm.patientName}</p>
                     <div class="text-[10px] text-slate-500 mt-1 flex justify-between items-center bg-slate-50 px-1 py-0.5 rounded border border-slate-100">
                        <span class="font-semibold text-indigo-600 flex items-center gap-1">⌚ ${timeStr}</span>
                        <span class="truncate max-w-[80px]" title="${adm.doctorName || ''}">Dr(a). ${adm.doctorName ? adm.doctorName.split(' ')[0] : '-'}</span>
                     </div>
                     <div class="mt-2 pt-2 border-t border-slate-100 flex gap-1 justify-end">
                         <button onclick="window.openDischargeModal('${adm.id}')" class="text-[10px] px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded" title="Dar Alta / Transferência">ALTA</button>
                         <button onclick="window.openPatientChart('${adm.patientId}')" class="text-[10px] px-2 py-1 bg-indigo-100 hover:bg-indigo-200 text-indigo-700 font-bold rounded" title="Ver Prontuário">PRONTUÁRIO</button>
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
                 ondragover="event.preventDefault(); this.classList.add('border-indigo-400', 'bg-indigo-50')"
                 ondragleave="this.classList.remove('border-indigo-400', 'bg-indigo-50')"
                 ondrop="event.preventDefault(); this.classList.remove('border-indigo-400', 'bg-indigo-50'); window.inpatientDropBed(event, '${bed.id}');">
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

    let waitlistHtml = '';
    if (waitlist.length > 0) {
        waitlistHtml = `
            <div class="mb-6 bg-red-50 border-l-4 border-red-500 p-4 rounded-r-xl shadow-sm">
                <h3 class="text-red-800 font-bold flex items-center gap-2 mb-2">
                    <span>🚨</span> Pacientes Aguardando Vaga de Internamento (${waitlist.length})
                </h3>
                <div class="flex gap-3 overflow-x-auto pb-2 custom-scrollbar">
                    ${waitlist.map(w => `
                        <div class="min-w-[200px] bg-white border border-red-200 p-2 rounded-lg shadow-sm">
                            <p class="font-bold text-slate-800 text-sm truncate">${w.name}</p>
                            <p class="text-xs text-slate-500 mt-1">Chegada: ${formatTimestamp(w.receptionTimestamp)}</p>
                            <button onclick="window.openAdmissionModal('${w.id}')" class="mt-2 w-full text-xs font-bold bg-red-100 hover:bg-red-200 text-red-700 py-1.5 rounded transition">
                                Admissão Rápida
                            </button>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    const admissionModalHtml = `
        <div id="inpatient-admission-modal" class="hidden fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div class="bg-white rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 flex flex-col overflow-hidden animate-fade-in-up">
                <div class="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                    <h2 class="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <span class="text-indigo-600">📥</span> Admissão de Paciente
                    </h2>
                    <button onclick="document.getElementById('inpatient-admission-modal').classList.add('hidden')" class="text-slate-400 hover:text-slate-600">
                        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
                </div>
                <div class="p-5 overflow-y-auto">
                    <div class="space-y-4">
                        <div>
                            <label class="block text-sm font-bold text-slate-700 mb-1">Paciente</label>
                            <select id="adm-patient-id" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500">
                                <option value="">-- Selecione o Paciente --</option>
                                ${waitlist.map(w => `<option value="${w.id}">${w.name} (CPF: ${w.cpf || 'SD'})</option>`).join('')}
                            </select>
                            <p class="text-[10px] text-slate-500 mt-1 italic">Vêm da fila "Aguardando Vaga".</p>
                        </div>
                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <label class="block text-sm font-bold text-slate-700 mb-1">Leito Físico</label>
                                <select id="adm-bed-id" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500">
                                    <option value="">-- N/A --</option>
                                    ${rawBeds.filter(b => !admissions.find(a => a.bed === b.id) && b.hygiene_status !== 'DIRTY' && b.hygiene_status !== 'CLEANING').map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                                </select>
                            </div>
                            <div>
                                <label class="block text-sm font-bold text-slate-700 mb-1">Tipo da Internação</label>
                                <select id="adm-type" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500">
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
                                <input type="text" id="adm-doctor" value="${state.userTitle || ''}${state.userDisplayName || ''}" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500">
                            </div>
                            <div>
                                <label class="block text-sm font-bold text-slate-700 mb-1">CID Admissão</label>
                                <input type="text" id="adm-cid" placeholder="Ex: J18.9" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500 uppercase">
                            </div>
                        </div>
                    </div>
                </div>
                <div class="p-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-3">
                    <button onclick="document.getElementById('inpatient-admission-modal').classList.add('hidden')" class="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 font-bold hover:bg-slate-100 transition">Cancelar</button>
                    <button data-action="inpatient-admit" class="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold shadow-sm transition">Finalizar Admissão</button>
                </div>
            </div>
        </div>
    `;

    // Render grouped wards
    let wardsHtml = '';

    // Ordered Parent Wards
    const parentIds = Object.keys(groupedBeds).sort();

    parentIds.forEach(parentId => {
        const wardBeds = groupedBeds[parentId];
        const wardName = getParentName(parentId);

        wardsHtml += `
            <div class="mb-8 last:mb-0">
                <h2 class="text-sm font-bold text-indigo-800 uppercase tracking-widest mb-3 flex items-center gap-2 border-b border-indigo-100 pb-2">
                    <span class="w-2 h-2 rounded-full bg-indigo-500"></span>
                    ${wardName} <span class="text-xs text-indigo-400 font-normal normal-case">(${wardBeds.length} leitos)</span>
                </h2>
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
                    Leitos Avulsos (Sem Ala)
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
                <p class="text-slate-500 text-sm max-w-sm mb-6">A sua instituição ainda não possui leitos ou enfermarias registradas na Estrutura Física.</p>
                <a href="/admin.html" class="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg shadow-sm">Configurar Leitos no Painel Central</a>
            </div>
        `;
    }

    return `
        <div class="h-full flex flex-col bg-slate-50">
            <div class="p-4 lg:p-6 border-b bg-white flex justify-between items-center shadow-sm shrink-0">
                <div class="flex items-center gap-3">
                    <div class="p-2.5 bg-indigo-100 text-indigo-600 rounded-xl">
                       <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"></path></svg>
                    </div>
                    <div>
                        <h1 class="text-xl lg:text-2xl font-black text-slate-800 tracking-tight">Mapa de Leitos Clínicos</h1>
                        <p class="text-xs text-slate-500 font-medium">Gestão de ocupação, admissões e altas em tempo real.</p>
                    </div>
                </div>
                <div class="flex flex-col md:flex-row md:items-center gap-3">
                    <div class="bg-indigo-50 text-indigo-700 px-4 py-2 rounded-xl text-sm font-bold border border-indigo-200 shadow-inner flex items-center gap-2 shrink-0">
                        <span>Ocupação Total:</span>
                        <span class="text-lg font-black">${TOTAL_BEDS > 0 ? Math.round((admissions.length / TOTAL_BEDS) * 100) : 0}%</span>
                        <span class="text-xs font-medium text-indigo-500 ml-1">(${admissions.length} / ${TOTAL_BEDS})</span>
                    </div>
                    <button onclick="window.openAdmissionModal()" class="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-6 rounded-xl shadow-md transition flex items-center gap-2 border border-indigo-500 shrink-0">
                        <span class="text-lg leading-none">+</span> Nova Admissão
                    </button>
                </div>
            </div>
            <div class="p-4 lg:p-6 flex-1 overflow-y-auto bg-slate-100">
                ${waitlistHtml}
                
                <div class="max-w-[1600px] mx-auto">
                    ${wardsHtml}
                </div>
            </div>

            ${admissionModalHtml}
        </div>
    `;
};
