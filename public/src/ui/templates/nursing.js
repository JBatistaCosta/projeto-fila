// src/ui/templates/nursing.js
// Nursing Station — Timeline Multidisciplinar Edition
// Split View: Left (Queue + Actions) | Right (Timeline Feed)

import {
    formatBirthdateString,
    formatTimestamp,
    calculateAge,
    UFS
} from '../../utils/helpers.js';
import { riskColors, formatDate, formatTime, formatWait, ITEMS_PER_PAGE } from './queueTable.js';
import { HospitalPrescriptionView } from '../HospitalPrescriptionView.js';

function sortNursingQueue(list) {
    return [...list].sort((a, b) => {
        // 1. Classificação de Risco Manchester (1=Emergência, menor número = maior prioridade)
        const pa = a.priority || 99, pb = b.priority || 99;
        if (pa !== pb) return pa - pb;
        // 2. Prioridade jurídica (idosos, gestantes, deficientes — isPriority: true vem primeiro)
        const ja = a.isPriority ? 0 : 1, jb = b.isPriority ? 0 : 1;
        if (ja !== jb) return ja - jb;
        // 3. Ordem de chegada (mais antigo primeiro)
        const ta = a.doctorFinishTimestamp?.seconds || a.receptionTimestamp?.seconds || 0;
        const tb = b.doctorFinishTimestamp?.seconds || b.receptionTimestamp?.seconds || 0;
        return ta - tb;
    });
}

function renderNursingRow(p) {
    const style = riskColors[p.priority] || riskColors[6];
    const age = calculateAge(p.birthdate);
    const ageStr = age ? `${age}a` : '';
    const typeLabel = p.nursingType === 'internamento' ? '🛏️ Internamento'
                    : p.nursingType === 'medicacao'    ? '💊 Medicação'
                    : '👁️ Observação';
    const typeBg   = p.nursingType === 'internamento' ? 'bg-orange-100 text-orange-800 border-orange-200'
                    : p.nursingType === 'medicacao'    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    : 'bg-sky-100 text-sky-800 border-sky-200';
    const arrivalTime = p.doctorFinishTimestamp ? formatTime(p.doctorFinishTimestamp) : '--:--';

    // ── Color-coding + contagem de pendentes ─────────────────────────────
    const prescs = p.hospitalPrescriptions || [];
    const isExpiredPresc = (presc) => {
        if (!presc.expires_at) return false;
        const exp = presc.expires_at.seconds
            ? new Date(presc.expires_at.seconds * 1000)
            : new Date(presc.expires_at);
        return new Date() > exp;
    };
    const activePrescs = prescs.filter(pr => !isExpiredPresc(pr));
    const pendingCount = activePrescs.reduce((acc, pr) =>
        acc + (pr.items || []).filter(it => !it.administered).length, 0);
    const totalActive = activePrescs.reduce((acc, pr) =>
        acc + (pr.items || []).length, 0);

    // Verde: tudo administrado | Vermelho: há pendentes | Branco: sem prescrição ativa
    const rowBg = totalActive > 0
        ? (pendingCount === 0 ? 'bg-emerald-50' : 'bg-rose-50')
        : '';

    const pendingCell = activePrescs.length === 0
        ? `<span class="text-slate-400 text-xs italic">Sem prescrição</span>`
        : pendingCount > 0
            ? `<span class="text-rose-600 font-bold text-xs">💊 ${pendingCount} pendente${pendingCount > 1 ? 's' : ''}</span>`
            : `<span class="text-emerald-600 font-bold text-xs">✅ Tudo administrado</span>`;

    return `
        <tr class="hover:brightness-95 transition border-b border-slate-100 ${rowBg}">
            <td class="py-2.5 px-3 w-10">
                <input type="checkbox" value="${p.id}" onchange="window.toggleBatchButton()"
                       class="patient-checkbox w-4 h-4 text-emerald-600 bg-gray-100 border-gray-300 rounded focus:ring-emerald-500 cursor-pointer">
            </td>
            <td class="py-2.5 px-3">
                <span class="inline-block w-2.5 h-2.5 rounded-full mr-1.5" style="background:${style.bg}"></span>
                <span class="font-bold text-slate-800 text-sm">${p.name || 'Sem nome'}</span>
                <span class="text-xs text-slate-400 ml-1">${ageStr}</span>
            </td>
            <td class="py-2.5 px-3">
                <span class="text-xs font-bold px-2 py-0.5 rounded-full border ${typeBg}">${typeLabel}</span>
            </td>
            <td class="py-2.5 px-3 text-xs text-slate-500">${arrivalTime}</td>
            <td class="py-2.5 px-3 text-xs text-slate-500">${p.bed || '-'}</td>
            <td class="py-2.5 px-3">${pendingCell}</td>
            <td class="py-2.5 px-3 text-right">
                <div class="flex gap-1 justify-end">
                    <button data-action="nursing-attend" data-id="${p.id}"
                        class="py-2 px-3 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 text-xs font-bold transition shadow-sm">
                        👤 Atender
                    </button>
                    <button data-action="nursing-call" data-id="${p.id}"
                        class="py-2 px-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 text-xs font-bold transition shadow-sm">
                        📢 Chamar
                    </button>
                </div>
            </td>
        </tr>
    `;
}

// ── Timeline Entry Renderer ──────────────────────────────────────
function renderTimelineEntry(entry) {
    const roleClass = `role-${entry.authorRole || 'sistema'}`;
    const roleColors = {
        medico: 'bg-purple-100 text-purple-700',
        enfermeiro: 'bg-emerald-100 text-emerald-700',
        tecnico: 'bg-blue-100 text-blue-700',
        sistema: 'bg-slate-100 text-slate-600'
    };
    const typeIcons = {
        evolution: '📝',
        medication: '💊',
        vitals: '🩺',
        note: '📌',
        system: '⚙️'
    };

    const roleBadge = roleColors[entry.authorRole] || roleColors.sistema;
    const icon = typeIcons[entry.type] || '📝';
    const time = entry.timestamp ? new Date(entry.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '--:--';
    const date = entry.timestamp ? new Date(entry.timestamp).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';

    return `
        <div class="timeline-entry ${roleClass} animate-fade-in">
            <div class="flex items-start gap-2">
                <span class="timeline-type-icon ${roleBadge} mt-0.5">${icon}</span>
                <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 flex-wrap mb-0.5">
                        <span class="text-xs font-bold text-slate-700">${entry.authorName || 'Sistema'}</span>
                        <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${roleBadge}">${entry.authorRole || 'sistema'}</span>
                        <span class="text-[10px] text-slate-400 ml-auto">${date} ${time}</span>
                    </div>
                    <p class="text-sm text-slate-600 leading-relaxed">${entry.content || ''}</p>
                </div>
            </div>
        </div>
    `;
}

export const nursing = (patients, userUid, state) => {
    const config = state.config || {};

    // Filter nursing patients
    const nursingPatients = patients.filter(p => p.status === 'em-enfermaria');
    const attendedPatient = nursingPatients.find(p => p.status === 'em-enfermaria' && p.nursingAttendedBy === userUid);

    // Separate by type (with sorting: risco Manchester → prioridade jurídica → ordem de chegada)
    const medicacao    = sortNursingQueue(nursingPatients.filter(p => p.nursingType === 'medicacao'));
    // compatibilidade: nursingType undefined ou 'observacao' → fila Observação
    const observacao   = sortNursingQueue(nursingPatients.filter(p => !p.nursingType || p.nursingType === 'observacao'));
    const internamento = sortNursingQueue(nursingPatients.filter(p => p.nursingType === 'internamento'));

    let html = `<div class="flex flex-col lg:flex-row gap-4 h-full">`;

    // ─── LEFT COLUMN: Queue ────────────────────────────────────────────
    const queueCollapsed = state.nursingQueueCollapsed || false;
    html += `<div class="${queueCollapsed ? 'lg:w-0 overflow-hidden opacity-0' : 'lg:w-5/12'} transition-all duration-300 space-y-3">`;

    // Header
    html += `
        <div class="bg-gradient-to-r from-emerald-600 to-teal-600 rounded-xl p-4 shadow-lg text-white">
            <div class="flex items-center justify-between flex-wrap gap-3">
                <div class="flex items-center gap-3">
                    <span class="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center text-xl">🏥</span>
                    <div>
                        <h2 class="text-lg font-black">Posto de Enfermagem</h2>
                        <p class="text-sm text-emerald-100">${nursingPatients.length} paciente(s)</p>
                    </div>
                </div>
                <div class="flex items-center gap-2 flex-wrap">
                    <span class="bg-white/20 px-2.5 py-1 rounded-full text-xs font-bold">💊 ${medicacao.length}</span>
                    <span class="bg-white/20 px-2.5 py-1 rounded-full text-xs font-bold">👁️ ${observacao.length}</span>
                    <span class="bg-white/20 px-2.5 py-1 rounded-full text-xs font-bold">🛏️ ${internamento.length}</span>
                    <button id="btnBatchClose" onclick="window.handleBatchClose()"
                            class="hidden items-center gap-2 bg-white text-emerald-700 hover:bg-emerald-50 font-bold py-1.5 px-3 rounded-lg shadow-sm transition-all text-xs border border-emerald-200">
                        ✅ Encerrar (<span id="batchCount">0</span>)
                    </button>
                </div>
            </div>
        </div>
    `;

    // Station settings
    html += `
        <details class="bg-white rounded-xl border border-slate-200 p-3 shadow-sm">
            <summary class="text-xs font-bold text-slate-600 cursor-pointer select-none">⚙️ Configurações do Posto</summary>
            <div class="mt-3 grid grid-cols-2 gap-3">
                <div>
                    <label class="text-xs text-slate-500 block mb-1">Nome do Posto</label>
                    <input type="text" id="nursing-station-name" class="w-full text-sm border border-slate-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 outline-none" 
                        value="${localStorage.getItem('nursingStationName') || ''}" 
                        onchange="localStorage.setItem('nursingStationName', this.value)">
                </div>
                <div>
                    <label class="text-xs text-slate-500 block mb-1">Operador</label>
                    <input type="text" id="nursing-operator" class="w-full text-sm border border-slate-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 outline-none" 
                        value="${localStorage.getItem('nursingOperator') || ''}" 
                        onchange="localStorage.setItem('nursingOperator', this.value)">
                </div>
            </div>
        </details>
    `;

    // Queue tables
    const renderQueueSection = (title, icon, color, list) => {
        if (list.length === 0) return '';
        return `
            <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div class="bg-${color}-50 border-b border-${color}-100 px-4 py-2 flex items-center justify-between">
                    <h3 class="text-sm font-bold text-${color}-800 flex items-center gap-2">${icon} ${title} (${list.length})</h3>
                    <div class="flex items-center gap-1 text-[10px] text-slate-500">
                        <span class="w-3 h-3 rounded-sm bg-emerald-100 border border-emerald-300 inline-block"></span> Completo
                        <span class="w-3 h-3 rounded-sm bg-rose-100 border border-rose-300 inline-block ml-2"></span> Pendente
                    </div>
                </div>
                <div class="overflow-x-auto">
                    <table class="w-full text-left">
                        <thead>
                            <tr class="text-[10px] text-slate-500 uppercase border-b bg-slate-50">
                                <th class="py-2 px-3 w-10">
                                    <input type="checkbox" class="section-select-all w-4 h-4 text-emerald-600 rounded cursor-pointer border-gray-300 focus:ring-emerald-500"
                                           onchange="window.toggleSectionSelectAll(this)" title="Selecionar todos nesta seção">
                                </th>
                                <th class="py-2 px-3">Paciente</th>
                                <th class="py-2 px-3">Tipo</th>
                                <th class="py-2 px-3">Chegada</th>
                                <th class="py-2 px-3">Leito</th>
                                <th class="py-2 px-3">Prescrições</th>
                                <th class="py-2 px-3 text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody>${list.map(p => renderNursingRow(p)).join('')}</tbody>
                    </table>
                </div>
            </div>
        `;
    };

    html += renderQueueSection('Medicação', '💊', 'emerald', medicacao);
    html += renderQueueSection('Observação', '👁️', 'sky', observacao);
    html += renderQueueSection('Internamento', '🛏️', 'orange', internamento);

    if (nursingPatients.length === 0) {
        html += `
            <div class="bg-white rounded-xl border-2 border-dashed border-slate-200 p-8 text-center text-slate-400">
                <div class="text-4xl mb-2 opacity-50">🏥</div>
                <p class="font-medium">Nenhum paciente na enfermaria.</p>
            </div>
        `;
    }

    html += `</div>`; // close left column

    // ─── RIGHT COLUMN: Attendance + Timeline ───────────────────────────
    html += `<div class="${queueCollapsed ? 'lg:w-full' : 'lg:w-7/12'} transition-all duration-300">`;

    if (attendedPatient) {
        const patient = attendedPatient;
        const age = calculateAge(patient.birthdate);
        const ageStr = age ? `${age} anos` : '';
        const arrival = patient.doctorFinishTimestamp ? formatTime(patient.doctorFinishTimestamp) : '--:--';

        // Leitura dos rascunhos — protege contra re-renders do onSnapshot
        const _nursEvolDraft = (() => {
            try { return localStorage.getItem(`draft_nurs_evol_${state.establishmentId || 'x'}_${patient.id}`) || ''; }
            catch (_) { return ''; }
        })();
        const _nursVitalsDraft = (() => {
            try { return JSON.parse(localStorage.getItem(`draft_nurs_vitals_${state.establishmentId || 'x'}_${patient.id}`) || 'null'); }
            catch (_) { return null; }
        })();
        const typeLabel = patient.nursingType === 'internamento' ? '🛏️ INTERNAMENTO'
                        : patient.nursingType === 'medicacao'    ? '💊 MEDICAÇÃO'
                        : '👁️ OBSERVAÇÃO';
        const typeColor = patient.nursingType === 'internamento' ? 'from-orange-500 to-amber-500'
                        : patient.nursingType === 'medicacao'    ? 'from-emerald-500 to-teal-500'
                        : 'from-sky-500 to-cyan-500';

        // Timeline entries (sorted newest first)
        const timeline = [...(patient.timeline || [])].sort((a, b) =>
            new Date(b.timestamp || 0) - new Date(a.timestamp || 0)
        );

        html += `
            <div class="bg-white rounded-xl shadow-lg border border-slate-200 h-full flex flex-col overflow-hidden">
                <!-- Patient header -->
                <div class="bg-gradient-to-r ${typeColor} text-white p-4 rounded-t-xl flex-shrink-0">
                    <div class="flex justify-between items-start">
                        <div>
                            <h2 class="text-lg font-black">${patient.name}</h2>
                            <div class="flex items-center gap-3 mt-1 text-sm text-white/80">
                                <span>📅 ${ageStr}</span>
                                <span>⏱ Desde ${arrival}</span>
                                <span class="bg-white/20 px-2 py-0.5 rounded-full text-xs font-bold">${typeLabel}</span>
                            </div>
                        </div>
                        <button data-action="nursing-toggle-queue" class="bg-white/20 hover:bg-white/30 p-2 rounded-lg transition text-sm" title="Expandir/Recolher fila">
                            ${queueCollapsed ? '◀' : '▶'}
                        </button>
                    </div>
                    ${patient.bed ? `<div class="mt-2 text-sm"><span class="bg-white/20 px-2 py-0.5 rounded text-xs">Leito: <strong>${patient.bed}</strong></span></div>` : ''}
                </div>

                <!-- Split View: Actions Left | Timeline Right -->
                <div class="flex-1 flex flex-col lg:flex-row overflow-hidden">
                    
                    <!-- LEFT: Actions Panel -->
                    <div class="lg:w-1/2 overflow-y-auto p-4 space-y-3 border-r border-slate-100 custom-scrollbar">
                        
                        <!-- Doctor notes -->
                        ${patient.doctorNotes ? `
                            <details class="bg-purple-50 border border-purple-200 rounded-xl overflow-hidden" open>
                                <summary class="px-3 py-2 text-xs font-bold text-purple-700 cursor-pointer select-none bg-purple-100">📋 Notas do Médico</summary>
                                <div class="p-3 text-xs space-y-1">
                                    ${patient.doctorNotes.evolution ? `<div><span class="font-bold text-purple-600">Evolução:</span> ${patient.doctorNotes.evolution}</div>` : ''}
                                    ${patient.doctorNotes.assessment ? `<div><span class="font-bold text-purple-600">Avaliação:</span> ${patient.doctorNotes.assessment}</div>` : ''}
                                    ${patient.doctorNotes.cid ? `<div><span class="font-bold text-purple-600">CID:</span> ${patient.doctorNotes.cid}</div>` : ''}
                                    ${patient.doctorNotes.diagnosis ? `<div><span class="font-bold text-purple-600">Diagnóstico:</span> ${patient.doctorNotes.diagnosis}</div>` : ''}
                                </div>
                            </details>
                        ` : ''}

                        <!-- Hospital Prescriptions -->
                        <details class="bg-emerald-50 border border-emerald-200 rounded-xl overflow-hidden" open>
                            <summary class="px-3 py-2 text-xs font-bold text-emerald-700 cursor-pointer select-none bg-emerald-100">💉 Prescrições (${(patient.hospitalPrescriptions || []).length})</summary>
                            <div class="p-3">
                                ${(patient.hospitalPrescriptions || []).length === 0
                ? '<p class="text-xs text-slate-400 italic">Nenhuma prescrição hospitalar.</p>'
                : (patient.hospitalPrescriptions || []).map((presc, pi) => {
                    const items = presc.items || [];

                    // Validação de Vencimento
                    let isExpired = false;
                    let expiresDateStr = '';
                    if (presc.expires_at) {
                        const expDate = presc.expires_at.seconds ? new Date(presc.expires_at.seconds * 1000) : new Date(presc.expires_at);
                        isExpired = new Date() > expDate;
                        expiresDateStr = expDate.toLocaleString('pt-BR');
                    }

                    const validityBadge = isExpired ?
                        `<span class="bg-red-500 text-white px-2 py-0.5 rounded-full text-[10px] font-bold shadow animate-pulse">VENCIDA EM: ${expiresDateStr} - AGUARDE RENOVAÇÃO</span>` :
                        (expiresDateStr ? `<span class="bg-emerald-600 text-white px-2 py-0.5 rounded-full text-[10px] font-bold">Válida até: ${expiresDateStr}</span>` : '');

                    return `
                                        <div class="bg-white rounded-lg border ${isExpired ? 'border-red-300' : 'border-slate-200'} p-3 mb-2 shadow-sm relative">
                                            <div class="flex justify-between items-center mb-2">
                                                <div class="flex items-center gap-2">
                                                    <span class="text-[10px] ${isExpired ? 'bg-red-600' : 'bg-emerald-600'} text-white px-2 py-0.5 rounded-full font-bold">Prescrição #${pi + 1}</span>
                                                    ${validityBadge}
                                                </div>
                                                <span class="text-[10px] text-slate-400">${items.length} itens</span>
                                            </div>
                                            ${presc.instructions ? `<div class="text-[10px] bg-yellow-50 border border-yellow-200 rounded px-2 py-1 mb-2 text-yellow-800">⚠️ ${presc.instructions}</div>` : ''}
                                            <div class="divide-y divide-slate-100 ${isExpired ? 'opacity-60' : ''}">
                                                ${items.map((it, ii) => {
                        const viaBadge = { 'EV': 'bg-red-100 text-red-800', 'IM': 'bg-orange-100 text-orange-800', 'VO': 'bg-blue-100 text-blue-800', 'SC': 'bg-pink-100 text-pink-800' };
                        const vClass = viaBadge[it.via] || 'bg-slate-100 text-slate-800';
                        const adminClass = it.administered ? 'bg-green-50' : '';

                        // Disable buttons if expired
                        const disabledAttr = isExpired ? 'disabled' : '';
                        const btnClass = it.administered ? 'bg-green-600 text-white' : (isExpired ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-green-50 text-green-600 border border-green-200 hover:bg-green-100');

                        return `
                                                        <div class="py-1.5 flex items-center justify-between gap-2 ${adminClass}">
                                                            <div class="flex items-center gap-2 flex-1 min-w-0">
                                                                <span class="w-4 text-[10px] text-slate-400 font-bold">${ii + 1}.</span>
                                                                <span class="text-xs font-medium text-slate-800 truncate">${it.name}</span>
                                                                <span class="text-[10px] font-bold text-emerald-700">${it.dose || ''}</span>
                                                                ${it.via ? `<span class="text-[10px] font-black px-1 py-0.5 rounded ${vClass}">${it.via}</span>` : ''}
                                                                <span class="text-[10px] text-slate-500">${it.frequency || ''}</span>
                                                            </div>
                                                            <button data-action="nursing-administer-med" data-patient-id="${patient.id}" data-presc-index="${pi}" data-med-index="${ii}" ${disabledAttr}
                                                                class="py-1 px-2 rounded text-[10px] font-bold transition ${btnClass}">
                                                                ${it.administered ? '✓ Adm.' : (isExpired ? 'Bloq.' : 'Adm.')}
                                                            </button>
                                                        </div>
                                                    `;
                    }).join('')}
                                            </div>
                                        </div>
                                    `;
                }).join('')
            }
                            </div>
                        </details>

                        <!-- Vital Signs Quick Entry -->
                        <details class="bg-sky-50 border border-sky-200 rounded-xl overflow-hidden">
                            <summary class="px-3 py-2 text-xs font-bold text-sky-700 cursor-pointer select-none bg-sky-100">🩺 Registrar Sinais Vitais</summary>
                            <div class="p-3">
                                <div class="grid grid-cols-3 gap-2 mb-3">
                                    <div>
                                        <label class="text-[10px] text-slate-500 block mb-0.5">🫀 PA</label>
                                        <input type="text" id="nurs-pa" value="${_nursVitalsDraft?.pa || ''}" class="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none" placeholder="120/80">
                                    </div>
                                    <div>
                                        <label class="text-[10px] text-slate-500 block mb-0.5">❤️ FC</label>
                                        <input type="number" id="nurs-fc" value="${_nursVitalsDraft?.fc || ''}" class="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none" placeholder="bpm">
                                    </div>
                                    <div>
                                        <label class="text-[10px] text-slate-500 block mb-0.5">🫁 FR</label>
                                        <input type="number" id="nurs-fr" value="${_nursVitalsDraft?.fr || ''}" class="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none" placeholder="irpm">
                                    </div>
                                    <div>
                                        <label class="text-[10px] text-slate-500 block mb-0.5">🌡️ Temp</label>
                                        <input type="number" id="nurs-temp" value="${_nursVitalsDraft?.temp || ''}" class="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none" step="0.1" placeholder="°C">
                                    </div>
                                    <div>
                                        <label class="text-[10px] text-slate-500 block mb-0.5">💨 SpO2</label>
                                        <input type="number" id="nurs-spo2" value="${_nursVitalsDraft?.spo2 || ''}" class="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none" placeholder="%">
                                    </div>
                                    <div>
                                        <label class="text-[10px] text-slate-500 block mb-0.5">🩸 Glicemia</label>
                                        <input type="number" id="nurs-glic" value="${_nursVitalsDraft?.glic || ''}" class="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none" placeholder="mg/dl">
                                    </div>
                                </div>
                                <button data-action="nursing-save-vitals" data-id="${patient.id}" class="w-full py-2 bg-sky-500 text-white rounded-lg hover:bg-sky-600 text-xs font-bold transition shadow-sm">
                                    📊 Salvar Sinais & Registrar na Timeline
                                </button>
                            </div>
                        </details>
                    </div>

                    <!-- RIGHT: Timeline Feed -->
                    <div class="lg:w-1/2 flex flex-col overflow-hidden bg-slate-50/50">
                        <!-- Evolution Composer -->
                        <div class="p-3 border-b border-slate-200 bg-white flex-shrink-0">
                            <label class="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1.5">Nova Evolução</label>
                            <div class="flex gap-2">
                                <textarea id="timeline-new-evolution" rows="2" class="flex-1 text-sm border border-slate-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 outline-none resize-none placeholder:text-slate-300 auto-expand"
                                    placeholder="Registrar evolução, intercorrência...">${_nursEvolDraft}</textarea>
                                <button data-action="nursing-save-evolution" data-id="${patient.id}" class="self-end px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-xs font-bold transition shadow-sm shadow-blue-600/20 shrink-0">
                                    ✈️ Enviar
                                </button>
                            </div>
                        </div>

                        <!-- Timeline Feed -->
                        <div class="flex-1 overflow-y-auto p-4 custom-scrollbar">
                            ${timeline.length > 0 ? `
                                <div class="space-y-0">
                                    ${timeline.map(entry => renderTimelineEntry(entry)).join('')}
                                </div>
                            ` : `
                                <div class="text-center py-8 text-slate-400">
                                    <div class="text-3xl mb-2 opacity-40">📜</div>
                                    <p class="text-sm font-medium">Nenhum registro na timeline.</p>
                                    <p class="text-xs mt-1">Evoluções, medicações e sinais vitais aparecerão aqui.</p>
                                </div>
                            `}
                        </div>
                    </div>
                </div>

                <!-- Footer -->
                <div class="flex-none bg-slate-50 p-3 rounded-b-xl border-t border-slate-200 flex justify-between items-center gap-3 flex-shrink-0">
                    <button data-action="nursing-cancel" data-id="${patient.id}" class="px-4 py-2 border border-slate-300 text-slate-700 font-bold rounded-lg hover:bg-slate-100 text-xs transition">❌ Cancelar</button>
                    <div class="flex gap-2">
                        <button data-action="nursing-send-to-doctor" data-id="${patient.id}" class="px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 text-xs font-bold transition shadow-sm">🩺 Retornar Médico</button>
                        ${patient.nursingType === 'internamento'
                            ? (patient.awaitingRegulation
                                ? `<span class="px-4 py-2 bg-amber-100 text-amber-700 border border-amber-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-not-allowed">⏳ Aguardando Regulação</span>`
                                : `<button data-action="nursing-send-to-admission" data-id="${patient.id}" class="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 text-xs font-bold transition shadow-sm">🛏️ Confirmar Internamento</button>`)
                            : `<button data-action="nursing-discharge" data-id="${patient.id}" class="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 text-xs font-bold transition shadow-sm">✅ Alta</button>`
                        }
                    </div>
                </div>
            </div>
        `;
    } else {
        html += `
            <div class="bg-white rounded-xl shadow-md h-full flex flex-col items-center justify-center text-slate-400 border-2 border-dashed border-slate-200 p-8 text-center min-h-[500px]">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-20 w-20 mb-4 opacity-20 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
                <p class="text-lg font-medium text-slate-500">Selecione um paciente</p>
                <p class="text-sm mt-2">Clique em "Atender" na fila à esquerda.</p>
            </div>
        `;
    }

    html += `</div>`; // close right column
    html += `</div>`; // close main flex

    return html;
};
