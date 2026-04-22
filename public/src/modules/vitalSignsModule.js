// src/modules/vitalSignsModule.js
// Vital signs recording module — creates FHIR Observation events in care_timeline.

import { addTimelineEvent } from '../services/TimelineService.js';
import { state } from '../core/firebaseConfig.js';

// LOINC codes for each vital sign
const LOINC = {
    bpSys:  '8480-6',
    bpDia:  '8462-4',
    hr:     '8867-4',
    temp:   '8310-5',
    spo2:   '2708-6',
    fr:     '9279-1',
    weight: '29463-7',
    height: '8302-2',
};

const ALERT_RANGES = {
    bpSys:  { min: 90,   max: 180  },
    bpDia:  { min: 60,   max: 110  },
    hr:     { min: 50,   max: 130  },
    temp:   { min: 35.0, max: 38.5 },
    spo2:   { min: 92,   max: 100  },
    fr:     { min: 12,   max: 25   },
};

function _parseNum(v) {
    const n = parseFloat(String(v).replace(',', '.'));
    return isNaN(n) ? null : n;
}

function _getAlerts(data) {
    const alerts = [];
    for (const [key, range] of Object.entries(ALERT_RANGES)) {
        const v = _parseNum(data[key]);
        if (v == null) continue;
        if (v < range.min) alerts.push(`${key.toUpperCase()} baixo: ${v}`);
        if (v > range.max) alerts.push(`${key.toUpperCase()} alto: ${v}`);
    }
    return alerts;
}

const MODAL_ID = 'vital-signs-modal';

/**
 * Opens the vital signs recording form modal.
 * @param {string} patientId
 * @param {string} [sector='enfermagem']
 */
export function openVitalSignsForm(patientId, sector = 'enfermagem') {
    if (!patientId || !state.establishmentId) return;

    let modal = document.getElementById(MODAL_ID);
    if (!modal) {
        modal = document.createElement('div');
        modal.id = MODAL_ID;
        document.body.appendChild(modal);
    }

    modal.innerHTML = `
        <div class="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4">
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
                <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                    <h2 class="text-base font-bold text-gray-800">📊 Registrar Sinais Vitais</h2>
                    <button id="vs-close" class="text-gray-400 hover:text-gray-600 text-xl font-bold">×</button>
                </div>
                <div class="p-6 space-y-4">
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="text-xs font-medium text-gray-600">PA Sistólica (mmHg)</label>
                            <input id="vs-bp-sys" type="number" min="60" max="300" placeholder="120"
                                class="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-400 outline-none">
                        </div>
                        <div>
                            <label class="text-xs font-medium text-gray-600">PA Diastólica (mmHg)</label>
                            <input id="vs-bp-dia" type="number" min="30" max="200" placeholder="80"
                                class="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-400 outline-none">
                        </div>
                        <div>
                            <label class="text-xs font-medium text-gray-600">FC (bpm)</label>
                            <input id="vs-hr" type="number" min="20" max="300" placeholder="72"
                                class="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-400 outline-none">
                        </div>
                        <div>
                            <label class="text-xs font-medium text-gray-600">FR (irpm)</label>
                            <input id="vs-fr" type="number" min="4" max="60" placeholder="16"
                                class="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-400 outline-none">
                        </div>
                        <div>
                            <label class="text-xs font-medium text-gray-600">Temperatura (°C)</label>
                            <input id="vs-temp" type="number" min="30" max="44" step="0.1" placeholder="36.5"
                                class="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-400 outline-none">
                        </div>
                        <div>
                            <label class="text-xs font-medium text-gray-600">SpO₂ (%)</label>
                            <input id="vs-spo2" type="number" min="50" max="100" placeholder="98"
                                class="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-400 outline-none">
                        </div>
                        <div>
                            <label class="text-xs font-medium text-gray-600">Peso (kg)</label>
                            <input id="vs-weight" type="number" min="0.5" max="500" step="0.1" placeholder=""
                                class="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-400 outline-none">
                        </div>
                        <div>
                            <label class="text-xs font-medium text-gray-600">Altura (cm)</label>
                            <input id="vs-height" type="number" min="20" max="250" placeholder=""
                                class="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-400 outline-none">
                        </div>
                    </div>
                    <div>
                        <label class="text-xs font-medium text-gray-600">Observações</label>
                        <textarea id="vs-obs" rows="2" placeholder="Observações adicionais…"
                            class="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-400 outline-none resize-none"></textarea>
                    </div>
                    <div id="vs-alerts" class="hidden rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 space-y-1"></div>
                </div>
                <div class="flex justify-end gap-3 px-6 py-4 border-t border-gray-100">
                    <button id="vs-cancel" class="px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50">Cancelar</button>
                    <button id="vs-save" class="px-5 py-2 text-sm font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-sm">
                        💾 Registrar
                    </button>
                </div>
            </div>
        </div>`;

    const close = () => { modal.innerHTML = ''; modal.remove(); };
    modal.querySelector('#vs-close')?.addEventListener('click', close);
    modal.querySelector('#vs-cancel')?.addEventListener('click', close);

    modal.querySelector('#vs-save')?.addEventListener('click', async () => {
        const data = {
            bpSys:  _parseNum(modal.querySelector('#vs-bp-sys')?.value),
            bpDia:  _parseNum(modal.querySelector('#vs-bp-dia')?.value),
            hr:     _parseNum(modal.querySelector('#vs-hr')?.value),
            fr:     _parseNum(modal.querySelector('#vs-fr')?.value),
            temp:   _parseNum(modal.querySelector('#vs-temp')?.value),
            spo2:   _parseNum(modal.querySelector('#vs-spo2')?.value),
            weight: _parseNum(modal.querySelector('#vs-weight')?.value),
            height: _parseNum(modal.querySelector('#vs-height')?.value),
        };

        const hasAny = Object.values(data).some(v => v != null);
        if (!hasAny) {
            alert('Preencha pelo menos um sinal vital.');
            return;
        }

        const alerts = _getAlerts(data);
        const alertsEl = modal.querySelector('#vs-alerts');

        if (alerts.length > 0) {
            alertsEl.innerHTML = '<strong>⚠️ Valores fora da normalidade:</strong><ul class="mt-1 space-y-0.5">' +
                alerts.map(a => `<li>• ${a}</li>`).join('') + '</ul>';
            alertsEl.classList.remove('hidden');
        }

        const obs = modal.querySelector('#vs-obs')?.value?.trim() || null;

        await addTimelineEvent(state.establishmentId, patientId, 'vital_signs', {
            ...data,
            loincCodes: LOINC,
            observations: obs,
            alertFlags: alerts,
        }, { sector });

        close();

        if (alerts.length) {
            setTimeout(() => {
                alert(`⚠️ Sinais vitais registrados com alertas:\n${alerts.join('\n')}`);
            }, 100);
        }
    });
}

/**
 * Renders a "Register vital signs" button that can be embedded in any template.
 * @param {string} patientId
 * @param {string} [sector]
 * @returns {string} HTML string
 */
export function renderVitalSignsButton(patientId, sector = 'enfermagem') {
    return `<button
        onclick="window._vitalSignsModule?.openVitalSignsForm('${patientId}', '${sector}')"
        class="flex items-center gap-2 px-3 py-2 text-sm font-medium text-teal-700 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition">
        📊 Sinais Vitais
    </button>`;
}

// Expose globally so inline HTML handlers can call it
window._vitalSignsModule = { openVitalSignsForm };
