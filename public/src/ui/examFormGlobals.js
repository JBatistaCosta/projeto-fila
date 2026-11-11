// Funções globais do formulário estruturado de pedido de exames de imagem (usadas pelos botões inline de ExamRequestForm/ExamView).
// Ficam aqui, fora do main.js, para o módulo Prescrição (médico sem unidade) usar o mesmo formulário.
import { collectSingleExam } from './ExamRequestForm.js';
import { Toast } from './toast.js';

window._examModality = window._examModality || {};   // per-context modality state
window._pendingExams = window._pendingExams || {};   // per-context pending exams list (before submitting a request)

window.setExamModality = function (prefix, modality) {
    window._examModality[prefix] = modality;

    // Button styling update
    const modColors = { RX: 'purple', TC: 'blue', RNM: 'indigo', USG: 'teal', ECG: 'green' };
    ['rx', 'tc', 'rnm', 'usg', 'ecg'].forEach(m => {
        const btn = document.getElementById(`${prefix}-mod-${m}`);
        if (!btn) return;
        const isActive = m.toUpperCase() === modality;
        const color = modColors[m.toUpperCase()] || 'purple';
        btn.className = `exam-mod-btn py-1.5 px-2.5 text-xs font-bold rounded-lg border-2 transition-all hover:shadow ${isActive
            ? `border-${color}-400 bg-${color}-100 text-${color}-800 shadow-sm`
            : `border-gray-200 bg-white text-gray-600`
            }`;
    });

    // Show/hide contrast fields
    const contrastFields = document.getElementById(`${prefix}-contrast-fields`);
    const obsField = document.getElementById(`${prefix}-obs-field`);
    const incField = document.getElementById(`${prefix}-incidences-field`);
    const needsContrast = modality === 'TC' || modality === 'RNM';

    if (contrastFields) contrastFields.className = needsContrast ? 'grid grid-cols-2 gap-2 mb-2' : 'hidden grid grid-cols-2 gap-2 mb-2';
    if (obsField) obsField.className = needsContrast ? 'mb-2' : 'hidden mb-2';
    if (incField) incField.style.display = (modality === 'RX') ? '' : 'none';
};

/**
 * Adds a single exam to the pending list (Step 2 of the form)
 */
window.addExamToPending = function (prefix) {
    const result = collectSingleExam(prefix);
    if (result.error) { Toast.error(result.error); return; }

    if (!window._pendingExams[prefix]) window._pendingExams[prefix] = [];
    window._pendingExams[prefix].push(result.exam);

    // Update the pending exams display
    refreshPendingExamsUI(prefix);

    // Clear only the exam fields (not CID/justification)
    clearExamFieldsOnly(prefix);
    Toast.success(`${result.exam.modality} ${result.exam.bodyPart} adicionado à lista.`);
};

function refreshPendingExamsUI(prefix) {
    const container = document.getElementById(`${prefix}-pending-exams`);
    const countEl = document.getElementById(`${prefix}-pending-count`);
    const emptyMsg = document.getElementById(`${prefix}-pending-empty`);
    const pending = window._pendingExams[prefix] || [];

    if (countEl) countEl.textContent = `${pending.length} exame(s)`;
    if (emptyMsg) emptyMsg.style.display = pending.length > 0 ? 'none' : '';

    if (container) {
        // Remove old items (keep the empty message)
        container.querySelectorAll('.pending-exam-item').forEach(el => el.remove());

        pending.forEach((ex, i) => {
            const side = ex.side && ex.side !== 'N/A' ? ` (${ex.side})` : '';
            const inc = (ex.incidences || []).join(' + ');
            const contrast = ex.contrast === 'com' ? '💉 c/ contr.' : ex.contrast === 'com-sem' ? '💉 c/s contr.' : '';
            const modColors = { RX: 'bg-purple-200 text-purple-800', TC: 'bg-blue-200 text-blue-800', RNM: 'bg-blue-200 text-blue-800', USG: 'bg-teal-200 text-teal-800', ECG: 'bg-green-200 text-green-800' };

            const div = document.createElement('div');
            div.className = 'pending-exam-item flex items-center justify-between bg-blue-50 border border-blue-100 rounded-lg px-2 py-1.5 group';
            div.innerHTML = `
                <div class="flex items-center gap-2 min-w-0">
                    <span class="w-4 h-4 bg-blue-200 text-blue-800 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0">${i + 1}</span>
                    <span class="text-[10px] font-black px-1 py-0.5 rounded ${modColors[ex.modality] || 'bg-gray-200 text-gray-800'}">${ex.modality}</span>
                    <span class="text-xs font-medium text-gray-800 truncate">${ex.bodyPart}${side}</span>
                    ${inc ? `<span class="text-[10px] text-purple-500">📐 ${inc}</span>` : ''}
                    ${contrast ? `<span class="text-[10px] text-blue-500">${contrast}</span>` : ''}
                </div>
                <button type="button" onclick="window.removePendingExam('${prefix}', ${i})"
                    class="opacity-0 group-hover:opacity-100 p-1 text-red-400 hover:text-red-600 rounded text-xs transition" title="Remover">✕</button>
            `;
            container.appendChild(div);
        });
    }
}

window.removePendingExam = function (prefix, index) {
    if (window._pendingExams[prefix]) {
        window._pendingExams[prefix].splice(index, 1);
        refreshPendingExamsUI(prefix);
    }
};

function clearExamFieldsOnly(prefix) {
    const fields = ['exam-body', 'exam-obs', 'exam-incidence-input', 'exam-contrast-type'];
    fields.forEach(f => {
        const el = document.getElementById(`${prefix}-${f}`);
        if (el) el.value = '';
    });
    const sideEl = document.getElementById(`${prefix}-exam-side`);
    if (sideEl) sideEl.selectedIndex = 0;
    const contrastEl = document.getElementById(`${prefix}-exam-contrast`);
    if (contrastEl) contrastEl.selectedIndex = 0;
    const chips = document.getElementById(`${prefix}-incidence-chips`);
    if (chips) chips.innerHTML = '';
}

window.clearExamForm = function (prefix) {
    clearExamFieldsOnly(prefix);
    // Also clear CID/justification and pending list
    const cidEl = document.getElementById(`${prefix}-req-cid`);
    const justEl = document.getElementById(`${prefix}-req-justification`);
    if (cidEl) cidEl.value = '';
    if (justEl) justEl.value = '';
    window._pendingExams[prefix] = [];
    refreshPendingExamsUI(prefix);
};

window.addIncidenceChip = function (prefix, value) {
    if (!value) return;
    const container = document.getElementById(`${prefix}-incidence-chips`);
    if (!container) return;
    const existing = Array.from(container.querySelectorAll('.incidence-chip')).map(c => c.dataset.value);
    if (existing.includes(value)) return;

    const chip = document.createElement('span');
    chip.className = 'incidence-chip inline-flex items-center gap-1 px-2 py-0.5 bg-purple-100 text-purple-800 rounded-full text-[11px] font-bold';
    chip.dataset.value = value;
    chip.innerHTML = `${value} <button type="button" onclick="this.parentElement.remove()" class="text-purple-400 hover:text-red-600 ml-0.5 font-black">×</button>`;
    container.appendChild(chip);

    const input = document.getElementById(`${prefix}-exam-incidence-input`);
    if (input) input.value = '';
};

