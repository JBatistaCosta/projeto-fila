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

        const now = new Date();
        const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
        const validityStr = tomorrow.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

        return `
            <div id="hosp-presc-modal-overlay" class="fixed inset-0 bg-slate-900/50 flex justify-center items-center z-50 backdrop-blur-sm p-4">
                <div class="bg-white w-full max-w-6xl h-[95vh] rounded-xl shadow-2xl flex flex-col animate-fade-in-up border border-slate-200 overflow-hidden font-sans text-slate-700">
                  
                  <!-- HEADER -->
                  <div class="flex-none flex justify-between items-center px-6 py-4 bg-white border-b border-slate-100">
                    <div class="flex items-center gap-4">
                         <div class="w-10 h-10 bg-slate-100 rounded-lg flex items-center justify-center text-xl">📋</div>
                         <div>
                            <h2 class="text-lg font-bold text-slate-800">Prescrição Hospitalar</h2>
                            <div class="text-[10px] uppercase font-bold tracking-widest text-slate-400">Prontuário Eletrônico (EHR)</div>
                         </div>
                    </div>

                    <div class="flex items-center gap-3">
                        <button id="btn-copy-prev-presc" class="bg-white hover:bg-slate-50 border border-slate-200 px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 text-slate-600 shadow-sm">
                             <span>📂</span> Copiar Anterior
                        </button>
                        <div class="h-6 w-px bg-slate-200 mx-1"></div>
                        <button id="btn-close-hosp-presc" class="text-slate-400 hover:text-slate-600 transition-all p-2 rounded-lg text-2xl leading-none">&times;</button>
                    </div>
                  </div>

                  <!-- INFO BAR -->
                  <div class="flex-none bg-slate-50 border-b border-slate-200/60 px-6 py-2 flex justify-between items-center sm:flex-row flex-col gap-2">
                     <div class="flex items-center gap-3 text-xs">
                        <span class="font-black text-slate-700 uppercase tracking-tight">${patient.name || ''}</span>
                        <span class="text-slate-400 font-medium">${ageDisplay || '-'}</span>
                        <span class="text-slate-300">|</span>
                        <span class="text-slate-500">Leito: <span class="font-bold text-slate-700">${patient.bed || '---'}</span></span>
                     </div>
                     <div class="flex items-center gap-2">
                        <span class="text-[10px] font-black text-slate-400 uppercase">Validade:</span>
                        <span class="text-[11px] font-bold text-slate-600 bg-white border border-slate-200 px-3 py-0.5 rounded-full shadow-sm">${validityStr}</span>
                     </div>
                  </div>

                  <!-- BODY: SPLIT VIEW -->
                  <div class="flex-grow overflow-hidden flex flex-col md:flex-row">
                    
                    <!-- LEFT SIDE: ADD FORM (FIXED) -->
                    <div class="w-full md:w-4/12 border-r border-slate-100 bg-slate-50/30 p-6 overflow-y-auto custom-scrollbar">
                        <h3 class="text-xs font-black text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2">
                            <span class="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                            Adicionar Item
                        </h3>

                        <div class="space-y-5">
                            <div>
                                <label class="text-[10px] font-black text-slate-500 block mb-1.5 uppercase">Classe / Categoria *</label>
                                <select id="hosp-item-category" class="w-full text-sm border border-slate-200 rounded-lg px-4 py-2.5 bg-white focus:ring-2 focus:ring-slate-100 outline-none transition-all">
                                    <option value="diet">🥗 Dieta</option>
                                    <option value="hydration">💧 Hidratação / Soros</option>
                                    <option value="fixed" selected>💊 Medicação Fixa</option>
                                    <option value="sos">⚡ Medicação ACM / SOS</option>
                                    <option value="nursing">🩺 Cuidados de Enfermagem</option>
                                </select>
                            </div>

                            <div>
                                <label class="text-[10px] font-black text-slate-500 block mb-1.5 uppercase">Descrição completa *</label>
                                <input type="text" id="hosp-item-name" class="w-full text-sm border border-slate-200 rounded-lg px-4 py-3 bg-white focus:ring-2 focus:ring-slate-100 outline-none transition-all placeholder:text-slate-300" placeholder="Ex: Dipirona 500mg, SF 0,9% 500ml...">
                            </div>

                            <div class="grid grid-cols-2 gap-4" id="med-specific-fields">
                                <div>
                                    <label class="text-[10px] font-black text-slate-500 block mb-1.5 uppercase">Dose / Volume</label>
                                    <input type="text" id="hosp-item-dose" class="w-full text-sm border border-slate-200 rounded-lg px-4 py-2.5 bg-white outline-none focus:ring-2 focus:ring-slate-100" placeholder="1g, 500ml...">
                                </div>
                                <div>
                                    <label class="text-[10px] font-black text-slate-500 block mb-1.5 uppercase">Via de Adm.</label>
                                    <select id="hosp-item-via" class="w-full text-sm border border-slate-200 rounded-lg px-4 py-2.5 bg-white outline-none focus:ring-2 focus:ring-slate-100">
                                        <option value="">N/A</option>
                                        ${vias.map(v => `<option value="${v}">${v}</option>`).join('')}
                                    </select>
                                </div>
                            </div>

                            <div id="freq-fields">
                                <label class="text-[10px] font-black text-slate-500 block mb-1.5 uppercase">Frequência / Horário</label>
                                <select id="hosp-item-freq" class="w-full text-sm border border-slate-200 rounded-lg px-4 py-2.5 bg-white outline-none focus:ring-2 focus:ring-slate-100">
                                    ${freqs.map(f => `<option value="${f.value}">${f.label}</option>`).join('')}
                                </select>
                            </div>

                            <div id="extra-fields" class="space-y-5 border-t border-slate-100 pt-5">
                                <div class="grid grid-cols-2 gap-4">
                                    <div>
                                        <label class="text-[10px] font-black text-slate-500 block mb-1.5 uppercase">Diluente</label>
                                        <input type="text" id="hosp-item-diluent" class="w-full text-sm border border-slate-200 rounded-lg px-4 py-2.5 bg-white outline-none focus:ring-2 focus:ring-slate-100" placeholder="Opcional...">
                                    </div>
                                    <div>
                                        <label class="text-[10px] font-black text-slate-500 block mb-1.5 uppercase">Velocidade</label>
                                        <input type="text" id="hosp-item-speed" class="w-full text-sm border border-slate-200 rounded-lg px-4 py-2.5 bg-white outline-none focus:ring-2 focus:ring-slate-100" placeholder="GTS/min...">
                                    </div>
                                </div>
                                <div>
                                    <label class="text-[10px] font-black text-slate-500 block mb-1.5 uppercase">Observação / Instrução</label>
                                    <textarea id="hosp-item-obs" rows="2" class="w-full text-sm border border-slate-200 rounded-lg px-4 py-2.5 bg-white outline-none focus:ring-2 focus:ring-slate-100 resize-none" placeholder="Ex: Em caso de febre..."></textarea>
                                </div>
                            </div>

                            <button type="button" id="btn-add-hosp-item"
                                class="w-full py-4 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 text-xs font-black tracking-widest uppercase transition-all shadow-md shadow-emerald-500/10 flex items-center justify-center gap-2 active:scale-[0.98]">
                                <span class="text-base">✚</span> Adicionar à Prescrição
                            </button>
                        </div>
                    </div>

                    <!-- RIGHT SIDE: PREVIEW ACCORDIONS -->
                    <div class="flex-grow flex flex-col bg-white overflow-hidden">
                        <div class="flex-none px-8 py-4 border-b border-slate-50 flex justify-between items-center bg-slate-50/10">
                            <h3 class="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                <span class="w-1 h-3 bg-slate-300 rounded-full"></span>
                                Plano Terapêutico
                            </h3>
                            <div id="hosp-presc-item-count" class="text-[10px] font-black text-slate-400 border border-slate-100 px-3 py-1 rounded-full uppercase">0 Itens</div>
                        </div>

                        <div id="hosp-presc-items-list" class="flex-grow overflow-y-auto p-6 space-y-4 custom-scrollbar">
                            
                            <!-- Dieta -->
                            <details id="details-diet" class="group border border-slate-100 rounded-xl bg-slate-50/20" open>
                                <summary class="list-none cursor-pointer p-4 flex justify-between items-center hover:bg-slate-50 transition-all rounded-xl">
                                    <div class="flex items-center gap-3">
                                        <span class="text-base group-open:rotate-12 transition-transform">🥗</span>
                                        <span class="text-xs font-bold text-slate-700 uppercase tracking-tight">Dieta</span>
                                        <span id="count-diet" class="text-[10px] font-black text-slate-400 ml-2">---</span>
                                    </div>
                                    <span class="text-slate-300 group-open:rotate-180 transition-transform">▼</span>
                                </summary>
                                <div class="p-4 pt-0 grid gap-2" id="list-diet">
                                    <p class="text-[10px] text-slate-300 italic py-2 pl-9">Nenhum item...</p>
                                </div>
                            </details>

                            <!-- Hidratação -->
                            <details id="details-hydration" class="group border border-slate-100 rounded-xl bg-slate-50/20" open>
                                <summary class="list-none cursor-pointer p-4 flex justify-between items-center hover:bg-slate-50 transition-all rounded-xl">
                                    <div class="flex items-center gap-3">
                                        <span class="text-base group-open:rotate-12 transition-transform">💧</span>
                                        <span class="text-xs font-bold text-slate-700 uppercase tracking-tight">Hidratação / Soros</span>
                                        <span id="count-hydration" class="text-[10px] font-black text-slate-400 ml-2">---</span>
                                    </div>
                                    <span class="text-slate-300 group-open:rotate-180 transition-transform">▼</span>
                                </summary>
                                <div class="p-4 pt-0 grid gap-2" id="list-hydration">
                                    <p class="text-[10px] text-slate-300 italic py-2 pl-9">Nenhum item...</p>
                                </div>
                            </details>

                            <!-- Med. Fixas -->
                            <details id="details-fixed" class="group border border-slate-100 rounded-xl bg-slate-50/20" open>
                                <summary class="list-none cursor-pointer p-4 flex justify-between items-center hover:bg-slate-50 transition-all rounded-xl">
                                    <div class="flex items-center gap-3">
                                        <span class="text-base group-open:rotate-12 transition-transform">💊</span>
                                        <span class="text-xs font-bold text-slate-700 uppercase tracking-tight">Medicações Fixas</span>
                                        <span id="count-fixed" class="text-[10px] font-black text-slate-400 ml-2">---</span>
                                    </div>
                                    <span class="text-slate-300 group-open:rotate-180 transition-transform">▼</span>
                                </summary>
                                <div class="p-4 pt-0 grid gap-2" id="list-fixed">
                                    <p class="text-[10px] text-slate-300 italic py-2 pl-9">Nenhum item...</p>
                                </div>
                            </details>

                            <!-- Med. SOS -->
                            <details id="details-sos" class="group border border-slate-100 rounded-xl bg-slate-50/20" open>
                                <summary class="list-none cursor-pointer p-4 flex justify-between items-center hover:bg-slate-50 transition-all rounded-xl">
                                    <div class="flex items-center gap-3">
                                        <span class="text-base group-open:rotate-12 transition-transform">⚡</span>
                                        <span class="text-xs font-bold text-slate-700 uppercase tracking-tight">Medicações ACM / SOS</span>
                                        <span id="count-sos" class="text-[10px] font-black text-slate-400 ml-2">---</span>
                                    </div>
                                    <span class="text-slate-300 group-open:rotate-180 transition-transform">▼</span>
                                </summary>
                                <div class="p-4 pt-0 grid gap-2" id="list-sos">
                                    <p class="text-[10px] text-slate-300 italic py-2 pl-9">Nenhum item...</p>
                                </div>
                            </details>

                            <!-- Cuidados -->
                            <details id="details-nursing" class="group border border-slate-100 rounded-xl bg-slate-50/20" open>
                                <summary class="list-none cursor-pointer p-4 flex justify-between items-center hover:bg-slate-50 transition-all rounded-xl">
                                    <div class="flex items-center gap-3">
                                        <span class="text-base group-open:rotate-12 transition-transform">🩺</span>
                                        <span class="text-xs font-bold text-slate-700 uppercase tracking-tight">Cuidados / Monitorização</span>
                                        <span id="count-nursing" class="text-[10px] font-black text-slate-400 ml-2">---</span>
                                    </div>
                                    <span class="text-slate-300 group-open:rotate-180 transition-transform">▼</span>
                                </summary>
                                <div class="p-4 pt-0 grid gap-2" id="list-nursing">
                                    <p class="text-[10px] text-slate-300 italic py-2 pl-9">Nenhum item...</p>
                                </div>
                            </details>

                        </div>

                        <!-- General Instructions -->
                        <div class="p-6 bg-slate-50/30 border-t border-slate-50">
                            <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Orientações Gerais à Enfermagem</label>
                            <textarea id="hosp-presc-instructions" rows="2" class="w-full text-sm border border-slate-200 rounded-lg px-4 py-3 focus:ring-2 focus:ring-slate-100 outline-none resize-none bg-white placeholder:text-slate-300" placeholder="Anotar sinais vitais, monitorar diurese..."></textarea>
                        </div>
                    </div>
                  </div>

                  <!-- FOOTER -->
                  <div class="flex-none bg-white p-6 border-t border-slate-100 flex justify-between items-center">
                     <button id="btn-cancel-hosp-presc" class="px-6 py-3 text-slate-400 hover:text-slate-600 font-bold text-xs uppercase tracking-widest transition-all">Descartar</button>
                     <div class="flex gap-3">
                        <div class="flex flex-col items-end mr-4">
                            <span class="text-[10px] font-black text-slate-300 uppercase tracking-tighter block">Peso do Paciente (kg)</span>
                            <input type="number" id="hosp-presc-weight" value="${patient.weight || ''}" step="0.1" class="w-20 text-right font-black text-slate-700 text-lg bg-transparent border-b border-dashed border-slate-300 focus:border-emerald-500 outline-none">
                        </div>
                        <button id="btn-save-hosp-presc" class="px-8 py-3 bg-slate-800 text-white font-black rounded-lg hover:bg-slate-900 transition-all text-xs uppercase tracking-widest active:scale-95">
                            Salvar
                        </button>
                        <button id="btn-save-print-hosp-presc" class="px-8 py-3 bg-emerald-600 text-white font-black rounded-lg hover:bg-emerald-700 shadow-lg shadow-emerald-500/20 flex items-center gap-3 transition-all active:scale-95 text-xs uppercase tracking-widest">
                            <span>🖨️</span> Salvar e Imprimir
                        </button>
                     </div>
                  </div>
                </div>
            </div>

            <style>
                .custom-scrollbar::-webkit-scrollbar { width: 5px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #cbd5e1; }
                
                @keyframes fade-in-up {
                    from { opacity: 0; transform: translateY(10px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                .animate-fade-in-up { animation: fade-in-up 0.3s ease-out forwards; }

                summary::-webkit-details-marker { display: none; }
            </style>
        `;
    },

    /**
     * Compact list for the doctor tab
     */
    getListHTML(prescriptions) {
        if (!prescriptions || prescriptions.length === 0) {
            return `<div class="p-8 text-center border-2 border-dashed border-gray-200 rounded-2xl text-gray-400 bg-gray-50/50 transition hover:border-emerald-200 hover:bg-emerald-50 group">
                <div class="text-4xl mb-3 opacity-20 grayscale group-hover:grayscale-0 transition-all">💉</div>
                <p class="text-xs font-bold uppercase tracking-widest text-gray-400">Nenhuma prescrição hospitalar ativa.</p>
                <p class="text-[10px] text-gray-300 mt-1 italic">Clique em "Nova Prescrição" para começar.</p>
            </div>`;
        }

        return prescriptions.map((presc, pi) => {
            const items = presc.items || [];
            const summary = items.slice(0, 3).map(it => `${it.name}`).join(', ');
            const extra = items.length > 3 ? ` +${items.length - 3}` : '';
            const date = presc.createdAt ? new Date(presc.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';

            return `
                <div class="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden mb-3 hover:shadow-lg hover:shadow-emerald-500/5 transition-all group border-l-4 border-l-emerald-500">
                    <div class="p-4 flex items-start justify-between gap-4">
                        <div class="flex-1 min-w-0">
                            <div class="flex items-center gap-3 mb-2">
                                <span class="text-[10px] bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-md font-black tracking-tighter uppercase">Protocolo #${pi + 1}</span>
                                <span class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">${items.length} ITENS</span>
                                <span class="text-[10px] text-gray-300 font-medium">${date}</span>
                            </div>
                            <div class="text-sm font-bold text-gray-700 truncate mb-1">📋 ${summary}${extra}</div>
                            ${presc.instructions ? `<div class="text-[10px] text-gray-400 truncate opacity-60">✍️ ${presc.instructions}</div>` : ''}
                        </div>
                        <div class="flex items-center gap-2">
                            <button data-action="print-hosp-presc" data-presc-index="${pi}" title="Imprimir" class="w-9 h-9 flex items-center justify-center bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-600 hover:text-white transition-all border border-blue-100 shadow-sm">🖨️</button>
                            <button data-action="edit-hosp-presc" data-presc-index="${pi}" title="Editar" class="w-9 h-9 flex items-center justify-center bg-amber-50 text-amber-600 rounded-xl hover:bg-amber-600 hover:text-white transition-all border border-amber-100 shadow-sm">✏️</button>
                            <button data-action="delete-hosp-presc" data-presc-index="${pi}" title="Excluir" class="w-9 h-9 flex items-center justify-center bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all border border-red-100 shadow-sm">🗑️</button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    },

    /**
     * Helper to render a single item in the modal list
     * NOTE FOR CONTROLLER: This should be used when adding an item to the list.
     * The item object must contain: { name, dose, via, frequency, type, schedule: [] }
     */
    renderItemRowHTML(item, index) {
        const typeIcons = { diet: '🥗', hydration: '💧', fixed: '💊', sos: '⚡', nursing: '🩺' };
        return `
            <div data-item-index="${index}" class="bg-white border border-gray-100 p-4 rounded-xl shadow-sm flex items-center justify-between group hover:border-emerald-300 transition-all animate-fade-in-up">
                <div class="flex items-center gap-4 flex-1">
                    <span class="w-8 h-8 rounded-lg bg-gray-50 flex items-center justify-center text-sm shadow-inner">${typeIcons[item.type] || '📌'}</span>
                    <div class="flex-1">
                        <div class="text-sm font-black text-gray-800">${item.name}</div>
                        <div class="flex gap-3 text-[10px] font-bold text-gray-400 uppercase mt-0.5">
                            ${item.dose ? `<span>• ${item.dose}</span>` : ''}
                            ${item.via ? `<span>• ${item.via}</span>` : ''}
                            ${item.frequency ? `<span>• ${item.frequency}</span>` : ''}
                        </div>
                        ${item.observation ? `<div class="text-[10px] italic text-emerald-500 mt-1">"${item.observation}"</div>` : ''}
                    </div>
                </div>
                <div class="flex items-center gap-3">
                    <div class="flex flex-col items-end mr-2">
                        <span class="text-[9px] font-black text-gray-300 uppercase letter-spacing-widest">Status</span>
                        <span class="text-[10px] font-bold text-amber-500">Aguardando Aprazamento</span>
                    </div>
                    <button data-action="remove-hosp-item" data-index="${index}" class="w-8 h-8 flex items-center justify-center rounded-lg bg-red-50 text-red-400 opacity-0 group-hover:opacity-100 hover:bg-red-500 hover:text-white transition-all">✖</button>
                </div>
            </div>
        `;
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

        // Group items for print
        const categories = {
            diet: { label: 'Dieta', icon: '🥗', items: items.filter(i => i.type === 'diet') },
            hydration: { label: 'Hidratação / Soroterapias', icon: '💧', items: items.filter(i => i.type === 'hydration') },
            fixed: { label: 'Medicações Fixas', icon: '💊', items: items.filter(i => i.type === 'fixed') },
            sos: { label: 'Medicações ACM / SOS', icon: '⚡', items: items.filter(i => i.type === 'sos') },
            nursing: { label: 'Cuidados / Enfermagem', icon: '🩺', items: items.filter(i => i.type === 'nursing') }
        };

        const sectionsHtml = Object.keys(categories).map(key => {
            const cat = categories[key];
            if (cat.items.length === 0) return '';

            const rows = cat.items.map((it, i) => `
                <tr class="${i % 2 === 0 ? '' : 'stripe'}">
                    <td class="td-num">${i + 1}</td>
                    <td class="td-med"><strong>${it.name}</strong></td>
                    <td class="td-dose">${it.dose || ''}</td>
                    <td class="td-via"><span class="via-badge">${it.via || ''}</span></td>
                    <td class="td-freq">${it.frequency || ''}</td>
                    <td class="td-obs">${it.observation || ''}</td>
                </tr>
            `).join('');

            return `
                <div class="print-section">
                    <div class="print-category-header">${cat.icon} ${cat.label}</div>
                    <table>
                        <thead>
                            <tr>
                                <th style="width:30px">#</th>
                                <th>Item / Descrição</th>
                                <th style="width:80px">Dose</th>
                                <th style="width:60px">Via</th>
                                <th style="width:120px">Freq / Horário</th>
                                <th>Observação</th>
                            </tr>
                        </thead>
                        <tbody>${rows}</tbody>
                    </table>
                </div>
            `;
        }).join('');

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
                    .page { background: white; width: 210mm; min-height: 283mm; padding: 10mm 15mm; margin: 0 auto; box-shadow: 0 0 10px rgba(0,0,0,0.1); display: flex; flex-direction: column; }
                    @media print { body { background: none; padding: 0; } .page { margin: 0; box-shadow: none; border: none; } }
                    
                    .header-container { display: flex; flex-direction: column; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 12px; }
                    .header-top { display: flex; justify-content: space-between; align-items: center; }
                    .header-logo { height: 45px; max-width: 120px; object-fit: contain; }
                    .header-text { text-align: center; flex: 1; padding: 0 10px; line-height: 1.2; }
                    .header-mantenedora { font-size: 8pt; text-transform: uppercase; color: #444; font-weight: bold; }
                    .header-hospital { font-size: 13pt; font-weight: 900; text-transform: uppercase; text-align: center; margin-top: 5px; color: #000; }
                    
                    .doc-title { font-size: 14pt; font-weight: 900; text-transform: uppercase; border-left: 6px solid #059669; padding-left: 12px; margin-bottom: 12px; color: #059669; display: flex; justify-content: space-between; align-items: center; }
                    .validity-badge { font-size: 8pt; background: #f0fdf4; border: 1px solid #d1fae5; padding: 2px 8px; border-radius: 4px; color: #065f46; font-weight: bold; }

                    .info-box { border: 1px solid #000; padding: 10px 12px; margin-bottom: 15px; font-size: 9.5pt; display: grid; grid-template-columns: 2fr 1fr; gap: 10px; border-radius: 4px; }
                    .label { font-weight: 900; text-transform: uppercase; font-size: 7.5pt; color: #555; display: block; margin-bottom: 2px; }
                    
                    .print-section { margin-bottom: 15px; break-inside: avoid; }
                    .print-category-header { font-size: 9pt; font-weight: 900; text-transform: uppercase; background: #f8fafc; border: 1px solid #e2e8f0; padding: 4px 10px; border-radius: 4px 4px 0 0; color: #334155; display: flex; align-items: center; gap: 8px; border-bottom: 2px solid #334155; }
                    
                    table { width: 100%; border-collapse: collapse; margin-bottom: 0; font-size: 8.5pt; table-layout: fixed; }
                    th { background: #fff; color: #000; padding: 4px 6px; text-align: left; font-size: 7pt; text-transform: uppercase; border-bottom: 1px solid #000; border-right: 1px solid #eee; }
                    td { padding: 6px; border-bottom: 1px solid #eee; vertical-align: top; word-wrap: break-word; }
                    .stripe { background: #fcfcfc; }
                    .td-num { width: 30px; text-align: center; font-weight: bold; color: #999; }
                    .via-badge { background: #f1f5f9; color: #475569; padding: 1px 4px; border-radius: 3px; font-weight: bold; font-size: 7pt; border: 1px solid #e2e8f0; }
                    
                    .instructions-box { background: #fffbeb; border: 1px solid #fbbf24; border-radius: 4px; padding: 10px; margin-bottom: 15px; break-inside: avoid; }
                    .instructions-label { font-weight: 900; color: #92400e; font-size: 7.5pt; text-transform: uppercase; margin-bottom: 5px; display: flex; align-items: center; gap: 5px; }
                    
                    .signature-area { margin-top: auto; padding-top: 20px; text-align: center; break-inside: avoid; }
                    .signature-line { border-top: 1px solid #000; width: 60%; margin: 0 auto 5px; }
                    .doc-info { font-size: 8.5pt; font-weight: bold; }
                    
                    .system-footer { margin-top: 10px; padding-top: 5px; border-top: 1px dashed #ccc; font-size: 7pt; color: #777; display: flex; justify-content: space-between; }
                </style>
            </head>
            <body>
                <div class="page">
                    <div class="header-container">
                        <div class="header-top">
                            ${inst.logoLeft ? `<img src="${inst.logoLeft}" class="header-logo">` : '<div style="width:40px"></div>'}
                            <div class="header-text">
                                <div class="header-mantenedora">${inst.mantenedora}<br>${inst.secundaria}</div>
                            </div>
                            ${inst.logoRight ? `<img src="${inst.logoRight}" class="header-logo">` : '<div style="width:40px"></div>'}
                        </div>
                        <div class="header-hospital">${inst.nome}</div>
                    </div>

                    <div class="doc-title">
                        PRESCRIÇÃO HOSPITALAR
                        <div class="validity-badge">VALIDADE 24H: ${validityStr}</div>
                    </div>

                    <div class="info-box">
                        <div>
                            <span class="label">Paciente</span>
                            <div style="font-weight:900; font-size: 11pt;">${patient.name || 'DE TAL'}</div>
                            <div style="margin-top:2px; font-size: 8pt">DN: ${patient.birthDate || '--/--/----'} | Sexo: ${patient.gender || '-'} | Peso: ${prescription.weight || '-'} kg</div>
                        </div>
                        <div style="text-align:right">
                            <span class="label">Leito / Setor</span>
                            <div style="font-weight:900; font-size: 11pt;">${prescription.bed || 'SEM LEITO'}</div>
                        </div>
                    </div>

                    <div class="prescription-body">
                        ${sectionsHtml}
                    </div>

                    ${prescription.instructions ? `
                        <div class="instructions-box">
                            <div class="instructions-label"><span>⚠️</span> Orientações à Equipe de Enfermagem</div>
                            <div style="line-height:1.4">${prescription.instructions}</div>
                        </div>
                    ` : ''}

                    <div class="signature-area">
                        <div style="height: 40px;"></div>
                        <div class="signature-line"></div>
                        <div class="doc-info">Dr(a). ${doctorName}</div>
                        <div style="font-size: 8pt; color: #444; margin-top: 2px;">CRM-${doctorUF}: ${doctorCRM}</div>
                        <div style="font-size: 8pt; margin-top: 5px;">${inst.cidade || 'Local'}, ${dateString}</div>
                    </div>

                    <div class="system-footer">
                        <div>ID: ${prescription.id || '---'} | Emitido em: ${dateString} às ${timeString}</div>
                        <div>CNES: ${inst.cnes || '---'} | Sistema de Gestão Hospitalar</div>
                    </div>
                </div>
            </body>
            </html>
        `;
    }
};
