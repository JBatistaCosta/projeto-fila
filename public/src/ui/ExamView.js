// src/ui/ExamView.js
// View module for imaging exam requests — Modal HTML, List HTML, Print HTML
// Follows the PrescriptionView pattern

import { nomeCompletoExame, textoContraste } from '../utils/nomeExame.js';
import { cpfParaExibir, cnsParaExibir } from '../utils/pacientesMedico.js';
import { BODY_PARTS, SIDES, RX_INCIDENCES, CONTRAST_TYPES } from './ExamRequestForm.js';
import { PrintUtils } from './PrintUtils.js';


export const ExamView = {

    /**
     * Generates the Modal HTML for creating/editing an exam request
     */
    getModalHTML(patient, ageDisplay) {
        return `
            <div id="exam-modal-overlay" class="fixed inset-0 bg-black/60 flex justify-center items-center z-50 backdrop-blur-sm">
                <div class="bg-white w-11/12 max-w-4xl h-[90vh] rounded-xl shadow-2xl flex flex-col animate-fade-in-up border border-purple-200">
                  
                  <!-- HEADER -->
                  <div id="exam-modal-header" class="flex-none flex justify-between items-center border-b p-4 bg-gradient-to-r from-purple-50 to-blue-50 rounded-t-xl">
                    <h2 class="text-xl font-bold text-gray-800 flex items-center gap-2">
                        <span class="w-8 h-8 bg-purple-600 text-white rounded-lg flex items-center justify-center text-sm">🔬</span>
                        Solicitação de Exames <span class="text-xs font-semibold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">Imagem e métodos diagnósticos</span>
                    </h2>
                    <button id="btn-close-exam-modal" class="text-gray-400 hover:text-red-500 transition text-2xl font-bold p-1 rounded-full hover:bg-red-50">&times;</button>
                  </div>

                  <!-- BODY -->
                  <div class="flex-grow overflow-y-auto p-6 space-y-5 custom-scrollbar">
                    
                    <!-- Patient ID -->
                    <fieldset class="grid grid-cols-1 md:grid-cols-12 gap-3 border p-3 rounded-lg bg-white shadow-sm">
                        <legend class="text-xs font-bold text-purple-600 px-2 uppercase tracking-wide">Identificação do Paciente</legend>
                        <div class="md:col-span-5">
                            <label class="text-xs text-gray-500">Nome</label>
                            <div class="font-medium text-gray-800 py-1">${patient.name || ''}</div>
                        </div>
                        <div class="md:col-span-2">
                            <label class="text-xs text-gray-500">Idade</label>
                            <div class="font-semibold text-gray-700 py-1">${ageDisplay || '-'}</div>
                        </div>
                        <div class="md:col-span-2">
                            <label class="text-xs text-gray-500">Sexo</label>
                            <div class="text-gray-700 py-1">${patient.gender || '-'}</div>
                        </div>
                        <div class="md:col-span-3">
                            <label class="text-xs text-gray-500">CNS / CPF</label>
                            <div class="text-gray-700 py-1 text-sm">${patient.cns ? cnsParaExibir(patient.cns) : (patient.cpf ? cpfParaExibir(patient.cpf) : '-')}</div>
                        </div>
                    </fieldset>

                    <!-- STEP 1: Exams list (primeiro) -->
                    <div class="bg-blue-50/50 border-2 border-blue-200 rounded-xl p-4">
                        <div class="flex items-center justify-between mb-3">
                            <div class="flex items-center gap-2">
                                <span class="w-6 h-6 bg-blue-600 text-white rounded-full text-xs font-black flex items-center justify-center">1</span>
                                <span class="text-sm font-bold text-blue-800 uppercase">Exames desta Solicitação</span>
                            </div>
                            <span id="exam-modal-pending-count" class="text-[10px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-bold">0 exame(s)</span>
                        </div>

                        <!-- Pending exams list -->
                        <div id="exam-modal-pending-exams" class="space-y-1 mb-3 min-h-[30px]">
                            <p class="text-xs text-gray-400 italic" id="exam-modal-pending-empty">Adicione exames abaixo.</p>
                        </div>

                        <!-- Busca no catálogo TUSS / SUS -->
                        <div class="bg-white rounded-lg p-3 border border-gray-200 shadow-sm">
                            <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Buscar no catálogo TUSS / SUS (imagem e métodos diagnósticos)</label>
                            <input type="text" id="modal-tuss-search" autocomplete="off" placeholder="Ex: tórax, tomografia crânio, 40805026, 0204030153..." class="w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-purple-300 outline-none">
                            <div id="modal-tuss-results" class="hidden mt-1 max-h-52 overflow-y-auto border border-gray-200 rounded-lg bg-white"></div>
                            <p class="text-[10px] text-gray-400 mt-1">Cada exame sai com o código TUSS (ANS) e, quando há correspondência segura, o código SUS (SIGTAP).</p>
                        </div>

                        <!-- Exam adder -->
                        <div id="exam-modal-manual" class="bg-white rounded-lg p-3 border border-gray-200 shadow-sm">
                            <!-- Modality tabs -->
                            <div class="flex gap-1.5 mb-3 flex-wrap">
                                ${['RX', 'TC', 'RNM', 'USG', 'ECG'].map(m => {
            const icons = { RX: '🦴', TC: '🧠', RNM: '🧲', USG: '📡', ECG: '💓' };
            const isDefault = m === 'RX';
            return `<button type="button" onclick="window.setExamModality('modal', '${m}')" id="modal-mod-${m.toLowerCase()}"
                                        class="exam-mod-btn py-2 px-3 text-sm font-bold rounded-lg border-2 transition-all hover:shadow ${isDefault ? 'border-purple-400 bg-purple-100 text-purple-800 shadow-sm' : 'border-gray-200 bg-white text-gray-600'}">
                                        ${icons[m]} ${m}
                                    </button>`;
        }).join('')}
                            </div>

                            <!-- Body part + Side + Incidences -->
                            <div class="grid grid-cols-3 gap-2 mb-2">
                                <div>
                                    <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Parte do Corpo *</label>
                                    <input type="text" list="modal-bp-list" id="modal-exam-body" class="w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-purple-300 outline-none" placeholder="Tórax...">
                                    <datalist id="modal-bp-list">${BODY_PARTS.map(bp => `<option value="${bp}">`).join('')}</datalist>
                                </div>
                                <div>
                                    <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Lateralidade</label>
                                    <select id="modal-exam-side" class="w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-purple-300 outline-none">
                                        ${SIDES.map(s => `<option value="${s}">${s}</option>`).join('')}
                                    </select>
                                </div>
                                <div id="modal-incidences-field">
                                    <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Incidência(s)</label>
                                    <div class="flex flex-wrap gap-1 min-h-[20px]" id="modal-incidence-chips"></div>
                                    <input type="text" list="modal-inc-list" id="modal-exam-incidence-input" class="w-full text-xs border border-gray-300 rounded-lg px-2 py-1 mt-0.5 focus:ring-2 focus:ring-purple-300 outline-none" placeholder="PA, Perfil...">
                                    <datalist id="modal-inc-list">${RX_INCIDENCES.map(i => `<option value="${i}">`).join('')}</datalist>
                                </div>
                            </div>

                            <!-- Contrast fields (TC/RNM only) -->
                            <div id="modal-contrast-fields" class="hidden grid grid-cols-2 gap-2 mb-2">
                                <div>
                                    <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Contraste</label>
                                    <select id="modal-exam-contrast" class="w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5">
                                        <option value="sem">Sem Contraste</option>
                                        <option value="com">Com Contraste</option>
                                        <option value="com-sem">Com e Sem Contraste</option>
                                    </select>
                                </div>
                                <div>
                                    <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Tipo de Contraste</label>
                                    <select id="modal-exam-contrast-type" class="w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5">
                                        <option value="">N/A</option>
                                        ${CONTRAST_TYPES.map(c => `<option value="${c}">${c}</option>`).join('')}
                                    </select>
                                </div>
                            </div>

                            <!-- Observation for TC/RNM -->
                            <div id="modal-obs-field" class="hidden mb-2">
                                <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Observação</label>
                                <input type="text" id="modal-exam-obs" class="w-full text-xs border border-gray-300 rounded-lg px-2 py-1.5" placeholder="Protocolo especial, jejum...">
                            </div>

                            <!-- Add button -->
                            <button type="button" id="btn-add-exam-to-pending"
                                class="w-full py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 text-sm font-bold transition shadow-sm flex items-center justify-center gap-2">
                                <span class="text-base">+</span> Adicionar Exame à Lista
                            </button>
                        </div>
                    </div>

                    <!-- STEP 2: Clinical Indication (depois dos exames) -->
                    <div class="bg-purple-50/50 border-2 border-purple-200 rounded-xl p-4">
                        <div class="flex items-center gap-2 mb-3">
                            <span class="w-6 h-6 bg-purple-600 text-white rounded-full text-xs font-black flex items-center justify-center">2</span>
                            <span class="text-sm font-bold text-purple-800 uppercase">Indicação Clínica</span>
                        </div>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div class="order-1">
                                <label class="text-[10px] font-bold text-gray-500 uppercase block mb-1">HD / CID-10</label>
                                <input type="text" id="exam-modal-cid" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-300 outline-none" placeholder="Ex: J18.9 - Pneumonia">
                            </div>
                            <div class="md:col-span-2 order-3">
                                <label class="text-[10px] font-bold text-gray-500 uppercase block mb-1">Justificativa <span class="text-red-500">* obrigatório</span></label>
                                <textarea id="exam-modal-justification" rows="4" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-red-200 outline-none border-red-200 resize-y" placeholder="Investigação diagnóstica..."></textarea>
                            </div>
                        </div>
                    </div>

                    <!-- STEP 3: Type -->
                    <div id="exam-modal-destino" class="bg-teal-50/50 border-2 border-teal-200 rounded-xl p-4">
                        <div class="flex items-center gap-2 mb-3">
                            <span class="w-6 h-6 bg-teal-600 text-white rounded-full text-xs font-black flex items-center justify-center">3</span>
                            <span class="text-sm font-bold text-teal-800 uppercase">Destino da Solicitação</span>
                        </div>
                        <div class="flex gap-3">
                            <label class="flex-1 relative cursor-pointer group">
                                <input type="radio" name="exam-type" value="externo" class="peer sr-only" checked>
                                <div class="border-2 border-gray-200 rounded-xl p-4 text-center transition-all peer-checked:border-blue-500 peer-checked:bg-blue-50 peer-checked:shadow-md group-hover:border-blue-300">
                                    <div class="text-2xl mb-1">🏥</div>
                                    <div class="font-bold text-gray-700 peer-checked:text-blue-700">Externo</div>
                                    <div class="text-[10px] text-gray-500 mt-1">Paciente realiza fora da unidade</div>
                                </div>
                            </label>
                            <label class="flex-1 relative cursor-pointer group">
                                <input type="radio" name="exam-type" value="interno" class="peer sr-only">
                                <div class="border-2 border-gray-200 rounded-xl p-4 text-center transition-all peer-checked:border-green-500 peer-checked:bg-green-50 peer-checked:shadow-md group-hover:border-green-300">
                                    <div class="text-2xl mb-1">🏠</div>
                                    <div class="font-bold text-gray-700 peer-checked:text-green-700">Interno</div>
                                    <div class="text-[10px] text-gray-500 mt-1">Encaminha para Radiologia local</div>
                                </div>
                            </label>
                        </div>
                    </div>

                  </div>

                  <!-- FOOTER -->
                  <div id="exam-modal-footer" class="flex-none bg-gray-100 p-4 rounded-b-xl border-t flex justify-between items-center gap-4">
                     <button id="btn-cancel-exam" class="px-4 py-2 text-gray-600 hover:bg-gray-200 rounded-lg font-medium transition">Cancelar</button>
                     <div class="flex gap-3">
                        <button id="btn-apac-exam" type="button" class="hidden px-4 py-2.5 bg-emerald-700 text-white font-bold rounded-lg shadow hover:bg-emerald-800 items-center gap-2 transition" title="Laudo para solicitação/autorização de procedimento ambulatorial (APAC)"><span>📄</span> APAC</button>
                        <button id="btn-save-exam-request" class="px-5 py-2.5 bg-purple-600 text-white font-bold rounded-lg shadow hover:bg-purple-700 flex items-center gap-2 transition hover:-translate-y-0.5">
                            <span>💾</span> SALVAR
                        </button>
                        <button id="btn-save-print-exam" class="px-5 py-2.5 bg-blue-700 text-white font-bold rounded-lg shadow hover:bg-blue-800 flex items-center gap-2 transition hover:-translate-y-0.5">
                            <span>🖨️</span> SALVAR & IMPRIMIR
                        </button>
                     </div>
                  </div>
                </div>
            </div>
        `;
    },

    /**
     * Generates the compact list view for the Exams tab in doctor.js
     */
    getListHTML(requests) {
        if (!requests || requests.length === 0) {
            return `<div class="p-6 text-center border-2 border-dashed border-gray-300 rounded-lg text-gray-400 bg-gray-50">
                <div class="text-3xl mb-2 opacity-50">🔬</div>
                <p class="text-sm">Nenhuma solicitação de exame de imagem.</p>
            </div>`;
        }

        return requests.map((req, ri) => {
            const exams = req.exams || [];
            const totalExams = exams.length;
            const typeBadge = req.type === 'interno'
                ? '<span class="text-[10px] bg-green-100 text-green-700 border border-green-200 px-2 py-0.5 rounded-full font-bold">🏠 Interno</span>'
                : '<span class="text-[10px] bg-blue-100 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full font-bold">🏥 Externo</span>';

            const examsList = exams.map(ex => {
                const side = ex.side && ex.side !== 'N/A' ? ` (${ex.side})` : '';
                const inc = (ex.incidences || []).join(' + ');
                const ctr = textoContraste(ex); const contrast = ctr ? ' · ' + ctr.toLowerCase() : '';
                const modColors = { RX: 'bg-purple-100 text-purple-800', TC: 'bg-blue-100 text-blue-800', RNM: 'bg-blue-100 text-blue-800', USG: 'bg-teal-100 text-teal-800', ECG: 'bg-green-100 text-green-800' };
                return `<span class="inline-flex items-center gap-1 text-xs">
                    <span class="text-[10px] font-black px-1 py-0.5 rounded ${modColors[ex.modality] || 'bg-gray-100'}">${ex.modality}</span>
                    ${nomeCompletoExame(ex)}${side}${inc ? ' [' + inc + ']' : ''}${contrast}
                </span>`;
            }).join(' <span class="text-gray-300">|</span> ');

            return `
                <div class="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden mb-2 group hover:shadow-md transition">
                    <div class="p-3 flex items-start justify-between gap-3">
                        <div class="flex-1 min-w-0">
                            <div class="flex items-center gap-2 flex-wrap mb-1">
                                <span class="text-[10px] bg-purple-600 text-white px-2 py-0.5 rounded-full font-bold">#${ri + 1}</span>
                                ${typeBadge}
                                ${req.cid ? `<span class="text-xs font-bold text-purple-800">🏷 ${req.cid}</span>` : ''}
                                <span class="text-[10px] text-gray-400">${totalExams} exame${totalExams !== 1 ? 's' : ''}</span>
                                ${req.createdAt ? `<span class="text-[10px] text-gray-300">${new Date(req.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>` : ''}
                            </div>
                            ${req.justification ? `<div class="text-xs text-gray-600 mb-1 truncate">📋 ${req.justification}</div>` : ''}
                            <div class="flex flex-wrap gap-1">${examsList}</div>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            <button data-action="print-exam-request" data-request-index="${ri}" title="Imprimir" class="py-1.5 px-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 text-xs font-bold transition border border-blue-200">🖨️</button>
                            <button data-action="edit-exam-request" data-request-index="${ri}" title="Editar" class="py-1.5 px-2 bg-yellow-50 text-yellow-700 rounded-lg hover:bg-yellow-100 text-xs font-bold transition border border-yellow-200">✏️</button>
                            <button data-action="delete-exam-request" data-request-index="${ri}" title="Excluir" class="py-1.5 px-2 bg-red-50 text-red-500 rounded-lg hover:bg-red-100 text-xs font-bold transition border border-red-200">🗑️</button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    },

    /**
     * Generates print HTML for an exam request (A4 portrait)
     */
    getPrintHTML(request, config, authUser) {
        const now = new Date();
        const TZ = 'America/Sao_Paulo';
        const dateString = now.toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: 'long', year: 'numeric' });
        const timeString = now.toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

        const { doctorName, localSettings } = PrintUtils.resolveDoctorInfo(authUser);
        const patient = request.patient || {};
        const exams = request.exams || [];
        const inst = config || {};

        const examsHtml = exams.map((ex, i) => {
            const side = ex.side && ex.side !== 'N/A' ? ` — ${ex.side}` : '';
            const inc = (ex.incidences || []).length > 0 ? `<br><span style="font-size:9pt;font-weight:normal;color:#333;margin-left:25px;">Incidências: ${ex.incidences.join(', ')}</span>` : '';
            const textoCtr = textoContraste(ex);
            const contrast = textoCtr ? `<br><span style="font-size:9pt;font-weight:normal;color:#333;margin-left:25px;">${textoCtr}${ex.contrast && ex.contrast !== 'sem' && ex.contrastType ? ' (' + ex.contrastType + ')' : ''}</span>` : '';
            const obs = ex.observation ? `<br><span style="font-size:9pt;font-weight:normal;color:#333;margin-left:25px;">Obs: ${String(ex.observation).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span>` : '';

            return `
                <div class="exam-item">
                    <div class="exam-line">
                        <span class="exam-num">${i + 1}.</span>
                        <span class="exam-modality">${ex.modality}</span>
                        <span class="exam-desc">${nomeCompletoExame(ex)}${side}</span>
                    </div>
                    ${ex.tuss ? `<div style="font-size:8pt;font-weight:normal;color:#555;margin-left:25px;font-family:monospace;">TUSS ${ex.tuss}${ex.sus ? ` &nbsp;|&nbsp; SUS ${ex.sus}` : ''}</div>` : ''}
                    ${inc}${contrast}${obs}
                </div>
            `;
        }).join('');

        return `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
                <meta charset="UTF-8">
                <title>Solicitação de Exames - ${patient.name || ''}</title>
                <style>
                    ${PrintUtils.getSharedPrintStyles()}
                    .doc-title { font-size: 12pt; font-weight: bold; text-transform: uppercase; border-left: 4px solid #6B21A8; padding-left: 8px; margin-bottom: 12px; color: #6B21A8; }
                    .exam-list-wrapper { flex: 1; }
                    .exam-border { border: 1px solid #000; border-radius: 4px; padding: 12px; }
                    .exam-item { margin-bottom: 12px; page-break-inside: avoid; }
                    .exam-line { display: flex; align-items: baseline; font-weight: bold; font-size: 10.5pt; }
                    .exam-num { margin-right: 6px; min-width: 20px; }
                    .exam-modality { background: #f3e8ff; color: #6B21A8; padding: 1px 6px; border-radius: 3px; font-size: 9pt; margin-right: 6px; font-weight: 900; }
                    .exam-desc { font-weight: bold; }
                    .clinical-box { background: #f8f5ff; border: 1px solid #ddd5f0; border-radius: 4px; padding: 8px; margin-bottom: 10px; font-size: 9pt; }
                    .clinical-label { font-weight: bold; color: #6B21A8; font-size: 8pt; text-transform: uppercase; }
                </style>
            </head>
            <body>
                <div class="sheet">
                    ${PrintUtils.getSharedHeader(inst)}

                    <div class="doc-title">SOLICITAÇÃO DE EXAMES${request.urgencia === 'urgente' ? ' — URGENTE' : ''}</div>

                    ${PrintUtils.getDoctorBlock(localSettings, inst, authUser)}

                    <!-- Patient -->
                    <div class="section-label">PACIENTE</div>
                    <div class="data-box">
                        <div style="margin-bottom: 3px;"><strong>Nome:</strong> ${patient.name || '___'}</div>
                        <div style="margin-bottom: 3px;">
                            <strong>Nascimento:</strong> ${PrintUtils.formatBirthdate(patient.birthdate)} ${patient.age ? `(${patient.age})` : ''}
                            ${patient.gender ? ` &nbsp;|&nbsp; <strong>Sexo:</strong> ${patient.gender}` : ''}
                            ${patient.cpf ? ` &nbsp;|&nbsp; <strong>CPF:</strong> ${cpfParaExibir(patient.cpf)}` : ''}
                            ${patient.cns ? ` &nbsp;|&nbsp; <strong>CNS:</strong> ${cnsParaExibir(patient.cns)}` : ''}
                        </div>
                        ${patient.address ? `<div><strong>Endereço:</strong> ${patient.address}</div>` : ''}
                    </div>

                    <!-- Exams -->
                    <div class="exam-list-wrapper">
                        <div class="section-label">EXAMES SOLICITADOS (${exams.length})</div>
                        <div class="exam-border">
                            ${examsHtml}
                            ${exams.length === 0 ? '<div style="text-align:center; padding:10px; color:#ccc;">--- Espaço Reservado ---</div>' : ''}
                        </div>
                    </div>

                    <!-- Clinical Indication -->
                    <div class="clinical-box">
                        <div class="clinical-label">Indicação Clínica / CID-10</div>
                        <div style="margin-top:3px;">${request.cid || '---'}</div>
                        <div class="clinical-label" style="margin-top:6px;">Justificativa</div>
                        <div style="margin-top:3px; white-space:pre-line;">${request.justification || '---'}</div>
                        ${request.observacaoGeral ? `<div class="clinical-label" style="margin-top:6px;">Observações</div><div style="margin-top:3px;">${request.observacaoGeral}</div>` : ''}
                    </div>

                    ${PrintUtils.getSignatureArea(doctorName, inst.cidade, inst.uf, dateString)}
                    ${PrintUtils.getSystemFooter(doctorName, dateString, timeString)}
                </div>
            </body>
            </html>
        `;
    },

    /**
     * Generates read-only list for radiology attendance panel
     */
    getRadiologyListHTML(requests) {
        if (!requests || requests.length === 0) {
            return '<p class="text-xs text-gray-400 italic py-2">Nenhuma solicitação de exame.</p>';
        }

        return requests.map((req, ri) => {
            const exams = req.exams || [];
            const totalExams = exams.length;
            const doneCount = exams.filter(e => e.status === 'realizado').length;
            const failCount = exams.filter(e => e.status === 'nao-realizado').length;
            const pendingCount = totalExams - doneCount - failCount;
            const pctDone = totalExams > 0 ? Math.round((doneCount / totalExams) * 100) : 0;
            const pctFail = totalExams > 0 ? Math.round((failCount / totalExams) * 100) : 0;

            let borderColor = 'border-yellow-200';
            if (doneCount === totalExams && totalExams > 0) borderColor = 'border-green-300';
            else if (failCount > 0) borderColor = 'border-red-200';

            return `
                <div class="bg-white ${borderColor} border-2 rounded-xl overflow-hidden shadow-sm mb-3">
                    <div class="bg-gradient-to-r from-purple-50 to-blue-50 px-3 py-2 border-b flex items-center justify-between">
                        <div class="flex-1 min-w-0">
                            <div class="flex items-center gap-2 flex-wrap">
                                <span class="text-[10px] bg-purple-600 text-white px-2 py-0.5 rounded-full font-bold">#${ri + 1}</span>
                                ${req.cid ? `<span class="text-xs font-bold text-purple-800">🏷 ${req.cid}</span>` : ''}
                                <span class="text-[10px] text-gray-400">${totalExams} exame${totalExams !== 1 ? 's' : ''}</span>
                            </div>
                            ${req.justification ? `<div class="text-[11px] text-gray-600 mt-0.5 truncate">📋 ${req.justification}</div>` : ''}
                        </div>
                        <div class="flex gap-1 text-[10px] font-bold shrink-0">
                            ${doneCount > 0 ? `<span class="bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full">✓${doneCount}</span>` : ''}
                            ${failCount > 0 ? `<span class="bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full">✕${failCount}</span>` : ''}
                            ${pendingCount > 0 ? `<span class="bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded-full">⏳${pendingCount}</span>` : ''}
                        </div>
                    </div>
                    ${totalExams > 0 ? `
                        <div class="h-1 bg-gray-100 flex">
                            <div class="bg-green-400 transition-all" style="width:${pctDone}%"></div>
                            <div class="bg-red-400 transition-all" style="width:${pctFail}%"></div>
                        </div>
                    ` : ''}
                    <div class="divide-y divide-gray-100">
                        ${exams.map((ex, ei) => {
                const modColors = { RX: 'bg-purple-200 text-purple-800', TC: 'bg-blue-200 text-blue-800', RNM: 'bg-blue-200 text-blue-800', USG: 'bg-teal-200 text-teal-800', ECG: 'bg-green-200 text-green-800' };
                const modClass = modColors[ex.modality] || 'bg-gray-200 text-gray-800';
                const side = ex.side && ex.side !== 'N/A' ? ` (${ex.side})` : '';
                const inc = (ex.incidences || []).join(' + ');

                let statusClass = '';
                if (ex.status === 'realizado') statusClass = 'bg-green-50';
                else if (ex.status === 'nao-realizado') statusClass = 'bg-red-50';

                return `
                                <div class="px-3 py-2 flex items-center justify-between gap-2 hover:bg-gray-50 transition ${statusClass}">
                                    <div class="flex items-center gap-2 flex-1 min-w-0">
                                        <span class="text-[10px] font-black px-1.5 py-0.5 rounded ${modClass}">${ex.modality}</span>
                                        <span class="text-sm font-medium text-gray-800 truncate">${ex.bodyPart}${side}</span>
                                        ${inc ? `<span class="text-[10px] text-purple-500">📐 ${inc}</span>` : ''}
                                    </div>
                                    <div class="flex items-center gap-1 shrink-0">
                                        <button data-action="set-exam-status" data-request-index="${ri}" data-exam-index="${ei}" data-status="realizado" title="Realizado"
                                            class="py-1 px-1.5 rounded-lg text-xs font-bold transition ${ex.status === 'realizado' ? 'bg-green-600 text-white shadow-sm' : 'bg-green-50 text-green-600 hover:bg-green-100 border border-green-200'}">✓</button>
                                        <button data-action="set-exam-status" data-request-index="${ri}" data-exam-index="${ei}" data-status="nao-realizado" title="Não Realizado"
                                            class="py-1 px-1.5 rounded-lg text-xs font-bold transition ${ex.status === 'nao-realizado' ? 'bg-red-600 text-white shadow-sm' : 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-200'}">✕</button>
                                    </div>
                                    ${ex.naoRealizadoMotivo ? `<div class="w-full text-[10px] text-red-500 italic ml-6">Motivo: ${ex.naoRealizadoMotivo}</div>` : ''}
                                </div>
                            `;
            }).join('')}
                    </div>
                </div>
            `;
        }).join('');
    }
};
