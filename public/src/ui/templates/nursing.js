// src/ui/templates/nursing.js
// Nursing Station — Layout alinhado com o padrão Triagem/Médico

import {
    formatBirthdateString,
    formatTimestamp,
    calculateAge,
    UFS
} from '../../utils/helpers.js';
import { riskColors, formatDate, formatTime, formatWait, ITEMS_PER_PAGE } from './queueTable.js';
import { HospitalPrescriptionView } from '../HospitalPrescriptionView.js';

const NURS_PAGE = 12; // Linhas por página na tabela de fila
const PAGE_ID   = 'queue-nursing';

function sortNursingQueue(list) {
    return [...list].sort((a, b) => {
        const pa = a.priority || 99, pb = b.priority || 99;
        if (pa !== pb) return pa - pb;
        const ja = a.isPriority ? 0 : 1, jb = b.isPriority ? 0 : 1;
        if (ja !== jb) return ja - jb;
        const ta = a.doctorFinishTimestamp?.seconds || a.receptionTimestamp?.seconds || 0;
        const tb = b.doctorFinishTimestamp?.seconds || b.receptionTimestamp?.seconds || 0;
        return ta - tb;
    });
}

function renderNursingRow(p, pageIdx) {
    const style      = riskColors[p.priority] || riskColors[6];
    const age        = calculateAge(p.birthdate);
    const ageStr     = age ? `${age}a` : '';
    const typeIcon   = p.nursingType === 'internamento' ? '🛏️'
                     : p.nursingType === 'medicacao'    ? '💊'
                     : '👁️';
    const typeLabel  = p.nursingType === 'internamento' ? 'Internamento'
                     : p.nursingType === 'medicacao'    ? 'Medicação'
                     : 'Observação';
    const typeBg     = p.nursingType === 'internamento' ? 'bg-orange-100 text-orange-800 border-orange-200'
                     : p.nursingType === 'medicacao'    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                     : 'bg-sky-100 text-sky-800 border-sky-200';
    const arrivalTime = p.doctorFinishTimestamp ? formatTime(p.doctorFinishTimestamp) : '--:--';

    // ── Color-coding ─────────────────────────────────────────────────────
    const prescs = p.hospitalPrescriptions || [];
    const isExpiredPresc = (pr) => {
        if (!pr.expires_at) return false;
        const exp = pr.expires_at.seconds
            ? new Date(pr.expires_at.seconds * 1000)
            : new Date(pr.expires_at);
        return new Date() > exp;
    };
    const activePrescs  = prescs.filter(pr => !isExpiredPresc(pr));
    const pendingCount  = activePrescs.reduce((a, pr) =>
        a + (pr.items || []).filter(it => !it.administered).length, 0);
    const totalActive   = activePrescs.reduce((a, pr) =>
        a + (pr.items || []).length, 0);

    const rowBg = totalActive > 0
        ? (pendingCount === 0 ? 'bg-emerald-50' : 'bg-rose-50')
        : '';

    const pendingCell = activePrescs.length === 0
        ? `<span class="text-slate-400 text-[10px] italic">—</span>`
        : pendingCount > 0
            ? `<span class="text-rose-600 font-bold text-[10px]">💊 ${pendingCount}</span>`
            : `<span class="text-emerald-600 font-bold text-[10px]">✅</span>`;

    const hidden = pageIdx > 0 ? ' style="display:none"' : '';

    return `
        <tr data-queue-page="${PAGE_ID}" data-page="${pageIdx}"${hidden}
            class="border-b border-slate-100 hover:brightness-95 transition-colors ${rowBg}">
            <td class="px-2 py-2 w-10">
                <input type="checkbox" value="${p.id}" onchange="window.toggleBatchButton()"
                       class="patient-checkbox w-4 h-4 text-emerald-600 bg-gray-100 border-gray-300 rounded focus:ring-emerald-500 cursor-pointer">
            </td>
            <td class="px-2 py-2 whitespace-nowrap">
                <span class="inline-block w-2 h-2 rounded-full mr-1" style="background:${style.bg}"></span>
                <span class="font-semibold text-slate-800 text-xs">${p.name || 'Sem nome'}</span>
                ${ageStr ? `<span class="text-[10px] text-slate-400 ml-1">${ageStr}</span>` : ''}
            </td>
            <td class="px-2 py-2">
                <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${typeBg} whitespace-nowrap">${typeIcon} ${typeLabel}</span>
            </td>
            <td class="px-2 py-2 text-[10px] text-slate-500 whitespace-nowrap">${arrivalTime}</td>
            <td class="px-2 py-2 text-[10px] text-slate-500">${p.bed || '—'}</td>
            <td class="px-2 py-2 text-center">${pendingCell}</td>
            <td class="px-2 py-2">
                <div class="flex gap-1 justify-end">
                    <button data-action="nursing-attend" data-id="${p.id}"
                        class="py-1 px-2 bg-emerald-500 text-white rounded text-[10px] font-bold hover:bg-emerald-600 transition shadow-sm"
                        title="Atender">👤 Atender</button>
                    <button data-action="nursing-call" data-id="${p.id}"
                        class="py-1 px-2 bg-blue-500 text-white rounded text-[10px] font-bold hover:bg-blue-600 transition shadow-sm"
                        title="Chamar">📢</button>
                    <button onclick="window.handlePrintPatientSheetPro('${p.id}')"
                        class="py-1 px-2 bg-slate-100 text-slate-600 border border-slate-300 rounded text-[10px] font-bold hover:bg-slate-200 transition shadow-sm"
                        title="Imprimir Ficha de Atendimento">📄</button>
                </div>
            </td>
        </tr>`;
}

function renderPaginationNurs(total) {
    if (total <= NURS_PAGE) return '';
    const totalPages = Math.ceil(total / NURS_PAGE);
    return `
        <div class="flex items-center justify-between px-3 py-2 border-t bg-gray-50 text-xs text-gray-500 shrink-0">
            <span>Pág. <span id="${PAGE_ID}-current">1</span> de ${totalPages} (${total} pacientes)</span>
            <div class="flex gap-1">
                <button onclick="window.queuePageNav('${PAGE_ID}', -1, ${totalPages})"
                        class="px-2 py-1 bg-white border rounded hover:bg-gray-100 disabled:opacity-50"
                        id="${PAGE_ID}-prev" disabled>◀</button>
                <button onclick="window.queuePageNav('${PAGE_ID}', 1, ${totalPages})"
                        class="px-2 py-1 bg-white border rounded hover:bg-gray-100"
                        id="${PAGE_ID}-next">▶</button>
            </div>
        </div>`;
}

// ── Timeline Entry Renderer ──────────────────────────────────────────────
function renderTimelineEntry(entry) {
    const roleColors = {
        medico:     'bg-purple-100 text-purple-700',
        enfermeiro: 'bg-emerald-100 text-emerald-700',
        tecnico:    'bg-blue-100 text-blue-700',
        sistema:    'bg-slate-100 text-slate-600'
    };
    const typeIcons = {
        evolution: '📝', medication: '💊', vitals: '🩺', note: '📌', system: '⚙️'
    };
    const roleBadge = roleColors[entry.authorRole] || roleColors.sistema;
    const icon      = typeIcons[entry.type] || '📝';
    const time      = entry.timestamp
        ? new Date(entry.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
        : '--:--';
    const date      = entry.timestamp
        ? new Date(entry.timestamp).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
        : '';
    return `
        <div class="timeline-entry animate-fade-in flex items-start gap-2 py-2 border-b border-slate-100 last:border-0">
            <span class="${roleBadge} rounded-full w-6 h-6 flex items-center justify-center text-[11px] shrink-0 mt-0.5">${icon}</span>
            <div class="flex-1 min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap mb-0.5">
                    <span class="text-xs font-semibold text-slate-700">${entry.authorName || 'Sistema'}</span>
                    <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${roleBadge}">${entry.authorRole || 'sistema'}</span>
                    <span class="text-[10px] text-slate-400 ml-auto">${date} ${time}</span>
                </div>
                <p class="text-xs text-slate-600 leading-relaxed">${entry.content || ''}</p>
            </div>
        </div>`;
}

// ── Main Export ──────────────────────────────────────────────────────────
export const nursing = (patients, userUid, state) => {

    const nursingPatients  = patients.filter(p => p.status === 'em-enfermaria');
    const attendedPatient  = nursingPatients.find(p => p.nursingAttendedBy === userUid);

    const medicacao    = nursingPatients.filter(p => p.nursingType === 'medicacao').length;
    const observacao   = nursingPatients.filter(p => !p.nursingType || p.nursingType === 'observacao').length;
    const internamento = nursingPatients.filter(p => p.nursingType === 'internamento').length;

    // Sorted unified list
    const allSorted   = sortNursingQueue(nursingPatients);
    const totalPages  = Math.ceil(allSorted.length / NURS_PAGE);

    const queueCollapsed = state.nursingQueueCollapsed || false;

    // ── Collapsed vertical tab (matches doctor/triage pattern) ────────────
    if (queueCollapsed) {
        return `
            <div class="flex flex-col lg:flex-row gap-4 h-full">
                <!-- Collapsed tab -->
                <div class="lg:w-16 min-w-[64px] bg-white rounded-lg shadow-md overflow-hidden flex flex-col items-center
                            py-4 cursor-pointer hover:bg-slate-50 transition border border-emerald-200 shrink-0"
                     onclick="window._nursingToggleQueue && window._nursingToggleQueue()" title="Expandir Fila">
                    <span class="text-2xl mb-4">🏥</span>
                    <span class="text-emerald-800 font-bold tracking-widest text-xs"
                          style="writing-mode: vertical-rl; text-orientation: mixed;">
                        ENFERMAGEM (${nursingPatients.length})
                    </span>
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-emerald-400 mt-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
                    </svg>
                </div>
                <!-- Right panel full width -->
                <div class="flex-1 flex flex-col overflow-hidden">
                    ${renderAttendancePanel(attendedPatient, state, queueCollapsed)}
                </div>
            </div>`;
    }

    // ── Queue rows ────────────────────────────────────────────────────────
    const rowsHtml = allSorted.length === 0
        ? `<tr><td colspan="7" class="px-4 py-10 text-center text-slate-400 text-sm">
               <div class="text-3xl mb-2 opacity-30">🏥</div>
               Nenhum paciente na enfermaria.
           </td></tr>`
        : allSorted.map((p, i) => renderNursingRow(p, Math.floor(i / NURS_PAGE))).join('');

    const allSelected = allSorted.length > 0; // Only show when there's at least one patient

    return `
        <div class="flex flex-col lg:flex-row gap-4 h-full">

            <!-- ── LEFT: Queue ── -->
            <div class="lg:w-5/12 flex flex-col bg-white rounded-lg shadow-md overflow-hidden max-h-[88vh] shrink-0 transition-all duration-300">

                <!-- Header -->
                <div class="p-3 border-b bg-emerald-50 border-emerald-100 shrink-0">
                    <div class="flex items-center justify-between">
                        <div class="flex items-center gap-2">
                            <span class="text-lg">🏥</span>
                            <div>
                                <h2 class="text-sm font-bold text-emerald-800">Posto de Enfermagem</h2>
                                <p class="text-[10px] text-emerald-600">${nursingPatients.length} paciente(s)</p>
                            </div>
                        </div>
                        <div class="flex items-center gap-1.5 flex-wrap justify-end">
                            <span class="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-200">💊 ${medicacao}</span>
                            <span class="bg-sky-100 text-sky-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-sky-200">👁️ ${observacao}</span>
                            <span class="bg-orange-100 text-orange-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-orange-200">🛏️ ${internamento}</span>
                            <button id="btnBatchClose" onclick="window.handleBatchClose()"
                                    class="hidden items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1 px-2.5 rounded-lg text-[10px] transition border border-emerald-700">
                                ✅ Encerrar (<span id="batchCount">0</span>)
                            </button>
                        </div>
                    </div>
                    <!-- Color legend -->
                    <div class="flex items-center gap-3 mt-2 text-[10px] text-slate-500">
                        <span class="flex items-center gap-1"><span class="w-3 h-3 rounded-sm bg-emerald-100 border border-emerald-300 inline-block"></span> Completo</span>
                        <span class="flex items-center gap-1"><span class="w-3 h-3 rounded-sm bg-rose-100 border border-rose-300 inline-block"></span> Pendente</span>
                    </div>
                </div>

                <!-- Settings (collapsed by default) -->
                <details class="border-b border-slate-100 shrink-0">
                    <summary class="px-3 py-2 text-[10px] font-bold text-slate-500 cursor-pointer select-none hover:bg-slate-50 uppercase tracking-wider">⚙️ Configurações do Posto</summary>
                    <div class="px-3 pb-3 pt-2 grid grid-cols-2 gap-2">
                        <div>
                            <label class="text-[10px] text-slate-500 block mb-1">Nome do Posto</label>
                            <input type="text" id="nursing-station-name"
                                   class="w-full text-xs border border-slate-200 rounded px-2 py-1.5 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                                   value="${localStorage.getItem('nursingStationName') || ''}"
                                   onchange="localStorage.setItem('nursingStationName', this.value)">
                        </div>
                        <div>
                            <label class="text-[10px] text-slate-500 block mb-1">Operador</label>
                            <input type="text" id="nursing-operator"
                                   class="w-full text-xs border border-slate-200 rounded px-2 py-1.5 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                                   value="${localStorage.getItem('nursingOperator') || ''}"
                                   onchange="localStorage.setItem('nursingOperator', this.value)">
                        </div>
                    </div>
                </details>

                <!-- Scrollable table area -->
                <div class="overflow-y-auto flex-1">
                    <div class="overflow-x-auto">
                        <table class="w-full text-left">
                            <thead class="sticky top-0 z-10">
                                <tr class="text-[10px] text-gray-500 uppercase bg-blue-50 border-b border-blue-100">
                                    <th class="px-2 py-2 w-10">
                                        <input type="checkbox" class="w-4 h-4 text-emerald-600 rounded cursor-pointer border-gray-300 focus:ring-emerald-500"
                                               onchange="window.toggleSelectAll(this)" title="Selecionar todos">
                                    </th>
                                    <th class="px-2 py-2 whitespace-nowrap">Paciente</th>
                                    <th class="px-2 py-2 whitespace-nowrap">Tipo</th>
                                    <th class="px-2 py-2 whitespace-nowrap">Chegada</th>
                                    <th class="px-2 py-2 whitespace-nowrap">Leito</th>
                                    <th class="px-2 py-2 whitespace-nowrap text-center">Prescr.</th>
                                    <th class="px-2 py-2 whitespace-nowrap text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody>${rowsHtml}</tbody>
                        </table>
                    </div>
                    ${renderPaginationNurs(allSorted.length)}
                </div>
            </div>

            <!-- ── RIGHT: Attendance ── -->
            <div class="flex-1 flex flex-col overflow-hidden min-h-[500px]">
                ${renderAttendancePanel(attendedPatient, state, queueCollapsed)}
            </div>

        </div>`;
};

// ── Attendance Panel (right column) ─────────────────────────────────────
function renderAttendancePanel(patient, state, queueCollapsed) {
    if (!patient) {
        return `
            <div class="bg-white rounded-lg shadow-md h-full flex flex-col items-center justify-center
                        text-slate-400 border-2 border-dashed border-slate-200 p-8 text-center min-h-[300px]">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-16 w-16 mb-3 opacity-20" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1"
                          d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/>
                </svg>
                <p class="text-base font-semibold text-slate-500">Selecione um paciente</p>
                <p class="text-xs mt-1">Clique em "Atender" na fila ao lado.</p>
            </div>`;
    }

    const age        = calculateAge(patient.birthdate);
    const ageStr     = age ? `${age} anos` : '';
    const arrival    = patient.doctorFinishTimestamp ? formatTime(patient.doctorFinishTimestamp) : '--:--';
    const typeLabel  = patient.nursingType === 'internamento' ? '🛏️ Internamento'
                     : patient.nursingType === 'medicacao'    ? '💊 Medicação'
                     : '👁️ Observação';
    const headerBg   = patient.nursingType === 'internamento' ? 'bg-orange-600'
                     : patient.nursingType === 'medicacao'    ? 'bg-emerald-600'
                     : 'bg-sky-600';

    // Drafts
    const estId = state.establishmentId || 'x';
    const _nursEvolDraft = (() => {
        try {
            const raw = localStorage.getItem(`draft_nurs_evol_${estId}_${patient.id}`);
            if (!raw) return '';
            // saveNursEvolDraft() grava {value, ss, se} — suporta também string legada
            let d;
            try { d = JSON.parse(raw); } catch (_) { return raw; }
            return (typeof d === 'string' ? d : (d?.value || ''));
        } catch (_) { return ''; }
    })();
    const _nursEvolDraftEsc = _nursEvolDraft
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const _nursVitalsDraft = (() => {
        try { return JSON.parse(localStorage.getItem(`draft_nurs_vitals_${estId}_${patient.id}`) || 'null'); } catch (_) { return null; }
    })();

    // Timeline (newest first)
    const timeline = [...(patient.timeline || [])].sort((a, b) =>
        new Date(b.timestamp || 0) - new Date(a.timestamp || 0));

    // Prescription rendering (compact)
    const prescHtml = (() => {
        const prescs = patient.hospitalPrescriptions || [];
        if (prescs.length === 0) {
            return '<p class="text-xs text-slate-400 italic">Nenhuma prescrição hospitalar.</p>';
        }
        return prescs.map((presc, pi) => {
            const items = presc.items || [];
            let isExpired = false, expiresDateStr = '';
            if (presc.expires_at) {
                const expDate = presc.expires_at.seconds
                    ? new Date(presc.expires_at.seconds * 1000)
                    : new Date(presc.expires_at);
                isExpired = new Date() > expDate;
                expiresDateStr = expDate.toLocaleString('pt-BR');
            }
            const validityBadge = isExpired
                ? `<span class="bg-red-500 text-white px-1.5 py-0.5 rounded text-[10px] font-bold animate-pulse">VENCIDA ${expiresDateStr}</span>`
                : (expiresDateStr ? `<span class="bg-emerald-600 text-white px-1.5 py-0.5 rounded text-[10px] font-bold">Válida até ${expiresDateStr}</span>` : '');

            return `
                <div class="bg-white rounded border ${isExpired ? 'border-red-200' : 'border-slate-200'} mb-2">
                    <div class="flex items-center justify-between px-2 py-1.5 border-b border-slate-100 bg-slate-50">
                        <div class="flex items-center gap-1.5">
                            <span class="text-[10px] ${isExpired ? 'bg-red-500' : 'bg-emerald-600'} text-white px-1.5 py-0.5 rounded font-bold">
                                #${pi + 1}
                            </span>
                            ${validityBadge}
                        </div>
                        <span class="text-[10px] text-slate-400">${items.length} itens</span>
                    </div>
                    ${presc.instructions ? `<div class="text-[10px] bg-yellow-50 border-b border-yellow-100 px-2 py-1 text-yellow-800">⚠️ ${presc.instructions}</div>` : ''}
                    <div class="divide-y divide-slate-100 ${isExpired ? 'opacity-60' : ''}">
                        ${items.map((it, ii) => {
                            const viaBadge = { EV: 'bg-red-100 text-red-800', IM: 'bg-orange-100 text-orange-800', VO: 'bg-blue-100 text-blue-800', SC: 'bg-pink-100 text-pink-800' };
                            const vClass = viaBadge[it.via] || 'bg-slate-100 text-slate-800';
                            const disabledAttr = isExpired ? 'disabled' : '';
                            const btnClass = it.administered
                                ? 'bg-green-600 text-white'
                                : isExpired ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                : 'bg-green-50 text-green-700 border border-green-200 hover:bg-green-100';
                            return `
                                <div class="px-2 py-1.5 flex items-center justify-between gap-2 ${it.administered ? 'bg-green-50/50' : ''}">
                                    <div class="flex items-center gap-1.5 flex-1 min-w-0">
                                        <span class="text-[10px] text-slate-400 font-bold w-4 shrink-0">${ii + 1}.</span>
                                        <span class="text-xs font-medium text-slate-800 truncate">${it.name}</span>
                                        <span class="text-[10px] text-emerald-700 shrink-0">${it.dose || ''}</span>
                                        ${it.via ? `<span class="text-[10px] font-bold px-1 py-0.5 rounded shrink-0 ${vClass}">${it.via}</span>` : ''}
                                        <span class="text-[10px] text-slate-400 shrink-0">${it.frequency || ''}</span>
                                    </div>
                                    <button data-action="nursing-administer-med"
                                            data-patient-id="${patient.id}"
                                            data-presc-index="${pi}" data-med-index="${ii}" ${disabledAttr}
                                            class="py-0.5 px-2 rounded text-[10px] font-bold transition shrink-0 ${btnClass}">
                                        ${it.administered ? '✓ Adm.' : isExpired ? 'Bloq.' : 'Adm.'}
                                    </button>
                                </div>`;
                        }).join('')}
                    </div>
                </div>`;
        }).join('');
    })();

    return `
        <div class="bg-white rounded-lg shadow-md flex flex-col overflow-hidden h-full">

            <!-- Compact patient header -->
            <div class="${headerBg} px-3 py-2 shrink-0">
                <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0 flex-1">
                        <span class="font-bold text-white text-sm truncate">${patient.name}</span>
                        ${ageStr ? `<span class="text-white/70 text-xs shrink-0">${ageStr}</span>` : ''}
                        <span class="bg-white/20 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">${typeLabel}</span>
                        ${patient.bed ? `<span class="bg-white/20 text-white text-[10px] px-2 py-0.5 rounded shrink-0">🛏 ${patient.bed}</span>` : ''}
                        ${patient.cpf ? `<span class="text-white/60 text-[10px] shrink-0 font-mono hidden sm:inline">CPF ${patient.cpf}</span>` : ''}
                        ${patient.cns ? `<span class="text-white/60 text-[10px] shrink-0 font-mono hidden sm:inline">CNS ${patient.cns}</span>` : ''}
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <span class="text-white/70 text-[10px]">⏱ ${arrival}</span>
                        <button data-action="nursing-toggle-queue"
                                class="bg-white/20 hover:bg-white/30 p-1 rounded text-xs text-white transition"
                                title="${queueCollapsed ? 'Expandir fila' : 'Recolher fila'}">
                            ${queueCollapsed ? '▶' : '◀'}
                        </button>
                    </div>
                </div>
                ${patient.doctorNotes?.cid ? `<div class="mt-1"><span class="bg-white/20 text-white/90 text-[10px] px-2 py-0.5 rounded">CID: ${patient.doctorNotes.cid}</span></div>` : ''}
            </div>

            <!-- Single scrollable content column -->
            <div class="overflow-y-auto flex-1 p-3 space-y-2 custom-scrollbar">

                <!-- Doctor notes (closed) -->
                ${patient.doctorNotes ? `
                <details class="border border-purple-200 rounded-lg overflow-hidden">
                    <summary class="px-3 py-2 text-[10px] font-bold text-purple-700 cursor-pointer select-none bg-purple-50 hover:bg-purple-100">
                        📋 Notas do Médico
                    </summary>
                    <div class="p-3 text-xs space-y-1 bg-white">
                        ${patient.doctorNotes.evolution  ? `<div><span class="font-bold text-purple-600">Evolução:</span> ${patient.doctorNotes.evolution}</div>`  : ''}
                        ${patient.doctorNotes.assessment ? `<div><span class="font-bold text-purple-600">Avaliação:</span> ${patient.doctorNotes.assessment}</div>` : ''}
                        ${patient.doctorNotes.diagnosis  ? `<div><span class="font-bold text-purple-600">Diagnóstico:</span> ${patient.doctorNotes.diagnosis}</div>` : ''}
                    </div>
                </details>` : ''}

                <!-- Prescriptions (open) -->
                <details class="border border-emerald-200 rounded-lg overflow-hidden" open>
                    <summary class="px-3 py-2 text-[10px] font-bold text-emerald-700 cursor-pointer select-none bg-emerald-50 hover:bg-emerald-100">
                        💉 Prescrições (${(patient.hospitalPrescriptions || []).length})
                    </summary>
                    <div class="p-2 bg-white">${prescHtml}</div>
                </details>

                <!-- Vital signs (closed) -->
                <details class="border border-sky-200 rounded-lg overflow-hidden">
                    <summary class="px-3 py-2 text-[10px] font-bold text-sky-700 cursor-pointer select-none bg-sky-50 hover:bg-sky-100">
                        🩺 Registrar Sinais Vitais
                    </summary>
                    <div class="p-2 bg-white">
                        <div class="grid grid-cols-3 gap-2 mb-2">
                            ${[
                                ['nurs-pa',   '🫀 PA',      'text', '120/80',  _nursVitalsDraft?.pa   || ''],
                                ['nurs-fc',   '❤️ FC',      'number','bpm',   _nursVitalsDraft?.fc   || ''],
                                ['nurs-fr',   '🫁 FR',      'number','irpm',  _nursVitalsDraft?.fr   || ''],
                                ['nurs-temp', '🌡️ Temp',   'number','°C',    _nursVitalsDraft?.temp || ''],
                                ['nurs-spo2', '💨 SpO2',   'number','%',     _nursVitalsDraft?.spo2 || ''],
                                ['nurs-glic', '🩸 Glicemia','number','mg/dl',_nursVitalsDraft?.glic || ''],
                            ].map(([id, lbl, type, ph, val]) => `
                                <div>
                                    <label class="text-[10px] text-slate-500 block mb-0.5">${lbl}</label>
                                    <input type="${type}" id="${id}" value="${val}"
                                           class="w-full text-xs border border-slate-200 rounded px-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none"
                                           placeholder="${ph}" ${type === 'number' ? 'step="0.1"' : ''}>
                                </div>`).join('')}
                        </div>
                        <button data-action="nursing-save-vitals" data-id="${patient.id}"
                                class="w-full py-1.5 bg-sky-500 text-white rounded text-xs font-bold hover:bg-sky-600 transition">
                            📊 Salvar Sinais Vitais
                        </button>
                    </div>
                </details>

                <!-- Evolution composer -->
                <div class="border border-slate-200 rounded-lg overflow-hidden">
                    <div class="px-3 py-1.5 bg-slate-50 border-b border-slate-200">
                        <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Nova Evolução</span>
                    </div>
                    <div class="p-2 flex gap-2">
                        <textarea id="timeline-new-evolution" rows="2"
                                  class="flex-1 text-xs border border-slate-200 rounded px-2 py-1.5 outline-none resize-none
                                         focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 placeholder:text-slate-300"
                                  placeholder="Registrar evolução, intercorrência...">${_nursEvolDraftEsc}</textarea>
                        <button data-action="nursing-save-evolution" data-id="${patient.id}"
                                class="self-end px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700 transition shrink-0">
                            ✈️
                        </button>
                    </div>
                </div>

                <!-- Linha do Tempo (FHIR care_timeline) -->
                <div class="border border-slate-200 rounded-lg overflow-hidden" style="min-height:300px;">
                    <div id="care-timeline-nursing"
                         class="h-full"
                         data-care-timeline
                         data-sector="enfermagem"
                         data-patient-id="${patient.id}"
                         data-inst-id="${state.establishmentId || ''}"></div>
                </div>

            </div><!-- end scroll -->

            <!-- Footer actions -->
            <div class="shrink-0 bg-slate-50 border-t border-slate-200 px-3 py-2 flex justify-between items-center gap-2">
                <div class="flex gap-1.5">
                    <button data-action="nursing-cancel" data-id="${patient.id}"
                            class="px-3 py-1.5 border border-slate-300 text-slate-600 font-bold rounded text-xs hover:bg-slate-100 transition">
                        ✕ Cancelar
                    </button>
                    <button onclick="window.handlePrintPatientSheetPro('${patient.id}')"
                            class="px-3 py-1.5 border border-slate-300 bg-white text-slate-700 font-bold rounded text-xs hover:bg-slate-100 transition shadow-sm flex items-center gap-1"
                            title="Imprimir Ficha de Atendimento">
                        📄 Ficha
                    </button>
                    <button onclick="window._vitalSignsModule?.openVitalSignsForm('${patient.id}','enfermagem')"
                            class="px-3 py-1.5 border border-teal-300 bg-teal-50 text-teal-700 font-bold rounded text-xs hover:bg-teal-100 transition shadow-sm flex items-center gap-1"
                            title="Registrar Sinais Vitais (care_timeline)">
                        📊 Sinais Vitais
                    </button>
                </div>
                <div class="flex gap-2">
                    <button data-action="nursing-send-to-doctor" data-id="${patient.id}"
                            class="px-3 py-1.5 bg-purple-500 text-white rounded text-xs font-bold hover:bg-purple-600 transition shadow-sm">
                        🩺 Retornar Médico
                    </button>
                    ${patient.nursingType === 'internamento'
                        ? (patient.awaitingRegulation
                            ? `<span class="px-3 py-1.5 bg-amber-100 text-amber-700 border border-amber-300 rounded text-xs font-bold flex items-center gap-1 cursor-not-allowed">⏳ Regulação</span>`
                            : `<button data-action="nursing-send-to-admission" data-id="${patient.id}"
                                       class="px-3 py-1.5 bg-orange-600 text-white rounded text-xs font-bold hover:bg-orange-700 transition shadow-sm">
                                   🛏️ Confirmar Internamento
                               </button>`)
                        : `<button data-action="nursing-discharge" data-id="${patient.id}"
                                   class="px-3 py-1.5 bg-emerald-600 text-white rounded text-xs font-bold hover:bg-emerald-700 transition shadow-sm">
                               ✅ Alta
                           </button>`}
                </div>
            </div>

        </div>`;
}
