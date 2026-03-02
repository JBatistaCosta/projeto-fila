// src/ui/ExamRequestForm.js
// Shared module for structured imaging exam request forms
// Supports GROUPED requests: multiple exams share a single CID-10/HD + Justificativa

// ─── DATA ────────────────────────────────────────────────────────────────────

const BODY_PARTS = [
    'Tórax', 'Abdômen', 'Crânio', 'Seios da Face', 'Coluna Cervical', 'Coluna Torácica',
    'Coluna Lombar', 'Coluna Sacral', 'Pelve/Bacia', 'Ombro', 'Braço', 'Cotovelo',
    'Antebraço', 'Punho', 'Mão', 'Dedos da Mão', 'Quadril', 'Coxa', 'Joelho',
    'Perna', 'Tornozelo', 'Pé', 'Calcâneo', 'Dedos do Pé', 'Costelas', 'Esterno',
    'Clavícula', 'Escápula', 'Mandíbula', 'ATM', 'Órbita', 'Arcos Zigomáticos',
    'Coluna Total', 'Sacroilíacas'
];

const SIDES = ['N/A', 'Bilateral', 'Direito', 'Esquerdo'];

const RX_INCIDENCES = [
    'PA', 'AP', 'Perfil', 'Oblíqua', 'Lateral', 'Axial',
    'Ântero-Posterior', 'PA + Perfil', 'AP + Perfil',
    'Oblíqua D', 'Oblíqua E', 'Panorâmica',
    'Incidência de Towne', 'Incidência de Waters',
    'Incidência de Caldwell', 'Incidência de Hirtz',
    'AP + Lateral', 'Lordótica', 'Em Flexão', 'Em Extensão',
    'Com Carga', 'Comparativa'
];

const CONTRAST_TYPES = [
    'Iodado EV', 'Iodado VO', 'Gadolínio EV', 'Bário VO', 'Bário Retal', 'Ar (duplo contraste)'
];

// ─── PANEL RENDERER ──────────────────────────────────────────────────────────

/**
 * Renders the full exam request panel with grouped requests.
 * Data structure: imagingRequests = [{ cid, justification, createdAt, exams: [{ modality, bodyPart, side, ... }] }]
 * @param {string} context - 'doctor' or 'radiology'
 * @param {Array} existingRequests - array of request group objects
 * @param {string} patientId - patient ID
 */
export function renderExamRequestPanel(context, existingRequests = [], patientId = '') {
    const prefix = context === 'radiology' ? 'rx' : 'doc';

    return `
        <!-- Existing Request Groups -->
        <div class="mb-4">
            <h4 class="text-sm font-bold text-gray-700 mb-2 flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-purple-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                Solicitações de Exames (${existingRequests.length} solicitação${existingRequests.length !== 1 ? 'ões' : ''})
            </h4>
            <div id="${prefix}-requests-list" class="space-y-3">
                ${existingRequests.length === 0
            ? '<p class="text-xs text-gray-400 italic py-2">Nenhuma solicitação de exame.</p>'
            : existingRequests.map((req, ri) => renderRequestGroup(req, ri, context)).join('')
        }
            </div>
        </div>

        <!-- New Request Form -->
        <div class="bg-gradient-to-br from-gray-50 to-purple-50/30 border border-purple-200 rounded-xl p-4 shadow-sm">
            <h4 class="text-xs font-bold text-purple-800 mb-3 uppercase flex items-center gap-2">
                <span class="w-5 h-5 bg-purple-600 text-white rounded-full text-[10px] flex items-center justify-center font-black">+</span>
                Nova Solicitação de Exame de Imagem
            </h4>

            <!-- STEP 1: CID-10 + Justificativa (shared for all exams in this request) -->
            <div class="bg-white border-2 border-purple-200 rounded-lg p-3 mb-3">
                <div class="flex items-center gap-2 mb-2">
                    <span class="w-5 h-5 bg-purple-500 text-white rounded-full text-[10px] font-black flex items-center justify-center">1</span>
                    <span class="text-xs font-bold text-purple-700 uppercase">Indicação Clínica</span>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                        <label class="text-[10px] font-bold text-gray-500 uppercase block mb-1">HD / CID-10</label>
                        <input type="text" id="${prefix}-req-cid" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-300 outline-none" placeholder="Ex: J18.9 - Pneumonia">
                    </div>
                    <div>
                        <label class="text-[10px] font-bold text-gray-500 uppercase block mb-1">Justificativa <span class="text-red-500">* obrigatório</span></label>
                        <input type="text" id="${prefix}-req-justification" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-red-200 outline-none border-red-200" placeholder="Investigação diagnóstica...">
                    </div>
                </div>
            </div>

            <!-- STEP 2: Exams list for this request -->
            <div class="bg-white border-2 border-indigo-200 rounded-lg p-3 mb-3">
                <div class="flex items-center justify-between mb-2">
                    <div class="flex items-center gap-2">
                        <span class="w-5 h-5 bg-indigo-500 text-white rounded-full text-[10px] font-black flex items-center justify-center">2</span>
                        <span class="text-xs font-bold text-indigo-700 uppercase">Exames desta Solicitação</span>
                    </div>
                    <span id="${prefix}-pending-count" class="text-[10px] bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full font-bold">0 exame(s)</span>
                </div>

                <!-- Pending exams list -->
                <div id="${prefix}-pending-exams" class="space-y-1 mb-3">
                    <p class="text-xs text-gray-400 italic" id="${prefix}-pending-empty">Adicione exames abaixo.</p>
                </div>

                <!-- Exam adder form -->
                <div class="bg-gray-50 rounded-lg p-3 border border-gray-200">
                    <!-- Modality -->
                    <div class="flex gap-1.5 mb-2 flex-wrap">
                        ${['RX', 'TC', 'RNM', 'USG', 'ECG'].map(m => {
            const icons = { RX: '🦴', TC: '🧠', RNM: '🧲', USG: '📡', ECG: '💓' };
            const colors = { RX: 'purple', TC: 'blue', RNM: 'indigo', USG: 'teal', ECG: 'green' };
            const isDefault = m === 'RX';
            const c = colors[m];
            return `<button type="button" onclick="window.setExamModality('${prefix}', '${m}')" id="${prefix}-mod-${m.toLowerCase()}"
                                class="exam-mod-btn py-1.5 px-2.5 text-xs font-bold rounded-lg border-2 transition-all hover:shadow ${isDefault ? `border-${c}-400 bg-${c}-100 text-${c}-800 shadow-sm` : `border-gray-200 bg-white text-gray-600`}">
                                ${icons[m]} ${m}
                            </button>`;
        }).join('')}
                    </div>

                    <!-- Body Part + Side -->
                    <div class="grid grid-cols-3 gap-2 mb-2">
                        <div class="col-span-1">
                            <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Parte do Corpo *</label>
                            <input type="text" list="${prefix}-bp-list" id="${prefix}-exam-body" class="w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-purple-300 outline-none" placeholder="Tórax...">
                            <datalist id="${prefix}-bp-list">${BODY_PARTS.map(bp => `<option value="${bp}">`).join('')}</datalist>
                        </div>
                        <div>
                            <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Lateralidade</label>
                            <select id="${prefix}-exam-side" class="w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-purple-300 outline-none">
                                ${SIDES.map(s => `<option value="${s}">${s}</option>`).join('')}
                            </select>
                        </div>
                        <div id="${prefix}-incidences-field">
                            <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Incidência(s)</label>
                            <div class="flex flex-wrap gap-1 min-h-[20px]" id="${prefix}-incidence-chips"></div>
                            <input type="text" list="${prefix}-inc-list" id="${prefix}-exam-incidence-input" class="w-full text-xs border border-gray-300 rounded-lg px-2 py-1 mt-0.5 focus:ring-2 focus:ring-purple-300 outline-none" placeholder="PA, Perfil...">
                            <datalist id="${prefix}-inc-list">${RX_INCIDENCES.map(i => `<option value="${i}">`).join('')}</datalist>
                        </div>
                    </div>

                    <!-- Contrast fields (TC/RNM only) -->
                    <div id="${prefix}-contrast-fields" class="hidden grid grid-cols-2 gap-2 mb-2">
                        <div>
                            <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Contraste</label>
                            <select id="${prefix}-exam-contrast" class="w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-purple-300 outline-none">
                                <option value="sem">Sem Contraste</option>
                                <option value="com">Com Contraste</option>
                                <option value="com-sem">Com e Sem Contraste</option>
                            </select>
                        </div>
                        <div>
                            <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Tipo de Contraste</label>
                            <select id="${prefix}-exam-contrast-type" class="w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-purple-300 outline-none">
                                <option value="">N/A</option>
                                ${CONTRAST_TYPES.map(c => `<option value="${c}">${c}</option>`).join('')}
                            </select>
                        </div>
                    </div>

                    <!-- Observation for TC/RNM -->
                    <div id="${prefix}-obs-field" class="hidden mb-2">
                        <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Observação</label>
                        <input type="text" id="${prefix}-exam-obs" class="w-full text-xs border border-gray-300 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-purple-300 outline-none" placeholder="Protocolo especial, jejum...">
                    </div>

                    <!-- Add to pending list button -->
                    <button type="button" onclick="window.addExamToPending('${prefix}')"
                        class="w-full py-2 bg-indigo-500 text-white rounded-lg hover:bg-indigo-600 text-sm font-bold transition shadow-sm flex items-center justify-center gap-2">
                        <span class="text-base">+</span> Adicionar Exame à Lista
                    </button>
                </div>
            </div>

            <!-- STEP 3: Submit the full request -->
            <div class="flex justify-end gap-2">
                <button type="button" onclick="window.clearExamForm('${prefix}')" class="px-4 py-2 text-xs text-gray-500 border border-gray-300 rounded-lg hover:bg-gray-100 transition">Limpar Tudo</button>
                <button type="button" data-action="submit-exam-request" data-context="${context}" data-patient="${patientId}"
                    class="px-5 py-2.5 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm font-bold transition shadow-md flex items-center gap-2 hover:-translate-y-0.5">
                    📋 Enviar Solicitação
                </button>
            </div>
        </div>
    `;
}

// ─── REQUEST GROUP RENDERER ──────────────────────────────────────────────────

function renderRequestGroup(req, reqIndex, context) {
    const prefix = context === 'radiology' ? 'rx' : 'doc';
    const exams = req.exams || [];
    const totalExams = exams.length;
    const doneCount = exams.filter(e => e.status === 'realizado').length;
    const failCount = exams.filter(e => e.status === 'nao-realizado').length;
    const pendingCount = totalExams - doneCount - failCount;

    // Progress bar
    const pctDone = totalExams > 0 ? Math.round((doneCount / totalExams) * 100) : 0;
    const pctFail = totalExams > 0 ? Math.round((failCount / totalExams) * 100) : 0;

    let borderColor = 'border-yellow-200';
    if (doneCount === totalExams && totalExams > 0) borderColor = 'border-green-300';
    else if (failCount > 0) borderColor = 'border-red-200';

    return `
        <div class="bg-white ${borderColor} border-2 rounded-xl overflow-hidden shadow-sm group/req">
            <!-- Request Header -->
            <div class="bg-gradient-to-r from-purple-50 to-indigo-50 px-3 py-2 border-b flex items-center justify-between">
                <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="text-[10px] bg-purple-600 text-white px-2 py-0.5 rounded-full font-bold">#${reqIndex + 1}</span>
                        ${req.cid ? `<span class="text-xs font-bold text-purple-800">🏷 ${req.cid}</span>` : ''}
                        <span class="text-[10px] text-gray-400">${totalExams} exame${totalExams !== 1 ? 's' : ''}</span>
                    </div>
                    ${req.justification ? `<div class="text-[11px] text-gray-600 mt-0.5 truncate">📋 ${req.justification}</div>` : ''}
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    ${context === 'radiology' ? `
                        <div class="flex gap-1 text-[10px] font-bold">
                            ${doneCount > 0 ? `<span class="bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full">✓${doneCount}</span>` : ''}
                            ${failCount > 0 ? `<span class="bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full">✕${failCount}</span>` : ''}
                            ${pendingCount > 0 ? `<span class="bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded-full">⏳${pendingCount}</span>` : ''}
                        </div>
                    ` : ''}
                    <button data-action="remove-exam-request" data-request-index="${reqIndex}" data-context="${context}"
                        class="opacity-0 group-hover/req:opacity-100 p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition text-xs" title="Remover solicitação">🗑</button>
                </div>
            </div>

            ${context === 'radiology' && totalExams > 0 ? `
                <div class="h-1 bg-gray-100 flex">
                    <div class="bg-green-400 transition-all" style="width:${pctDone}%"></div>
                    <div class="bg-red-400 transition-all" style="width:${pctFail}%"></div>
                </div>
            ` : ''}

            <!-- Exams in this request -->
            <div class="divide-y divide-gray-100">
                ${exams.map((ex, ei) => renderExamInGroup(ex, ei, reqIndex, context)).join('')}
            </div>
        </div>
    `;
}

function renderExamInGroup(ex, examIndex, reqIndex, context) {
    const modality = ex.modality || 'RX';
    const body = ex.bodyPart || '';
    const side = ex.side && ex.side !== 'N/A' ? ` (${ex.side})` : '';
    const incidences = (ex.incidences || []).join(' + ');
    const contrast = ex.contrast === 'com' ? '💉 c/ contraste' : ex.contrast === 'com-sem' ? '💉 c/ e s/ contraste' : '';
    const contrastType = ex.contrastType || '';

    const modColors = {
        'RX': 'bg-purple-200 text-purple-800',
        'TC': 'bg-blue-200 text-blue-800',
        'RNM': 'bg-indigo-200 text-indigo-800',
        'USG': 'bg-teal-200 text-teal-800',
        'ECG': 'bg-green-200 text-green-800'
    };
    const modClass = modColors[modality] || 'bg-gray-200 text-gray-800';

    let statusClass = '';
    let statusBadge = '';
    if (context === 'radiology') {
        if (ex.status === 'realizado') {
            statusClass = 'bg-green-50';
            statusBadge = '<span class="px-2 py-0.5 bg-green-500 text-white text-[10px] font-bold rounded-full">✓ REALIZADO</span>';
        } else if (ex.status === 'nao-realizado') {
            statusClass = 'bg-red-50';
            statusBadge = '<span class="px-2 py-0.5 bg-red-500 text-white text-[10px] font-bold rounded-full">✕ NÃO REALIZ.</span>';
        } else {
            statusClass = '';
            statusBadge = '<span class="px-2 py-0.5 bg-yellow-100 text-yellow-800 text-[10px] font-bold rounded-full animate-pulse">⏳ PENDENTE</span>';
        }
    }

    return `
        <div class="px-3 py-2 flex items-center justify-between gap-2 group/exam hover:bg-gray-50 transition ${statusClass}">
            <div class="flex items-center gap-2 flex-1 min-w-0">
                <span class="w-4 h-4 bg-gray-200 text-gray-600 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0">${examIndex + 1}</span>
                <span class="text-[10px] font-black px-1.5 py-0.5 rounded ${modClass}">${modality}</span>
                <span class="text-sm font-medium text-gray-800 truncate">${body}${side}</span>
                ${incidences ? `<span class="text-[10px] text-purple-500">📐 ${incidences}</span>` : ''}
                ${contrast ? `<span class="text-[10px] text-blue-500">${contrast}${contrastType ? ' (' + contrastType + ')' : ''}</span>` : ''}
                ${ex.observation ? `<span class="text-[10px] text-gray-400 italic">💬 ${ex.observation}</span>` : ''}
            </div>
            <div class="flex items-center gap-1 shrink-0">
                ${statusBadge}
                ${context === 'radiology' ? `
                    <button data-action="set-exam-status" data-request-index="${reqIndex}" data-exam-index="${examIndex}" data-status="realizado" title="Realizado"
                        class="py-1 px-1.5 rounded-lg text-xs font-bold transition ${ex.status === 'realizado' ? 'bg-green-600 text-white shadow-sm' : 'bg-green-50 text-green-600 hover:bg-green-100 border border-green-200'}">✓</button>
                    <button data-action="set-exam-status" data-request-index="${reqIndex}" data-exam-index="${examIndex}" data-status="nao-realizado" title="Não Realizado"
                        class="py-1 px-1.5 rounded-lg text-xs font-bold transition ${ex.status === 'nao-realizado' ? 'bg-red-600 text-white shadow-sm' : 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-200'}">✕</button>
                ` : ''}
                <button data-action="remove-exam-from-request" data-request-index="${reqIndex}" data-exam-index="${examIndex}" data-context="${context}"
                    class="opacity-0 group-hover/exam:opacity-100 p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition text-xs" title="Remover">🗑</button>
            </div>
            ${ex.naoRealizadoMotivo ? `<div class="w-full text-[10px] text-red-500 italic ml-6 -mt-1">Motivo: ${ex.naoRealizadoMotivo}</div>` : ''}
        </div>
    `;
}

// ─── UTILITY EXPORTS ─────────────────────────────────────────────────────────

/**
 * Collects a single exam from the form fields (for the pending list)
 */
export function collectSingleExam(prefix) {
    const activeModality = window._examModality?.[prefix] || 'RX';
    const bodyPart = document.getElementById(`${prefix}-exam-body`)?.value?.trim();
    const side = document.getElementById(`${prefix}-exam-side`)?.value || 'N/A';

    if (!bodyPart) return { error: 'Informe a parte do corpo.' };

    const exam = {
        modality: activeModality,
        bodyPart,
        side,
        status: 'pendente'
    };

    if (activeModality === 'RX') {
        const chips = document.querySelectorAll(`#${prefix}-incidence-chips .incidence-chip`);
        exam.incidences = Array.from(chips).map(c => c.dataset.value);
    }

    if (activeModality === 'TC' || activeModality === 'RNM') {
        exam.contrast = document.getElementById(`${prefix}-exam-contrast`)?.value || 'sem';
        exam.contrastType = document.getElementById(`${prefix}-exam-contrast-type`)?.value || '';
        exam.observation = document.getElementById(`${prefix}-exam-obs`)?.value?.trim() || '';
    }

    return { exam };
}

/**
 * Collects the full request (CID + justification + pending exams)
 */
export function collectFullRequest(prefix) {
    const cid = document.getElementById(`${prefix}-req-cid`)?.value?.trim() || '';
    const justification = document.getElementById(`${prefix}-req-justification`)?.value?.trim() || '';

    if (!justification) return { error: 'A justificativa é obrigatória.' };

    const pendingExams = window._pendingExams?.[prefix] || [];
    if (pendingExams.length === 0) return { error: 'Adicione pelo menos um exame à lista.' };

    return {
        request: {
            cid,
            justification,
            exams: pendingExams,
            createdAt: new Date().toISOString()
        }
    };
}

export { BODY_PARTS, SIDES, RX_INCIDENCES, CONTRAST_TYPES };
