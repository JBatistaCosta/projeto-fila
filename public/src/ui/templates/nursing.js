// src/ui/templates/nursing.js
// Nursing Station (Enfermaria) module template
// Shows patients in observation, medication, or awaiting internment

import {
    formatBirthdateString,
    formatTimestamp,
    calculateAge,
    UFS
} from '../../utils/helpers.js';
import { riskColors, formatDate, formatTime, formatWait, ITEMS_PER_PAGE } from './queueTable.js';
import { HospitalPrescriptionView } from '../HospitalPrescriptionView.js';

function renderNursingRow(p) {
    const style = riskColors[p.priority] || riskColors[6];
    const age = calculateAge(p.birthdate);
    const ageStr = age ? `${age}a` : '';
    const typeLabel = p.nursingType === 'internamento' ? '🛏️ Internamento' : '💊 Medicação/Obs';
    const typeBg = p.nursingType === 'internamento' ? 'bg-orange-100 text-orange-800 border-orange-200' : 'bg-emerald-100 text-emerald-800 border-emerald-200';
    const arrivalTime = p.doctorFinishTimestamp ? formatTime(p.doctorFinishTimestamp) : '--:--';

    return `
        <tr class="hover:bg-gray-50 transition border-b border-gray-100">
            <td class="py-2 px-3">
                <span class="inline-block w-2.5 h-2.5 rounded-full mr-1" style="background:${style.bg}"></span>
                <span class="font-bold text-gray-800 text-sm">${p.name || 'Sem nome'}</span>
                <span class="text-xs text-gray-400 ml-1">${ageStr}</span>
            </td>
            <td class="py-2 px-3">
                <span class="text-xs font-bold px-2 py-0.5 rounded-full border ${typeBg}">${typeLabel}</span>
            </td>
            <td class="py-2 px-3 text-xs text-gray-500">${arrivalTime}</td>
            <td class="py-2 px-3 text-xs text-gray-500">${p.bed || '-'}</td>
            <td class="py-2 px-3 text-right">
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

export const nursing = (patients, userUid, state) => {
    const config = state.config || {};

    // Filter nursing patients
    const nursingPatients = patients.filter(p => p.status === 'em-enfermaria');
    const attendedPatient = nursingPatients.find(p => p.status === 'em-enfermaria' && p.nursingAttendedBy === userUid);

    // Separate by type
    const observacao = nursingPatients.filter(p => p.nursingType !== 'internamento');
    const internamento = nursingPatients.filter(p => p.nursingType === 'internamento');

    let html = `<div class="flex flex-col lg:flex-row gap-6 h-full">`;

    // ─── LEFT COLUMN: Queue ────────────────────────────────────────────
    const queueCollapsed = state.nursingQueueCollapsed || false;
    html += `<div class="${queueCollapsed ? 'lg:w-0 overflow-hidden opacity-0' : 'lg:w-1/2'} transition-all duration-300 space-y-4">`;

    // Header
    html += `
        <div class="bg-gradient-to-r from-emerald-600 to-teal-600 rounded-xl p-4 shadow-lg text-white">
            <div class="flex items-center justify-between">
                <div class="flex items-center gap-3">
                    <span class="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center text-xl">🏥</span>
                    <div>
                        <h2 class="text-xl font-black">Posto de Enfermagem</h2>
                        <p class="text-sm text-emerald-100">${nursingPatients.length} paciente(s) na enfermaria</p>
                    </div>
                </div>
                <div class="flex gap-2 text-xs font-bold">
                    <span class="bg-white/20 px-3 py-1 rounded-full">💊 ${observacao.length} Obs</span>
                    <span class="bg-white/20 px-3 py-1 rounded-full">🛏️ ${internamento.length} Int</span>
                </div>
            </div>
        </div>
    `;

    // Station settings
    html += `
        <details class="bg-white rounded-lg border p-3 shadow-sm">
            <summary class="text-xs font-bold text-gray-600 cursor-pointer select-none">⚙️ Configurações do Posto</summary>
            <div class="mt-3 grid grid-cols-2 gap-3">
                <div>
                    <label class="text-xs text-gray-500 block mb-1">Nome do Posto</label>
                    <input type="text" id="nursing-station-name" class="w-full text-sm border rounded px-2 py-1" 
                        value="${localStorage.getItem('nursingStationName') || ''}" 
                        onchange="localStorage.setItem('nursingStationName', this.value)">
                </div>
                <div>
                    <label class="text-xs text-gray-500 block mb-1">Operador</label>
                    <input type="text" id="nursing-operator" class="w-full text-sm border rounded px-2 py-1" 
                        value="${localStorage.getItem('nursingOperator') || ''}" 
                        onchange="localStorage.setItem('nursingOperator', this.value)">
                </div>
            </div>
        </details>
    `;

    // Observation queue table
    if (observacao.length > 0) {
        html += `
            <div class="bg-white rounded-xl border shadow-sm overflow-hidden">
                <div class="bg-emerald-50 border-b px-4 py-2 flex items-center justify-between">
                    <h3 class="text-sm font-bold text-emerald-800 flex items-center gap-2">💊 Medicação / Observação (${observacao.length})</h3>
                </div>
                <div class="overflow-x-auto">
                    <table class="w-full text-left">
                        <thead>
                            <tr class="text-[10px] text-gray-500 uppercase border-b bg-gray-50">
                                <th class="py-2 px-3">Paciente</th>
                                <th class="py-2 px-3">Tipo</th>
                                <th class="py-2 px-3">Chegada</th>
                                <th class="py-2 px-3">Leito</th>
                                <th class="py-2 px-3 text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody>${observacao.map(p => renderNursingRow(p)).join('')}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    // Internment queue table
    if (internamento.length > 0) {
        html += `
            <div class="bg-white rounded-xl border shadow-sm overflow-hidden">
                <div class="bg-orange-50 border-b px-4 py-2">
                    <h3 class="text-sm font-bold text-orange-800 flex items-center gap-2">🛏️ Internamento (${internamento.length})</h3>
                </div>
                <div class="overflow-x-auto">
                    <table class="w-full text-left">
                        <thead>
                            <tr class="text-[10px] text-gray-500 uppercase border-b bg-gray-50">
                                <th class="py-2 px-3">Paciente</th>
                                <th class="py-2 px-3">Tipo</th>
                                <th class="py-2 px-3">Chegada</th>
                                <th class="py-2 px-3">Leito</th>
                                <th class="py-2 px-3 text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody>${internamento.map(p => renderNursingRow(p)).join('')}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    if (nursingPatients.length === 0) {
        html += `
            <div class="bg-white rounded-xl border-2 border-dashed border-gray-300 p-8 text-center text-gray-400">
                <div class="text-4xl mb-2 opacity-50">🏥</div>
                <p class="font-medium">Nenhum paciente na enfermaria.</p>
            </div>
        `;
    }

    html += `</div>`; // close left column

    // ─── RIGHT COLUMN: Attendance Panel ────────────────────────────────
    html += `<div class="${queueCollapsed ? 'lg:w-full' : 'lg:w-1/2'} transition-all duration-300">`;

    if (attendedPatient) {
        const patient = attendedPatient;
        const age = calculateAge(patient.birthdate);
        const ageStr = age ? `${age} anos` : '';
        const arrival = patient.doctorFinishTimestamp ? formatTime(patient.doctorFinishTimestamp) : '--:--';
        const typeLabel = patient.nursingType === 'internamento' ? '🛏️ INTERNAMENTO' : '💊 OBSERVAÇÃO';
        const typeColor = patient.nursingType === 'internamento' ? 'from-orange-500 to-amber-500' : 'from-emerald-500 to-teal-500';

        html += `
            <div class="bg-white rounded-xl shadow-lg border h-full flex flex-col overflow-hidden">
                <!-- Patient header -->
                <div class="bg-gradient-to-r ${typeColor} text-white p-4 rounded-t-xl">
                    <div class="flex justify-between items-start">
                        <div>
                            <h2 class="text-xl font-black">${patient.name}</h2>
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

                <!-- Content -->
                <div class="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
                    
                    <!-- Doctor notes summary -->
                    ${patient.doctorNotes ? `
                        <details class="bg-purple-50 border border-purple-200 rounded-lg overflow-hidden" open>
                            <summary class="px-3 py-2 text-xs font-bold text-purple-700 cursor-pointer select-none bg-purple-100">📋 Notas do Médico</summary>
                            <div class="p-3 text-xs space-y-1">
                                ${patient.doctorNotes.evolution ? `<div><span class="font-bold text-purple-600">Evolução:</span> ${patient.doctorNotes.evolution}</div>` : ''}
                                ${patient.doctorNotes.assessment ? `<div><span class="font-bold text-purple-600">Avaliação:</span> ${patient.doctorNotes.assessment}</div>` : ''}
                                ${patient.doctorNotes.cid ? `<div><span class="font-bold text-purple-600">CID:</span> ${patient.doctorNotes.cid}</div>` : ''}
                                ${patient.doctorNotes.diagnosis ? `<div><span class="font-bold text-purple-600">Diagnóstico:</span> ${patient.doctorNotes.diagnosis}</div>` : ''}
                            </div>
                        </details>
                    ` : ''}

                    <!-- Hospital Prescriptions (medication orders) -->
                    <details class="bg-emerald-50 border border-emerald-200 rounded-lg overflow-hidden" open>
                        <summary class="px-3 py-2 text-xs font-bold text-emerald-700 cursor-pointer select-none bg-emerald-100">💉 Prescrições Hospitalares (${(patient.hospitalPrescriptions || []).length})</summary>
                        <div class="p-3">
                            ${(patient.hospitalPrescriptions || []).length === 0
                ? '<p class="text-xs text-gray-400 italic">Nenhuma prescrição hospitalar.</p>'
                : (patient.hospitalPrescriptions || []).map((presc, pi) => {
                    const items = presc.items || [];
                    return `
                                        <div class="bg-white rounded-lg border p-3 mb-2 shadow-sm">
                                            <div class="flex justify-between items-center mb-2">
                                                <span class="text-[10px] bg-emerald-600 text-white px-2 py-0.5 rounded-full font-bold">Prescrição #${pi + 1}</span>
                                                <span class="text-[10px] text-gray-400">${items.length} itens</span>
                                            </div>
                                            ${presc.instructions ? `<div class="text-[10px] bg-yellow-50 border border-yellow-200 rounded px-2 py-1 mb-2 text-yellow-800">⚠️ ${presc.instructions}</div>` : ''}
                                            <div class="divide-y divide-gray-100">
                                                ${items.map((it, ii) => {
                        const viaBadge = { 'EV': 'bg-red-100 text-red-800', 'IM': 'bg-orange-100 text-orange-800', 'VO': 'bg-blue-100 text-blue-800', 'SC': 'bg-pink-100 text-pink-800' };
                        const vClass = viaBadge[it.via] || 'bg-gray-100 text-gray-800';
                        const adminClass = it.administered ? 'bg-green-50' : '';
                        return `
                                                        <div class="py-1.5 flex items-center justify-between gap-2 ${adminClass}">
                                                            <div class="flex items-center gap-2 flex-1 min-w-0">
                                                                <span class="w-4 text-[10px] text-gray-400 font-bold">${ii + 1}.</span>
                                                                <span class="text-xs font-medium text-gray-800 truncate">${it.name}</span>
                                                                <span class="text-[10px] font-bold text-emerald-700">${it.dose}</span>
                                                                <span class="text-[10px] font-black px-1 py-0.5 rounded ${vClass}">${it.via}</span>
                                                                <span class="text-[10px] text-gray-500">${it.frequency || ''}</span>
                                                            </div>
                                                            <div class="flex gap-1 shrink-0">
                                                                <button data-action="nursing-administer-med" data-patient-id="${patient.id}" data-presc-index="${pi}" data-med-index="${ii}"
                                                                    class="py-1 px-2 rounded text-[10px] font-bold transition ${it.administered ? 'bg-green-600 text-white' : 'bg-green-50 text-green-600 border border-green-200 hover:bg-green-100'}">
                                                                    ${it.administered ? '✓ Adm.' : 'Adm.'}
                                                                </button>
                                                            </div>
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

                    <!-- Imaging Requests (to see internal exams) -->
                    ${(patient.imagingRequests || []).filter(r => r.type === 'interno').length > 0 ? `
                        <details class="bg-purple-50 border border-purple-200 rounded-lg overflow-hidden">
                            <summary class="px-3 py-2 text-xs font-bold text-purple-700 cursor-pointer select-none bg-purple-100">🔬 Exames Internos Pendentes</summary>
                            <div class="p-3 space-y-2">
                                ${(patient.imagingRequests || []).filter(r => r.type === 'interno').map((req, ri) => {
                const exams = req.exams || [];
                return `
                                        <div class="bg-white rounded-lg border p-2">
                                            <div class="flex items-center gap-2 mb-1">
                                                <span class="text-[10px] bg-purple-600 text-white px-1.5 py-0.5 rounded-full font-bold">#${ri + 1}</span>
                                                ${req.cid ? `<span class="text-xs text-purple-700 font-bold">${req.cid}</span>` : ''}
                                            </div>
                                            ${exams.map(ex => {
                    const statusIcon = ex.status === 'realizado' ? '✅' : ex.status === 'nao-realizado' ? '❌' : '⏳';
                    return `<div class="text-xs text-gray-700 ml-4">${statusIcon} ${ex.modality} ${ex.bodyPart}${ex.side && ex.side !== 'N/A' ? ' (' + ex.side + ')' : ''}</div>`;
                }).join('')}
                                        </div>
                                    `;
            }).join('')}
                            </div>
                        </details>
                    ` : ''}

                    <!-- Nursing Notes -->
                    <div>
                        <label class="text-xs font-bold text-gray-600 block mb-1">📝 Anotações de Enfermagem</label>
                        <textarea id="nursing-notes" rows="3" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-300 outline-none resize-y" 
                            placeholder="Sinais vitais, intercorrências, administrações realizadas...">${patient.nursingNotes || ''}</textarea>
                    </div>

                    <!-- Vital Signs Quick Entry -->
                    <details class="bg-blue-50 border border-blue-200 rounded-lg overflow-hidden">
                        <summary class="px-3 py-2 text-xs font-bold text-blue-700 cursor-pointer select-none bg-blue-100">🩺 Sinais Vitais</summary>
                        <div class="p-3 grid grid-cols-3 gap-2">
                            <div>
                                <label class="text-[10px] text-gray-500 block">PA (mmHg)</label>
                                <input type="text" id="nurs-pa" class="w-full text-xs border rounded px-2 py-1" placeholder="120/80">
                            </div>
                            <div>
                                <label class="text-[10px] text-gray-500 block">FC (bpm)</label>
                                <input type="number" id="nurs-fc" class="w-full text-xs border rounded px-2 py-1" placeholder="80">
                            </div>
                            <div>
                                <label class="text-[10px] text-gray-500 block">FR (irpm)</label>
                                <input type="number" id="nurs-fr" class="w-full text-xs border rounded px-2 py-1" placeholder="18">
                            </div>
                            <div>
                                <label class="text-[10px] text-gray-500 block">Temp (°C)</label>
                                <input type="number" id="nurs-temp" class="w-full text-xs border rounded px-2 py-1" step="0.1" placeholder="36.5">
                            </div>
                            <div>
                                <label class="text-[10px] text-gray-500 block">SpO2 (%)</label>
                                <input type="number" id="nurs-spo2" class="w-full text-xs border rounded px-2 py-1" placeholder="98">
                            </div>
                            <div>
                                <label class="text-[10px] text-gray-500 block">Glicemia (mg/dl)</label>
                                <input type="number" id="nurs-glic" class="w-full text-xs border rounded px-2 py-1" placeholder="100">
                            </div>
                        </div>
                    </details>
                </div>

                <!-- Footer -->
                <div class="flex-none bg-gray-100 p-4 rounded-b-xl border-t flex justify-between items-center gap-3">
                    <button data-action="nursing-cancel" data-id="${patient.id}" class="px-4 py-2 border border-gray-300 text-gray-700 font-bold rounded-lg hover:bg-gray-100 text-sm transition">❌ Cancelar</button>
                    <div class="flex gap-2">
                        <button data-action="nursing-save-notes" data-id="${patient.id}" class="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 text-sm font-bold transition shadow-sm">💾 Salvar</button>
                        <button data-action="nursing-send-to-doctor" data-id="${patient.id}" class="px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 text-sm font-bold transition shadow-sm">🩺 Retornar Médico</button>
                        <button data-action="nursing-discharge" data-id="${patient.id}" class="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 text-sm font-bold transition shadow-sm">✅ Alta Enfermaria</button>
                    </div>
                </div>
            </div>
        `;
    } else {
        html += `
            <div class="bg-white rounded-lg shadow-md h-full flex flex-col items-center justify-center text-gray-400 border-2 border-dashed border-gray-300 p-8 text-center min-h-[500px]">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-24 w-24 mb-4 opacity-30 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
                <p class="text-xl font-medium text-gray-500">Selecione um paciente para gerenciar</p>
                <p class="text-sm mt-2">Clique em "Atender" na fila à esquerda.</p>
            </div>
        `;
    }

    html += `</div>`; // close right column
    html += `</div>`; // close main flex

    return html;
};
