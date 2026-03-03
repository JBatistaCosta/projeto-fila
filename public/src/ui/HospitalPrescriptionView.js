// src/ui/HospitalPrescriptionView.js
// View module for hospital (nursing) prescriptions — modal HTML, list, print

export const HospitalPrescriptionView = {

    /**
     * Generates the full modal HTML for creating/editing a hospital prescription
     */
    getModalHTML(patient, ageDisplay) {
        const vias = ['EV', 'IM', 'VO', 'SC', 'SL', 'Inalatória', 'Tópica', 'Retal', 'Nasal', 'Ocular', 'Sonda'];
        const freqs = [
            { value: 'continua', label: 'Contínua (BIC/BI)' },
            { value: 'dose-unica', label: 'Dose Única' },
            { value: 'sos', label: 'SOS (Se necessário)' },
            { value: '4/4h', label: 'De 4 em 4 horas' },
            { value: '6/6h', label: 'De 6 em 6 horas' },
            { value: '8/8h', label: 'De 8 em 8 horas' },
            { value: '12/12h', label: 'De 12 em 12 horas' },
            { value: '24/24h', label: 'De 24 em 24 horas' },
            { value: 'custom', label: 'Outro (especificar)' }
        ];

        return `
            <div id="hosp-presc-modal-overlay" class="fixed inset-0 bg-black/60 flex justify-center items-center z-50 backdrop-blur-sm">
                <div class="bg-white w-11/12 max-w-4xl h-[90vh] rounded-xl shadow-2xl flex flex-col animate-fade-in-up border border-emerald-200">
                  
                  <!-- HEADER -->
                  <div class="flex-none flex justify-between items-center border-b p-4 bg-gradient-to-r from-emerald-50 to-teal-50 rounded-t-xl">
                    <h2 class="text-xl font-bold text-gray-800 flex items-center gap-2">
                        <span class="w-8 h-8 bg-emerald-600 text-white rounded-lg flex items-center justify-center text-sm">💉</span>
                        Prescrição Hospitalar
                    </h2>
                    <button id="btn-close-hosp-presc" class="text-gray-400 hover:text-red-500 transition text-2xl font-bold p-1 rounded-full hover:bg-red-50">&times;</button>
                  </div>

                  <!-- BODY -->
                  <div class="flex-grow overflow-y-auto p-6 space-y-5 custom-scrollbar">
                    
                    <!-- Patient ID (read-only) -->
                    <fieldset class="grid grid-cols-12 gap-3 border p-3 rounded-lg bg-white shadow-sm">
                        <legend class="text-xs font-bold text-emerald-600 px-2 uppercase tracking-wide">Paciente</legend>
                        <div class="col-span-5">
                            <label class="text-xs text-gray-500">Nome</label>
                            <div class="font-medium text-gray-800 py-1">${patient.name || ''}</div>
                        </div>
                        <div class="col-span-2">
                            <label class="text-xs text-gray-500">Idade</label>
                            <div class="font-semibold text-gray-700 py-1">${ageDisplay || '-'}</div>
                        </div>
                        <div class="col-span-2">
                            <label class="text-xs text-gray-500">Peso</label>
                            <input type="number" id="hosp-presc-weight" class="w-full border-b border-gray-300 focus:border-emerald-500 outline-none py-1 text-sm font-bold text-emerald-700" value="${patient.weight || ''}" step="0.1" placeholder="kg">
                        </div>
                        <div class="col-span-3">
                            <label class="text-xs text-gray-500">Leito / Setor</label>
                            <input type="text" id="hosp-presc-bed" class="w-full border-b border-gray-300 focus:border-emerald-500 outline-none py-1 text-sm" value="${patient.bed || ''}" placeholder="Ex: Leito 03">
                        </div>
                    </fieldset>

                    <!-- Medication adder -->
                    <div class="bg-emerald-50/50 border-2 border-emerald-200 rounded-xl p-4">
                        <div class="flex items-center gap-2 mb-3">
                            <span class="w-6 h-6 bg-emerald-600 text-white rounded-full text-xs font-black flex items-center justify-center">💊</span>
                            <span class="text-sm font-bold text-emerald-800 uppercase">Adicionar Medicação</span>
                        </div>

                        <div class="bg-white rounded-lg p-3 border border-gray-200 shadow-sm space-y-3">
                            <!-- Row 1: Name + Dose -->
                            <div class="grid grid-cols-12 gap-2">
                                <div class="col-span-6">
                                    <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Medicamento *</label>
                                    <input type="text" id="hosp-med-name" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-300 outline-none" placeholder="Dipirona 500mg/ml...">
                                </div>
                                <div class="col-span-3">
                                    <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Dose *</label>
                                    <input type="text" id="hosp-med-dose" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-300 outline-none" placeholder="1g, 40mg, 2ml...">
                                </div>
                                <div class="col-span-3">
                                    <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Via *</label>
                                    <select id="hosp-med-via" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-300 outline-none">
                                        ${vias.map(v => `<option value="${v}">${v}</option>`).join('')}
                                    </select>
                                </div>
                            </div>

                            <!-- Row 2: Frequency + Diluent -->
                            <div class="grid grid-cols-12 gap-2">
                                <div class="col-span-4">
                                    <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Frequência *</label>
                                    <select id="hosp-med-freq" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-300 outline-none">
                                        ${freqs.map(f => `<option value="${f.value}">${f.label}</option>`).join('')}
                                    </select>
                                </div>
                                <div class="col-span-4">
                                    <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Diluente / Soro</label>
                                    <input type="text" id="hosp-med-diluent" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-300 outline-none" placeholder="SF 0,9% 100ml...">
                                </div>
                                <div class="col-span-4">
                                    <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Velocidade / Tempo</label>
                                    <input type="text" id="hosp-med-speed" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-300 outline-none" placeholder="20 gotas/min, 30min...">
                                </div>
                            </div>

                            <!-- Row 3: Observation -->
                            <div>
                                <label class="text-[10px] font-bold text-gray-500 block mb-0.5">Observação / Instrução especial</label>
                                <input type="text" id="hosp-med-obs" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-300 outline-none" placeholder="Administrar lentamente, monitorar PA...">
                            </div>

                            <button type="button" id="btn-add-hosp-med"
                                class="w-full py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 text-sm font-bold transition shadow-sm flex items-center justify-center gap-2">
                                <span class="text-base">+</span> Adicionar Medicação
                            </button>
                        </div>
                    </div>

                    <!-- Items list -->
                    <div>
                        <div class="flex items-center justify-between mb-2">
                            <h3 class="font-bold text-gray-700 text-sm">Itens da Prescrição</h3>
                            <span id="hosp-presc-item-count" class="text-[10px] bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-bold">0 itens</span>
                        </div>
                        <div id="hosp-presc-items-list" class="space-y-2 min-h-[60px]">
                            <div class="p-4 text-center border-2 border-dashed border-gray-200 rounded-lg text-gray-400 text-sm" id="hosp-presc-empty">
                                Nenhuma medicação adicionada.
                            </div>
                        </div>
                    </div>

                    <!-- General instructions -->
                    <div>
                        <label class="text-xs font-bold text-gray-600 block mb-1">Instruções Gerais ao Enfermeiro</label>
                        <textarea id="hosp-presc-instructions" rows="2" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-300 outline-none resize-y" placeholder="Monitorar sinais vitais, avisar se PA > 160, manter jejum..."></textarea>
                    </div>
                  </div>

                  <!-- FOOTER -->
                  <div class="flex-none bg-gray-100 p-4 rounded-b-xl border-t flex justify-between items-center gap-4">
                     <button id="btn-cancel-hosp-presc" class="px-4 py-2 text-gray-600 hover:bg-gray-200 rounded-lg font-medium transition">Cancelar</button>
                     <div class="flex gap-3">
                        <button id="btn-save-hosp-presc" class="px-5 py-2.5 bg-emerald-600 text-white font-bold rounded-lg shadow hover:bg-emerald-700 flex items-center gap-2 transition hover:-translate-y-0.5">
                            <span>💾</span> SALVAR
                        </button>
                        <button id="btn-save-print-hosp-presc" class="px-5 py-2.5 bg-blue-700 text-white font-bold rounded-lg shadow hover:bg-blue-800 flex items-center gap-2 transition hover:-translate-y-0.5">
                            <span>🖨️</span> SALVAR & IMPRIMIR
                        </button>
                     </div>
                  </div>
                </div>
            </div>
        `;
    },

    /**
     * Compact list for the doctor tab
     */
    getListHTML(prescriptions) {
        if (!prescriptions || prescriptions.length === 0) {
            return `<div class="p-6 text-center border-2 border-dashed border-gray-300 rounded-lg text-gray-400 bg-gray-50">
                <div class="text-3xl mb-2 opacity-50">💉</div>
                <p class="text-sm">Nenhuma prescrição hospitalar.</p>
            </div>`;
        }

        return prescriptions.map((presc, pi) => {
            const items = presc.items || [];
            const summary = items.slice(0, 3).map(it => `${it.name} ${it.dose} ${it.via}`).join(', ');
            const extra = items.length > 3 ? ` +${items.length - 3}` : '';
            const date = presc.createdAt ? new Date(presc.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';

            return `
                <div class="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden mb-2 group hover:shadow-md transition">
                    <div class="p-3 flex items-start justify-between gap-3">
                        <div class="flex-1 min-w-0">
                            <div class="flex items-center gap-2 flex-wrap mb-1">
                                <span class="text-[10px] bg-emerald-600 text-white px-2 py-0.5 rounded-full font-bold">#${pi + 1}</span>
                                <span class="text-[10px] text-gray-400">${items.length} medicação${items.length !== 1 ? 'ões' : ''}</span>
                                ${date ? `<span class="text-[10px] text-gray-300">${date}</span>` : ''}
                            </div>
                            <div class="text-xs text-gray-600 truncate">💊 ${summary}${extra}</div>
                            ${presc.instructions ? `<div class="text-[10px] text-gray-400 mt-0.5 truncate">📋 ${presc.instructions}</div>` : ''}
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            <button data-action="print-hosp-presc" data-presc-index="${pi}" title="Imprimir" class="py-1.5 px-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 text-xs font-bold transition border border-blue-200">🖨️</button>
                            <button data-action="edit-hosp-presc" data-presc-index="${pi}" title="Editar" class="py-1.5 px-2 bg-yellow-50 text-yellow-700 rounded-lg hover:bg-yellow-100 text-xs font-bold transition border border-yellow-200">✏️</button>
                            <button data-action="delete-hosp-presc" data-presc-index="${pi}" title="Excluir" class="py-1.5 px-2 bg-red-50 text-red-500 rounded-lg hover:bg-red-100 text-xs font-bold transition border border-red-200">🗑️</button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    },

    /**
     * Print HTML for hospital prescription (A4 portrait)
     */
    getPrintHTML(prescription, config, authUser) {
        const now = new Date();
        const dateString = now.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
        const timeString = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

        const localSettings = JSON.parse(localStorage.getItem('doctorSettings') || '{}');
        const doctorName = localSettings.name || window.state?.userDisplayName || authUser?.displayName || 'Médico Responsável';
        const doctorCRM = localSettings.crm || authUser?.crm || '___';
        const doctorUF = localSettings.uf || authUser?.uf || 'UF';

        const inst = {
            logoLeft: config?.logo2_url || '',
            logoRight: config?.logo1_url || '',
            mantenedora: config?.nomeMantenedora || 'PREFEITURA MUNICIPAL',
            secundaria: config?.nomeSecundaria || 'SECRETARIA DE SAÚDE',
            nome: config?.nomeInstituicao || 'UNIDADE DE SAÚDE',
            cnes: config?.cnes || '',
            endereco: `${config?.endereco || ''} ${config?.cidade ? '- ' + config.cidade : ''} ${config?.uf ? '- ' + config.uf : ''}`,
            contato: config?.contato1 || config?.contato2 || '',
            cidade: config?.cidade || '',
            uf: config?.uf || ''
        };

        const patient = prescription.patient || {};
        const items = prescription.items || [];

        const itemsHtml = items.map((it, i) => `
            <tr class="${i % 2 === 0 ? '' : 'stripe'}">
                <td class="td-num">${i + 1}</td>
                <td class="td-med"><strong>${it.name}</strong></td>
                <td class="td-dose">${it.dose || ''}</td>
                <td class="td-via"><span class="via-badge">${it.via || ''}</span></td>
                <td class="td-freq">${it.frequency || ''}</td>
                <td class="td-dil">${it.diluent || ''}</td>
                <td class="td-obs">${it.observation || ''}</td>
            </tr>
        `).join('');

        return `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
                <meta charset="UTF-8">
                <title>Prescrição Hospitalar - ${patient.name || ''}</title>
                <style>
                    @page { size: A4 portrait; margin: 10mm; }
                    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                    body { margin: 0; padding: 20px; background: #eee; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; font-size: 9pt; color: #000; }
                    .page { background: white; width: 210mm; min-height: 280mm; padding: 10mm 12mm; margin: 0 auto; box-shadow: 0 0 10px rgba(0,0,0,0.1); display: flex; flex-direction: column; }
                    @media print { body { background: none; padding: 0; } .page { margin: 0; box-shadow: none; } }
                    
                    .header-container { display: flex; flex-direction: column; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 8px; }
                    .header-top { display: flex; justify-content: space-between; align-items: center; }
                    .header-logo { height: 40px; max-width: 100px; object-fit: contain; }
                    .header-text { text-align: center; flex: 1; padding: 0 5px; line-height: 1.1; }
                    .header-mantenedora { font-size: 8pt; text-transform: uppercase; color: #444; }
                    .header-hospital { font-size: 11pt; font-weight: 900; text-transform: uppercase; text-align: center; margin-top: 4px; }
                    
                    .doc-title { font-size: 12pt; font-weight: bold; text-transform: uppercase; border-left: 4px solid #059669; padding-left: 8px; margin-bottom: 8px; color: #059669; }
                    
                    .info-row { display: flex; gap: 10px; margin-bottom: 6px; font-size: 9pt; }
                    .info-row .label { font-weight: bold; color: #333; }
                    .info-box { border: 1px solid #000; border-radius: 4px; padding: 6px 8px; margin-bottom: 8px; font-size: 9pt; }
                    
                    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 8.5pt; }
                    th { background: #059669; color: #fff; padding: 5px 4px; text-align: left; font-size: 7.5pt; text-transform: uppercase; letter-spacing: 0.5px; }
                    td { padding: 5px 4px; border-bottom: 1px solid #ddd; vertical-align: top; }
                    .stripe { background: #f0fdf4; }
                    .td-num { width: 20px; text-align: center; font-weight: bold; color: #666; }
                    .td-med { width: 25%; }
                    .td-dose { width: 12%; }
                    .td-via { width: 8%; text-align: center; }
                    .td-freq { width: 15%; }
                    .td-dil { width: 15%; font-size: 8pt; color: #555; }
                    .td-obs { font-size: 8pt; color: #555; font-style: italic; }
                    .via-badge { background: #d1fae5; color: #065f46; padding: 1px 4px; border-radius: 3px; font-weight: bold; font-size: 7.5pt; }
                    
                    .instructions-box { background: #fef9c3; border: 1px solid #facc15; border-radius: 4px; padding: 8px; margin-bottom: 10px; font-size: 9pt; }
                    .instructions-label { font-weight: bold; color: #854d0e; font-size: 8pt; text-transform: uppercase; margin-bottom: 3px; }
                    
                    .signature-area { margin-top: auto; padding-top: 15px; text-align: center; }
                    .signature-line { border-top: 1px solid #000; width: 50%; margin: 0 auto 4px; }
                    .system-footer { margin-top: 5px; padding-top: 3px; border-top: 1px dashed #999; font-size: 7pt; color: #555; display: flex; justify-content: space-between; }
                </style>
            </head>
            <body>
                <div class="page">
                    <div class="header-container">
                        <div class="header-top">
                            ${inst.logoLeft ? `<img src="${inst.logoLeft}" class="header-logo">` : '<div style="width:35px"></div>'}
                            <div class="header-text">
                                <div class="header-mantenedora">${inst.mantenedora}<br>${inst.secundaria}</div>
                            </div>
                            ${inst.logoRight ? `<img src="${inst.logoRight}" class="header-logo">` : '<div style="width:35px"></div>'}
                        </div>
                        <div class="header-hospital">${inst.nome}</div>
                    </div>

                    <div class="doc-title">PRESCRIÇÃO HOSPITALAR</div>

                    <div class="info-box">
                        <div style="margin-bottom:3px"><span class="label">Paciente:</span> ${patient.name || '___'} &nbsp;|&nbsp; <span class="label">Idade:</span> ${patient.age || '-'} &nbsp;|&nbsp; <span class="label">Sexo:</span> ${patient.gender || '-'}</div>
                        <div><span class="label">Peso:</span> ${prescription.weight || '-'} kg &nbsp;|&nbsp; <span class="label">Leito:</span> ${prescription.bed || '-'} &nbsp;|&nbsp; <span class="label">Data:</span> ${dateString}</div>
                    </div>

                    <table>
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>Medicamento</th>
                                <th>Dose</th>
                                <th>Via</th>
                                <th>Frequência</th>
                                <th>Diluente</th>
                                <th>Obs</th>
                            </tr>
                        </thead>
                        <tbody>${itemsHtml}</tbody>
                    </table>

                    ${prescription.instructions ? `
                        <div class="instructions-box">
                            <div class="instructions-label">⚠️ Instruções ao Enfermeiro</div>
                            <div>${prescription.instructions}</div>
                        </div>
                    ` : ''}

                    <div class="signature-area">
                        <div style="height: 20px;"></div>
                        <div class="signature-line"></div>
                        <div style="font-size: 8pt; color: #555;">Dr(a). ${doctorName} — CRM-${doctorUF} ${doctorCRM}</div>
                        <div style="font-size: 8pt; margin-top: 4px;">${inst.cidade || 'Local'} ${inst.uf ? '- ' + inst.uf : ''}, ${dateString}</div>
                    </div>

                    <div class="system-footer">
                        <div>Impresso em ${dateString} às ${timeString}</div>
                        <div>CNES: ${inst.cnes || '---'}</div>
                    </div>
                </div>
            </body>
            </html>
        `;
    }
};
