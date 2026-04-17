import {
    formatBirthdateString,
    formatTimestamp,
    calculateAge,
    UFS
} from '../../utils/helpers.js';
import { renderQueueTable, riskColors, formatDate, formatTime, formatWait, ITEMS_PER_PAGE } from './queueTable.js';
import { ExamView } from '../ExamView.js';

function renderRadiologyRow(p, queueType) {
    const style = riskColors[p.priority] || riskColors[6];
    const admDate = formatDate(p.receptionTimestamp);
    const admTime = formatTime(p.receptionTimestamp);
    const waitTime = formatWait(p.rxTimestamp || p.receptionTimestamp);
    const typeLabel = p.isPriority ? 'P' : 'C';
    const typeClass = p.isPriority ? 'bg-red-100 text-red-700 font-black' : 'bg-gray-100 text-gray-600';

    const isCalled = p.status?.includes('chamado-rx');
    const isAttending = p.status?.includes('em-rx');

    let rowClass = 'bg-white hover:bg-gray-50';
    if (isAttending) rowClass = 'bg-green-50 ring-1 ring-green-300';
    else if (isCalled) rowClass = 'bg-yellow-50 ring-1 ring-yellow-300';

    // Origin info
    const origin = p.rxOrigin || p.returnOrigin || 'Ambulatório';

    // Request exams count
    const requests = p.imagingRequests || [];
    const examsCount = requests.reduce((sum, r) => sum + (r.exams?.length || 0), 0);
    const examsLabel = examsCount > 0 ? `${examsCount} exame${examsCount > 1 ? 's' : ''}` : 'Sem exames';

    // Actions — ordem: CHAMAR → CHAMAR NOVAMENTE → ATENDER → CANCELAR → NÃO COMPARECEU → EXCLUIR
    let actionsHtml = '';
    const suffix = queueType === 'hospitalar' ? '-hospitalar' : '-ambulatorial';
    const btnDeleteRx = `<button data-action="delete-patient" data-id="${p.id}" title="Excluir da fila" class="py-1.5 px-2.5 bg-red-50 text-red-500 rounded-lg hover:bg-red-100 text-sm min-h-[32px]">🗑</button>`;

    if (isAttending) {
        actionsHtml = `
            <span class="text-green-600 font-bold text-sm whitespace-nowrap animate-pulse">▶ ATEND.</span>
            <button data-action="open-rx-attendance" data-id="${p.id}" title="Abrir Atendimento" class="py-1.5 px-2.5 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 text-sm min-h-[32px]">📋</button>
            <button data-action="cancel-attend-radiology" data-id="${p.id}" title="Cancelar e Devolver à Fila" class="ml-1 text-red-500 hover:text-red-700 text-sm py-1.5 px-2.5 bg-red-50 rounded-lg min-h-[32px]">↩ Cancelar</button>`;
    } else if (isCalled) {
        actionsHtml = `
            <button data-action="recall-radiology" data-id="${p.id}" title="Chamar Novamente" class="py-1.5 px-2.5 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 text-sm min-h-[32px]">🔊 Chamar Nov.</button>
            <button data-action="attend-radiology${suffix}" data-id="${p.id}" title="Atender" class="py-1.5 px-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-bold min-h-[32px]">▶ Atender</button>
            <button data-action="cancel-call-radiology" data-id="${p.id}" title="Cancelar Chamada" class="py-1.5 px-2.5 bg-yellow-100 text-yellow-700 rounded-lg hover:bg-yellow-200 text-sm min-h-[32px]">↩</button>
            <button data-action="no-show-radiology" data-id="${p.id}" title="Não Compareceu" class="py-1.5 px-2.5 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 text-sm min-h-[32px]">🚫</button>
            ${btnDeleteRx}`;
    } else {
        actionsHtml = `
            <button data-action="call-radiology" data-id="${p.id}" title="Chamar" class="py-1.5 px-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm font-bold min-h-[32px]">🔊 Chamar</button>
            <button data-action="attend-radiology${suffix}" data-id="${p.id}" title="Atender" class="py-1.5 px-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-bold min-h-[32px]">▶ Atender</button>
            <button data-action="no-show-radiology" data-id="${p.id}" title="Não Compareceu" class="py-1.5 px-2.5 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 text-sm min-h-[32px]">🚫</button>
            ${btnDeleteRx}`;
    }

    return `
        <tr class="${rowClass} border-b transition-colors text-sm">
            <td class="px-2 py-2 text-center text-[10px] text-gray-400 whitespace-nowrap">${admDate}</td>
            <td class="px-2 py-2 text-center text-xs text-gray-600 whitespace-nowrap">${admTime}</td>
            <td class="px-2 py-2 text-center text-xs font-bold text-blue-700 whitespace-nowrap">${waitTime}</td>
            <td class="px-2 py-2 text-center">
                <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${style.bg} ${style.text} whitespace-nowrap">${style.label}</span>
            </td>
            <td class="px-2 py-2 font-bold text-gray-800 max-w-[200px]">
                <div class="flex items-center gap-1 min-w-0">
                    <button data-action="print-sheet-pro" data-id="${p.id}" title="Imprimir Ficha PRO"
                        class="flex-shrink-0 w-5 h-5 flex items-center justify-center rounded text-violet-600 hover:bg-violet-100 transition">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="14" height="14">
                            <path fill-rule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clip-rule="evenodd"/>
                        </svg>
                    </button>
                    <span class="truncate">${p.name}${isCalled ? ' <span class="text-[9px] font-black bg-yellow-300 text-yellow-900 px-1 py-0.5 rounded animate-pulse ml-1">CHAMADO</span>' : ''}</span>
                </div>
            </td>
            <td class="px-1 py-2 text-center"><span class="text-[11px] font-bold px-1.5 py-0.5 rounded ${typeClass}">${typeLabel}</span></td>
            <td class="px-2 py-2 text-xs text-gray-600 whitespace-nowrap">${p.age || '-'}</td>
            <td class="px-2 py-2 text-xs">
                <span class="bg-purple-50 text-purple-700 px-1.5 py-0.5 rounded text-[10px] font-bold">${origin}</span>
            </td>
            <td class="px-2 py-2 text-center">
                <span class="text-[10px] px-1.5 py-0.5 rounded ${examsCount > 0 ? 'bg-blue-50 text-blue-700 font-bold' : 'bg-gray-50 text-gray-400'}">${examsLabel}</span>
            </td>
            <td class="px-2 py-2">
                <div class="flex gap-1 items-center justify-end flex-wrap">${actionsHtml}</div>
            </td>
        </tr>`;
}

function renderRadiologyTable(patients, queueType, headerColor = 'bg-purple-50/50') {
    if (patients.length === 0) {
        return `<p class="text-center text-gray-400 py-6 italic">Nenhum paciente.</p>`;
    }

    const pageId = `queue-rx-${queueType}`;
    const rowsHtml = patients.map((p, i) => {
        const pageIdx = Math.floor(i / ITEMS_PER_PAGE);
        const hidden = pageIdx > 0 ? ' style="display:none"' : '';
        const row = renderRadiologyRow(p, queueType);
        return row.replace('<tr class="', `<tr data-queue-page="${pageId}" data-page="${pageIdx}"${hidden} class="`);
    }).join('');

    const totalPages = Math.ceil(patients.length / ITEMS_PER_PAGE);
    const paginationHtml = totalPages > 1 ? `
        <div class="flex items-center justify-between px-3 py-2 border-t bg-gray-50 text-xs text-gray-500">
            <span>Pág. <span id="${pageId}-current">1</span> de ${totalPages} (${patients.length} pacientes)</span>
            <div class="flex gap-1">
                <button onclick="window.queuePageNav('${pageId}', -1, ${totalPages})" class="px-2 py-1 bg-white border rounded hover:bg-gray-100" id="${pageId}-prev" disabled>◀</button>
                <button onclick="window.queuePageNav('${pageId}', 1, ${totalPages})" class="px-2 py-1 bg-white border rounded hover:bg-gray-100" id="${pageId}-next">▶</button>
            </div>
        </div>` : '';

    return `
        <div class="overflow-x-auto">
            <table class="w-full text-left">
                <thead class="text-[10px] uppercase text-gray-500 ${headerColor} border-b">
                    <tr>
                        <th class="px-2 py-2 whitespace-nowrap">Data</th>
                        <th class="px-2 py-2 whitespace-nowrap">Admissão</th>
                        <th class="px-2 py-2 whitespace-nowrap">Espera</th>
                        <th class="px-2 py-2 text-center whitespace-nowrap">Risco</th>
                        <th class="px-2 py-2">Paciente</th>
                        <th class="px-1 py-2 text-center">Tipo</th>
                        <th class="px-2 py-2">Idade</th>
                        <th class="px-2 py-2">Origem</th>
                        <th class="px-2 py-2 text-center">Exames</th>
                        <th class="px-2 py-2 text-right">Ações</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        </div>
        ${paginationHtml}`;
}

function renderActiveAttendance(patient) {
    if (!patient) return '';

    const style = riskColors[patient.priority] || riskColors[6];
    const origin = patient.rxOrigin || patient.returnOrigin || 'Ambulatório';
    const elapsed = formatWait(patient.startAttendanceTimestamp || patient.callTimestamp);

    return `
        <div id="radiology-form-container" class="bg-white rounded-xl shadow-lg border border-purple-200 flex flex-col h-full overflow-hidden">
            <!-- Patient Header -->
            <div id="radiology-patient-header" class="bg-gradient-to-r from-purple-600 to-blue-600 px-4 py-3 text-white">
                <div class="flex justify-between items-start">
                    <div>
                        <h3 class="text-lg font-bold tracking-tight">${patient.name}</h3>
                        <div class="flex gap-3 mt-1 text-purple-100 text-xs">
                            <span>${patient.age || '-'}</span>
                            <span>•</span>
                            <span>${patient.gender === 'M' ? 'Masc' : patient.gender === 'F' ? 'Fem' : '-'}</span>
                            <span>•</span>
                            <span class="font-bold">${patient.isPriority ? '🚨 PRIORIDADE' : 'Convencional'}</span>
                        </div>
                    </div>
                    <div class="text-right">
                        <span class="text-[10px] px-2 py-0.5 rounded ${style.bg} ${style.text} font-bold">${style.label}</span>
                        <div class="mt-1 text-xs text-purple-200">⏱ ${elapsed}</div>
                    </div>
                </div>
                <div class="mt-2 flex gap-2 items-center">
                    <span class="bg-white/20 px-2 py-0.5 rounded text-xs">Origem: <strong>${origin}</strong></span>
                    ${patient.prontuario ? `<span class="bg-white/20 px-2 py-0.5 rounded text-xs">Pront: <strong>${patient.prontuario}</strong></span>` : ''}
                    <button onclick="window.recallCurrentPatient('radiology')"
                        class="px-3 py-1 bg-white/20 text-white rounded-lg hover:bg-white/30 text-xs font-bold transition flex items-center gap-1 ml-auto"
                        title="Chamar novamente (tocar som + anúncio)">
                        🔊 Chamar
                    </button>
                </div>
            </div>

            <!-- Exams Section -->
            <div id="rx-exam-scroll" class="flex-1 overflow-y-auto p-4 space-y-4">

                <!-- Sentinel para IntersectionObserver da tarjeta persistente -->
                <div id="rx-scroll-sentinel" class="h-0 -mt-4"></div>

                <!-- TARJETA PERSISTENTE: aparece ao rolar a lista de exames -->
                <div id="radiology-sticky-header"
                     class="hidden sticky top-0 z-20 -mx-4 px-4 py-2 mb-2
                            bg-gradient-to-r from-purple-600 to-blue-600
                            flex items-center justify-between gap-2 rounded-b shadow-md">
                    <div class="flex items-center gap-2 min-w-0 text-white">
                        <span class="shrink-0 px-2 py-0.5 rounded text-xs font-bold ${style.bg} ${style.text}">${style.label}</span>
                        <span class="font-bold text-sm truncate">${patient.name}</span>
                        <span class="text-xs text-purple-200 shrink-0">${patient.age || '-'} · ${patient.gender === 'M' ? 'Masc' : patient.gender === 'F' ? 'Fem' : '-'}</span>
                    </div>
                    <button onclick="window.recallCurrentPatient('radiology')"
                            class="shrink-0 px-2 py-1 bg-white/20 text-white rounded text-xs font-bold hover:bg-white/30 transition">
                        🔊 Chamar
                    </button>
                </div>

                ${ExamView.getRadiologyListHTML(patient.imagingRequests || [])}

                <!-- Notes -->
                <div>
                    <label class="text-xs font-bold text-gray-600 mb-1 block uppercase">Observações do Técnico</label>
                    <textarea id="rx-notes" rows="2" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-300 outline-none resize-none" placeholder="Anotações sobre o atendimento...">${patient.rxNotes || ''}</textarea>
                </div>
            </div>

            <!-- Destination Actions -->
            <div class="border-t-2 border-purple-100 bg-gradient-to-b from-white to-purple-50 p-4">
                <h4 class="text-xs font-bold text-gray-500 uppercase mb-3 text-center">Finalizar Atendimento — Destino do Paciente</h4>
                <div class="grid grid-cols-2 gap-2">
                    <button data-action="rx-finish-to-origin" data-id="${patient.id}"
                        class="flex flex-col items-center gap-1 p-3 bg-white border-2 border-blue-200 rounded-xl hover:bg-blue-50 hover:border-blue-400 transition-all shadow-sm hover:shadow group">
                        <span class="text-2xl group-hover:scale-110 transition-transform">🏥</span>
                        <span class="text-xs font-bold text-blue-700">Retornar à Origem</span>
                        <span class="text-[9px] text-gray-400">${origin}</span>
                    </button>
                    <button data-action="rx-finish-to-doctor" data-id="${patient.id}"
                        class="flex flex-col items-center gap-1 p-3 bg-white border-2 border-blue-200 rounded-xl hover:bg-blue-50 hover:border-blue-400 transition-all shadow-sm hover:shadow group">
                        <span class="text-2xl group-hover:scale-110 transition-transform">🩺</span>
                        <span class="text-xs font-bold text-blue-700">Consultório Médico</span>
                        <span class="text-[9px] text-gray-400">Retorno p/ Médico</span>
                    </button>
                    <button data-action="rx-finish-to-triage" data-id="${patient.id}"
                        class="flex flex-col items-center gap-1 p-3 bg-white border-2 border-orange-200 rounded-xl hover:bg-orange-50 hover:border-orange-400 transition-all shadow-sm hover:shadow group">
                        <span class="text-2xl group-hover:scale-110 transition-transform">📋</span>
                        <span class="text-xs font-bold text-orange-700">Triagem</span>
                        <span class="text-[9px] text-gray-400">Reclassificação</span>
                    </button>
                    <button data-action="rx-finish-close" data-id="${patient.id}"
                        class="flex flex-col items-center gap-1 p-3 bg-white border-2 border-green-200 rounded-xl hover:bg-green-50 hover:border-green-400 transition-all shadow-sm hover:shadow group">
                        <span class="text-2xl group-hover:scale-110 transition-transform">✅</span>
                        <span class="text-xs font-bold text-green-700">Encerrar</span>
                        <span class="text-[9px] text-gray-400">Alta / Fim</span>
                    </button>
                </div>
                <div class="mt-3 flex justify-center">
                    <button data-action="cancel-attend-radiology" data-id="${patient.id}"
                        class="px-4 py-1.5 text-xs text-gray-500 border border-gray-300 rounded-lg hover:bg-gray-100 transition">
                        ← Cancelar e Devolver à Fila
                    </button>
                </div>
            </div>
        </div>
    `;
}

export const radiology = (patients, userUid, state) => {
    const isCollapsed = state?.radiologyQueueCollapsed;

    // Queue filters — hospitalar first as requested
    const waitingHospitalar = patients.filter(p => ['aguardando-rx-hospitalar', 'chamado-rx-hospitalar', 'em-rx-hospitalar'].includes(p.status));
    const waitingAmbulatorial = patients.filter(p => ['aguardando-rx-ambulatorial', 'chamado-rx-ambulatorial', 'em-rx-ambulatorial'].includes(p.status));
    const allQueuePatients = [...waitingHospitalar, ...waitingAmbulatorial];

    // Active attendance for this user
    const activePatient = allQueuePatients.find(p => (p.status === 'em-rx-ambulatorial' || p.status === 'em-rx-hospitalar') && p.attendedBy === userUid);

    // --- HEADER + CONFIG ---
    const _rxSavedId = (JSON.parse(localStorage.getItem('radiologySettings') || '{}'))['radiology-station'] || '';
    const _rxRoom = (state.radiologyRooms || []).find(r => r.id === _rxSavedId);
    const _rxRoomBadge = _rxRoom
        ? `<span class="ml-2 text-xs font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 border border-purple-200">${_rxRoom.name}</span>`
        : `<button onclick="document.getElementById('radiology-config-panel').classList.remove('hidden');document.getElementById('radiology-config-panel').scrollIntoView({behavior:'smooth',block:'nearest'})"
               class="ml-2 text-xs font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-300 animate-pulse cursor-pointer hover:bg-red-200" title="Configure a sala de radiologia">
               ⚠ Configurar Sala
           </button>`;

    let html = `
        <div class="flex justify-between items-center mb-4">
            <h2 class="text-2xl font-semibold text-gray-700 flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" /></svg>
                Radiologia
                ${_rxRoomBadge}
            </h2>
            <button onclick="document.getElementById('radiology-config-panel').classList.toggle('hidden')"
                    class="bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0l-.1.41a2 2 0 01-1.2 1.2l-.41.1c-1.56.38-1.56 2.6 0 2.98l.41.1a2 2 0 011.2 1.2l.1.41c.38 1.56 2.6 1.56 2.98 0l.1-.41a2 2 0 011.2-1.2l.41-.1c1.56-.38 1.56-2.6 0-2.98l-.41-.1a2 2 0 01-1.2-1.2l-.1-.41zM10 5a5 5 0 100 10 5 5 0 000-10z" clip-rule="evenodd" /></svg>
                Configurar Sala
            </button>
        </div>

        <div id="radiology-config-panel" class="hidden bg-purple-50 border border-purple-200 p-4 rounded-lg mb-4 shadow-sm">
            <div class="flex items-center justify-between mb-3">
                <h3 class="font-bold text-purple-800 text-sm uppercase">Dados do Profissional (Salvos neste computador)</h3>
                <button onclick="document.getElementById('radiology-config-panel').classList.add('hidden')"
                    class="text-purple-400 hover:text-purple-700 hover:bg-purple-200 rounded-lg p-1 transition" title="Recolher painel">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke-width="2.5" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                </button>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Sala / Estação</label>
                    ${(() => {
                        const _savedId = (JSON.parse(localStorage.getItem('radiologySettings')||'{}'))['radiology-station']||'';
                        const _rooms = state.radiologyRooms || [];
                        return `<select id="local-radiology-station" onchange="window.saveLocalSettings('radiology')" class="w-full border rounded p-2 text-sm">
                            <option value="">— Serviço de Radiologia —</option>
                            ${_rooms.map(r => `<option value="${r.id}" ${r.id === _savedId ? 'selected' : ''}>${r.name}</option>`).join('')}
                        </select>`;
                    })()}
                </div>
                <div class="md:col-span-2">
                    <label class="block text-xs font-bold text-gray-600 mb-1">Nome do Técnico</label>
                    <input type="text" id="local-radiology-name"
                        value="${(JSON.parse(localStorage.getItem('radiologySettings')||'{}'))['radiology-name']||''}"
                        onchange="window.saveLocalSettings('radiology')"
                        class="w-full border rounded p-2 text-sm" placeholder="Ex: Téc. Pedro Santos">
                </div>
            </div>
            <div class="mt-4 flex justify-end">
                <button onclick="window.saveLocalSettings('radiology')" class="bg-purple-600 hover:bg-purple-700 text-white font-bold py-2 px-6 rounded-lg shadow-sm text-sm transition">Salvar Dados</button>
            </div>
        </div>
    `;

    // --- MAIN 2-COLUMN LAYOUT ---
    html += `<div class="flex flex-col lg:flex-row gap-4 min-h-[calc(100vh-14rem)]">`;

    // COLUMN 1: Queue
    if (isCollapsed) {
        html += `
            <div class="lg:w-16 min-w-[64px] bg-white rounded-lg shadow-md overflow-hidden flex flex-col items-center py-4 cursor-pointer hover:bg-slate-50 transition border border-purple-200 shrink-0" onclick="window.toggleRadiologyQueue()" title="Expandir Fila">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-purple-500 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" /></svg>
                <span class="text-purple-800 font-bold tracking-widest text-xs" style="writing-mode: vertical-rl; text-orientation: mixed;">RADIOLOGIA (${allQueuePatients.length})</span>
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-purple-400 mt-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg>
            </div>`;
    } else {
        html += `
            <div class="bg-white rounded-lg shadow-md overflow-hidden flex flex-col max-h-[85vh] shrink-0 transition-all duration-300" style="min-width:0; flex: 0 0 auto; width:100%;">
                <div class="p-3 border-b bg-purple-50 border-purple-100 flex justify-between items-center">
                    <h2 class="text-sm font-bold text-purple-800 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" /></svg>
                        Filas Radiologia
                    </h2>
                    <button onclick="window.toggleRadiologyQueue()" class="p-1.5 text-purple-400 hover:text-purple-600 hover:bg-purple-100 rounded-md transition-colors" title="Recolher Fila">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" /></svg>
                    </button>
                </div>
                <div class="overflow-y-auto flex-1">
                    <!-- HOSPITALAR (priority) -->
                    ${waitingHospitalar.length > 0 ? `
                        <div class="border-b-2 border-red-200">
                            <div class="px-3 py-2 bg-red-50 flex items-center gap-2">
                                <span class="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
                                <span class="text-[10px] font-bold text-red-800 uppercase">🏥 Hospitalar (${waitingHospitalar.length})</span>
                            </div>
                            ${renderRadiologyTable(waitingHospitalar, 'hospitalar', 'bg-red-50/50')}
                        </div>` : ''}
                    <!-- AMBULATORIAL -->
                    <div>
                        <div class="px-3 py-2 bg-blue-50 flex items-center gap-2">
                            <span class="w-2 h-2 bg-blue-500 rounded-full"></span>
                            <span class="text-[10px] font-bold text-blue-800 uppercase">🚶 Ambulatorial (${waitingAmbulatorial.length})</span>
                        </div>
                        ${renderRadiologyTable(waitingAmbulatorial, 'ambulatorial', 'bg-blue-50/50')}
                    </div>
                </div>
            </div>`;
    }

    // COLUMN 2: Active Attendance or placeholder
    html += `<div class="flex-1 flex flex-col h-full min-h-[500px] w-full lg:w-auto transition-all duration-300">`;

    if (activePatient) {
        html += renderActiveAttendance(activePatient);
    } else {
        html += `
            <div class="bg-white rounded-lg shadow-md h-full flex flex-col items-center justify-center text-gray-400 border-2 border-dashed border-gray-300 p-8 text-center min-h-[500px]">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-24 w-24 mb-4 opacity-30 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" /></svg>
                <p class="text-xl font-medium text-gray-500">Selecione um paciente para iniciar o exame</p>
                <p class="text-sm mt-2">Clique em "Chamar" ou "Atender" na fila à esquerda.</p>
            </div>`;
    }

    html += `</div></div>`; // close column 2 + main flex

    return html;
};
