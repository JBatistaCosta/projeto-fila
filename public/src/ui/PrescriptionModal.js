// src/ui/PrescriptionModal.js

import { db } from '../config/firebase.js';
import { 
    getMedicationCatalog, 
    savePrescriptionTemplate, 
    getUserTemplates, 
    getInstitutionData, 
    incrementMedicationUsage, 
    updateMedicationInCatalog 
} from '../services/prescriptionService.js';
import { MedicationManager } from './MedicationManager.js'; 
import { formulaEngine } from '../services/FormulaEngine.js';
import { showFormulaHelp } from './FormulaHelp.js';
import { PrescriptionView } from './PrescriptionView.js';
import { Toast } from './toast.js';

export class PrescriptionModal {
    constructor(firebaseUserId) {
        this.userId = firebaseUserId;
        this.items = [];
        this.medCatalog = [];
        this.templates = [];
        this.container = null;
        this.institutionData = {}; 
        this.selectedMedication = null; // Armazena o med atual para gerir protocolos
        this._outsideClickListener = null;
    }

    
    async init() {
        this.medCatalog = await getMedicationCatalog();
        
        // Ordena catálogo: Mais usados primeiro -> Depois ordem alfabética
        this.medCatalog.sort((a, b) => {
            const countA = a.usageCount || 0;
            const countB = b.usageCount || 0;
            if (countA !== countB) return countB - countA;
            return a.name.localeCompare(b.name);
        });

        await this.refreshTemplatesList();
        
        try {
            const data = await getInstitutionData(this.userId);
            if (data) this.institutionData = data;
        } catch (error) {
            console.error("Erro ao carregar dados da instituição:", error);
        }
    }

    async refreshTemplatesList() {
        this.templates = await getUserTemplates(this.userId);
    }

    open(patientData) {
        this.patientData = patientData; // Guarda os dados do paciente atual
        this.items = [];
        
        this.render(patientData);
        
        // RECUPERAÇÃO DE RASCUNHO: Verifica se há algo guardado para este paciente
        const draftKey = `draft_presc_${patientData.id || 'novo'}`;
        const draft = localStorage.getItem(draftKey);
        
        if (draft) {
            try {
                this.items = JSON.parse(draft);
                this.refreshList(); // Carrega os itens na tela
                this.notify("Rascunho anterior recuperado!", "info");
            } catch(e) { console.error("Erro ao ler rascunho", e); }
        }

        this.updateTemplateSelect();
    }

    notify(msg, type = 'success') {
        if (typeof Toastify === 'function') {
            const color = type === 'error' ? "#ff5f6d" : "#00b09b";
            Toastify({
                text: msg, duration: 3000, gravity: "top", position: "right", style: { background: color }
            }).showToast();
        } else {
            alert(msg);
        }
    }

    render(p) {
        const ageDisplay = p.birthdate ? this.calculateDisplayAge(p.birthdate) : '';
        const html = PrescriptionView.getModalHTML(p, ageDisplay, this.medCatalog);
        
        this.container = document.createElement('div');
        this.container.innerHTML = html;
        document.body.appendChild(this.container);

        this.bindEvents();
        this.setupCalculator(); 
        this.refreshList();

        // ATIVA O EDITOR INTELIGENTE NOS CAMPOS DE FÓRMULA
        // Fecha parênteses automaticamente ao digitar '('
        const usageInput = this.container.querySelector('#input-med-usage');
        const totalInput = this.container.querySelector('#input-med-total');
        
        
        this.enableAutoClose(usageInput);
        this.enableAutoClose(totalInput);

        // Preview de fórmulas
        this.enableFormulaPreview(usageInput, 'preview-usage');
        this.enableFormulaPreview(totalInput, 'preview-total');
    }

    // --- EDITOR INTELIGENTE (AUTO-CLOSE) ---
    enableAutoClose(input) {
        if (!input) return;
        input.addEventListener('keydown', (e) => {
            if (e.key === '(') {
                e.preventDefault();
                const start = input.selectionStart;
                const end = input.selectionEnd;
                const val = input.value;
                
                // Insere '()' e coloca o cursor no meio
                input.value = val.substring(0, start) + "()" + val.substring(end);
                input.selectionStart = input.selectionEnd = start + 1;
                
                // Dispara input event para atualizar previews
                input.dispatchEvent(new Event('input'));
            }
        });
    }

    // --- PREVIEW DE FÓRMULAS ---
    enableFormulaPreview(input, previewId) {
        if (!input) return;
        
        // Cria elemento de preview se não existir
        let previewEl = document.getElementById(previewId);
        if (!previewEl) {
            previewEl = document.createElement('div');
            previewEl.id = previewId;
            previewEl.className = "text-[10px] text-gray-500 mt-1 h-3 overflow-hidden transition-all italic";
            input.parentNode.appendChild(previewEl);
        }

        const updatePreview = () => {
            const val = input.value;
            if (val.includes('${')) {
                const weightVal = document.getElementById('presc-weight').value;
                const dobVal = document.getElementById('presc-dob').value;
                
                // Prepara contexto
                let weight = parseFloat(weightVal) || 0;
                let age = 0;
                if (dobVal) {
                    const today = new Date();
                    const birth = new Date(dobVal);
                    age = today.getFullYear() - birth.getFullYear();
                }
                const context = { peso: weight, idade: age, weight, age };

                try {
                    const result = formulaEngine.parseText(val, context);
                    previewEl.innerText = "Prévia: " + result;
                    previewEl.classList.remove('text-red-500');
                    previewEl.classList.add('text-blue-500');
                } catch (e) {
                    previewEl.innerText = "Erro na fórmula";
                    previewEl.classList.add('text-red-500');
                }
            } else {
                previewEl.innerText = "";
            }
        };

        input.addEventListener('input', updatePreview);
        // Atualiza ao focar também, caso os dados de peso/idade tenham mudado
        input.addEventListener('focus', updatePreview); 
    }

    bindEvents() {
        // CORREÇÃO: Função de fecho agora remove o listener global para evitar memory leaks
        const close = () => {
            if (this._outsideClickListener) {
                document.removeEventListener('click', this._outsideClickListener);
            }
            this.container.remove();
        };
        
        this.container.querySelector('#btn-close-modal').onclick = close;
        this.container.querySelector('#btn-cancel').onclick = close;
        this.container.querySelector('#presc-modal-overlay').onclick = (e) => { if(e.target.id === 'presc-modal-overlay') close(); };
        
        this.container.querySelector('#btn-show-help').onclick = (e) => { e.preventDefault(); showFormulaHelp(); };
        
        this.container.querySelector('#btn-add-med').onclick = () => this.handleAddMedication();
        // NOVO: BOTÃO DE OBSERVAÇÃO
        this.container.querySelector('#btn-add-obs').onclick = () => this.handleAddObservation();

        this.container.querySelector('#btn-print').onclick = async () => {
            await this.printPrescription();
        };        
        
        this.container.querySelector('#btn-save-template').onclick = () => this.handleSaveTemplate();
        this.container.querySelector('#btn-load-template').onclick = () => this.handleLoadTemplate();
        
        this.container.querySelector('#btn-manage-meds').onclick = () => {
            const manager = new MedicationManager();
            // CORREÇÃO: Agora o MedicationManager executa este callback ao fechar
            manager.onClose = () => this.init(); 
            manager.open();
        };

        // NOVO 22/02/26: Ação do Botão de Inserir Marcador (•)
        const btnBullet = this.container.querySelector('#btn-insert-bullet');
        if (btnBullet) {
            btnBullet.onclick = () => {
                const usageInput = document.getElementById('input-med-usage');
                const start = usageInput.selectionStart;
                const end = usageInput.selectionEnd;
                const val = usageInput.value;
                const bullet = "• ";
                
                // Insere o marcador exatamente onde o cursor do médico estiver
                usageInput.value = val.substring(0, start) + bullet + val.substring(end);
                usageInput.focus();
                // Move o cursor imediatamente pra frente do marcador
                usageInput.selectionStart = usageInput.selectionEnd = start + bullet.length;
                usageInput.dispatchEvent(new Event('input')); // Dispara refresh (Fórmulas/Layout)
            };

            // Salvar prescrição 22/02/2026
            this.container.querySelector('#btn-save-presc').onclick = () => {
                if (this.items.length === 0) return this.notify("A receita está vazia!", "error");
                
                if (typeof this.onSave === 'function') {
                    const summary = this.items.filter(i => !i.isObs).map(i => i.name).join(', ');
                    
                    // NOVO: Lê tudo o que o médico preencheu no cabeçalho antes de salvar
                    const updatedPatientData = {
                        id: this.patientData?.id || 'novo',
                        name: document.getElementById('presc-name')?.value || '',
                        gender: document.getElementById('presc-gender')?.value || '',
                        cpf: document.getElementById('presc-cpf')?.value || '',
                        weight: document.getElementById('presc-weight')?.value || '',
                        address: document.getElementById('presc-address')?.value || '',
                        birthdate: document.getElementById('presc-dob')?.value || ''
                    };

                    // 2. GERAÇÃO DE ID SEGURO
                    // Se o paciente já tiver um ID de receita (edição), usamos esse. 
                    // Se não, criamos um novo com a data atual + uma string aleatória.
                    const receitaId = this.patientData?.receitaId || ('rec_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9));
    
                    this.onSave({
                        id: receitaId, 
                        items: [...this.items],
                        summary: summary,
                        date: new Date().toLocaleDateString('pt-BR'),
                        time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
                        patient: updatedPatientData // Anexa os dados do paciente atualizados à receita!
                    });
                    
                    // Limpa o rascunho porque já foi salvo!
                    localStorage.removeItem(`draft_presc_${this.patientData?.id || 'novo'}`);
                    close();
                } else {
                    this.notify("Função de salvamento não configurada.", "info");
                }
            };

        }



        // --- LÓGICA DE SELEÇÃO E LISTA FLUTUANTE DE PROTOCOLOS ---
        // (Adaptado para Textarea Multilinha) 
        
        const nameInput = this.container.querySelector('#input-med-name');
                
        // Dispara quando seleciona uma opção do datalist ou termina de digitar
        nameInput.addEventListener('change', () => {
            this.handleMedicationSelect(nameInput.value);
        });

        nameInput.addEventListener('input', () => {
            this.handleMedicationSelect(nameInput.value);
        });

        nameInput.addEventListener('input', (e) => {
            const val = e.target.value;
            this.closeCatalogDropdown(); // Remove busca antiga da tela
            
            // Só ativa a busca de catálogo na primeira linha (Evita poluição ao criar longos textos de observação)
            if (val.length > 1 && !val.includes('\n')) {
                const matches = this.medCatalog.filter(m => 
                    m.name.toLowerCase().includes(val.toLowerCase()) || 
                    (m.brandName && m.brandName.toLowerCase().includes(val.toLowerCase()))
                ).slice(0, 8); // Top 8 sugestões
                
                if (matches.length > 0) {
                    this.showCatalogDropdown(matches);
                }
            }
        });

        this._outsideClickListener = (e) => {
            if (
                !e.target.closest('.protocol-dropdown') && 
                !e.target.closest('.catalog-dropdown') && 
                !e.target.closest('#input-med-name') &&
                !e.target.closest('#input-med-usage') // NOVO 22/02/2026: Ignora cliques na caixa de posologia!
            ) {
                this.closeProtocolDropdown();
                this.closeCatalogDropdown();
            }
        };
        document.addEventListener('click', this._outsideClickListener);

        // NOVO 22/02/2026: Fazer a lista de protocolos reaparecer ao clicar na caixa de posologia
        const usageInput = this.container.querySelector('#input-med-usage');
        usageInput.addEventListener('click', () => {
            // Verifica se há um medicamento selecionado e se ele tem protocolos
            if (this.selectedMedication && this.selectedMedication.protocols && this.selectedMedication.protocols.length > 0) {
                // Só abre se a lista já não estiver no ecrã
                if (!document.querySelector('.protocol-dropdown')) {
                    this.showProtocolDropdown(this.selectedMedication.protocols);
                }
            }
        });
    }

    handleMedicationSelect(val) {
        this.closeProtocolDropdown();
        
        // Busca exata ou pelo nome da marca
        this.selectedMedication = this.medCatalog.find(m => 
            m.name === val || (m.brandName && m.brandName === val)
        );
        
        if (this.selectedMedication) {
            // Se tiver protocolos múltiplos, mostra a lista flutuante
            if (this.selectedMedication.protocols && this.selectedMedication.protocols.length > 0) {
                this.showProtocolDropdown(this.selectedMedication.protocols);
            } else if (this.selectedMedication.usage) {
                // Legado: Só tem um uso simples, preenche direto
                this.setUsageInputValue(this.selectedMedication.usage);
                // Tenta preencher total se houver (compatibilidade legada)
                if (this.selectedMedication.volume) {
                    this.setTotalInputValue(this.selectedMedication.volume);
                }
            }
        }
    }


        // --- MÉTODOS NOVOS (Insira dentro da classe PrescriptionModal) ---
    
    // Mostra o Dropdown customizado de busca de Medicamentos
    showCatalogDropdown(matches) {
        const nameInput = document.getElementById('input-med-name');
        const parent = nameInput.parentElement;
        parent.style.position = 'relative'; 
        
        const dropdown = document.createElement('div');
        dropdown.className = "catalog-dropdown absolute z-[60] bg-white border border-gray-200 rounded-lg shadow-xl w-full max-h-48 overflow-y-auto mt-1 custom-scrollbar";
        dropdown.style.top = '100%';
        dropdown.style.left = '0';
        
        dropdown.innerHTML = matches.map((m, idx) => `
            <div class="p-3 border-b hover:bg-blue-50 cursor-pointer transition text-sm flex justify-between items-center" data-idx="${idx}">
                <div>
                    <div class="font-bold text-gray-800">${m.name}</div>
                    ${m.brandName && m.brandName !== m.name ? `<div class="text-xs text-blue-600">Marca: ${m.brandName}</div>` : ''}
                </div>
                <div class="text-[10px] text-gray-400 bg-gray-100 px-2 py-1 rounded">Selecionar</div>
            </div>
        `).join('');
        
        dropdown.querySelectorAll('div[data-idx]').forEach(item => {
            item.onclick = (e) => {
                e.stopPropagation(); // Impede que o clique suba e feche a próxima janela instantaneamente
                
                const m = matches[item.getAttribute('data-idx')];
                nameInput.value = m.name; 
                this.closeCatalogDropdown();
                this.handleMedicationSelect(m.name); // Desencadeia Fórmulas e Protocolos
            };
        });
        
        parent.appendChild(dropdown);
    }

    closeCatalogDropdown() {
        const existing = document.querySelector('.catalog-dropdown');
        if (existing) existing.remove();
    }

    showProtocolDropdown(protocols) {
        // Ordena protocolos por uso (decrescente) para os mais comuns aparecerem primeiro
        const sortedProtos = [...protocols].sort((a, b) => (b.count || 0) - (a.count || 0));

        // Cria o elemento flutuante
        const dropdown = document.createElement('div');
        dropdown.className = "protocol-dropdown absolute z-50 bg-white border border-gray-200 rounded-lg shadow-xl animate-fade-in custom-scrollbar";
        // Estilização inline para garantir o look
        dropdown.style.width = document.getElementById('input-med-usage').offsetWidth + 'px';
        dropdown.style.maxHeight = '200px';
        dropdown.style.overflowY = 'auto';
        
        // Posicionamento (abaixo do campo de posologia)
        const usageInput = document.getElementById('input-med-usage');
        
        // Anexar ao parent relativo do input para posicionamento correto
        const parent = usageInput.parentElement;
        parent.style.position = 'relative'; 
        dropdown.style.top = '100%'; // Logo abaixo
        dropdown.style.left = '0';
        dropdown.style.marginTop = '4px';

        dropdown.innerHTML = sortedProtos.map((p, idx) => `
            <div class="p-3 border-b hover:bg-blue-50 cursor-pointer transition group last:border-0" data-idx="${idx}">
                <div class="font-mono text-sm text-gray-800 mb-1 leading-snug">${p.text}</div>
                <div class="flex justify-between items-center mt-1">
                    <span class="text-[10px] font-bold text-gray-500 uppercase tracking-wider bg-gray-100 px-2 py-0.5 rounded border border-gray-200 group-hover:bg-white">
                        ${p.label || 'Padrão'}
                    </span>
                    <div class="flex items-center gap-2">
                        ${p.total ? `<span class="text-[9px] text-gray-500 bg-gray-50 px-1 border rounded">Qtd: ${p.total}</span>` : ''}
                        <span class="text-[9px] text-gray-300 group-hover:text-blue-400 transition">
                            ${p.count || 0} usos
                        </span>
                    </div>
                </div>
            </div>
        `).join('');

        // Eventos de clique na lista
        dropdown.querySelectorAll('div[data-idx]').forEach(item => {
            item.onclick = () => {
                const idx = item.getAttribute('data-idx');
                const selectedProto = sortedProtos[idx];
                
                this.setUsageInputValue(selectedProto.text);
                
                // Preenche o Total inteligentemente
                let finalTotal = '';
                
                if (selectedProto.qty) {
                    // Se tiver Qty e Unit separados (Novo padrão)
                    // Se qty for fórmula, ela será processada depois no handleAddMedication
                    // Aqui só preenchemos o template no input
                    const unit = selectedProto.unit || '';
                    
                    // Se qty for fórmula, a gente insere como está
                    // Se unit existir, anexa ela
                    finalTotal = unit ? `${selectedProto.qty} ${unit}` : selectedProto.qty;

                } else if (selectedProto.total) {
                    // Fallback para campo total (legado ou pré-processado)
                    finalTotal = selectedProto.total;
                } else if (this.selectedMedication.volume) {
                    // Fallback para volume do medicamento
                    finalTotal = this.selectedMedication.volume;
                }

                // Se não tem total definido no protocolo e nem volume no medicamento,
                // mas tem unidade de fornecimento (supply), usa ela
                if (!finalTotal && this.selectedMedication.supply && this.selectedMedication.supply.unit) {
                    // Ex: "Frasco"
                    finalTotal = this.selectedMedication.supply.unit;
                }

                if (finalTotal) this.setTotalInputValue(finalTotal);

                // Atualiza o contador de uso deste protocolo específico
                if (!selectedProto.count) selectedProto.count = 0;
                selectedProto.count++;
                
                // Salva o incremento no banco de dados
                this.incrementProtocolUsage(this.selectedMedication, selectedProto);
                
                this.closeProtocolDropdown();
            };
        });

        parent.appendChild(dropdown);
    }

    closeProtocolDropdown() {
        const existing = document.querySelector('.protocol-dropdown');
        if (existing) existing.remove();
    }

    setUsageInputValue(text) {
        const input = document.getElementById('input-med-usage');
        if (input) {
            input.value = text;
            input.focus();
            // Dispara input event para o auto-resize se houvesse, ou apenas validação/preview
            input.dispatchEvent(new Event('input'));
        }
    }

    setTotalInputValue(text) {
        const input = document.getElementById('input-med-total');
        if (input) {
            input.value = text;
            // Dispara input event para validação/preview
            input.dispatchEvent(new Event('input'));
        }
    }

    // Incrementa uso de um protocolo específico dentro do array
    async incrementProtocolUsage(med, proto) {
        if (!med || !med.protocols) return;
        
        // Encontra o index do protocolo original para atualizar
        const protoIndex = med.protocols.findIndex(p => p.text === proto.text && p.label === proto.label);
        
        if (protoIndex !== -1) {
            // Atualiza localmente
            med.protocols[protoIndex].count = (med.protocols[protoIndex].count || 0) + 1;
            med.usageCount = (med.usageCount || 0) + 1; // Incrementa uso global também
            
            // Atualiza no Firebase
            try {
                await updateMedicationInCatalog(med.id, { 
                    protocols: med.protocols,
                    usageCount: med.usageCount 
                });
            } catch (e) { 
                console.error("Erro ao salvar contagem de protocolo", e); 
            }
        }
    }

    handleAddObservation() {
        const nameInput = document.getElementById('input-med-name');
        const usageInput = document.getElementById('input-med-usage');
        
        const usage = usageInput.value;
        const name = nameInput.value; // Pode ser um título ou estar vazio

        if (usage) {
            this.items.push({
                name: name, // Opcional
                usage: usage,
                isObs: true // FLAG IMPORTANTE PARA DIFERENCIAR DE MEDICAÇÃO
            });
            this.refreshList();
            
            nameInput.value = ''; usageInput.value = ''; 
            document.getElementById('input-med-total').value = '';
            usageInput.focus();
        } else {
            this.notify("Escreva o texto da observação no campo posologia.", "info");
            usageInput.focus();
        }
    }

    handleAddMedication() {
        const nameInput = document.getElementById('input-med-name');
        const usageInput = document.getElementById('input-med-usage');
        const totalInput = document.getElementById('input-med-total');
        
        const weightVal = document.getElementById('presc-weight').value;
        const dobVal = document.getElementById('presc-dob').value;

        const name = nameInput.value;
        const usage = usageInput.value;
        const total = totalInput.value;

        if (name && usage) {
            // Se não foi selecionado via lista flutuante (digitou manualmente), 
            // tentamos incrementar o uso global do medicamento se ele existir no catálogo.
            if (!this.selectedMedication) {
                 const medInCatalog = this.medCatalog.find(m => m.name === name);
                 if (medInCatalog) {
                     incrementMedicationUsage(medInCatalog.id).catch(console.error);
                 }
            }

            const contextData = this.prepareContext(weightVal, dobVal);
            
            let processedUsage = usage;
            let processedTotal = total;

            // Processa fórmulas matemáticas ${...}
            if (usage.includes('${')) {
                processedUsage = formulaEngine.parseText(usage, contextData);
                if (processedUsage.includes("[Erro")) return this.notify("Erro na fórmula da posologia.", "error");
            }
            
            if (total.includes('${')) {
                processedTotal = formulaEngine.parseText(total, contextData);
            }

            this.items.push({
                name,
                usage: processedUsage,
                originalUsage: usage,
                total: processedTotal,
                originalTotal: total,
                isObs: false
            });

            this.refreshList();
            this.notify("Adicionado!");
            
            // Limpa campos para o próximo
            nameInput.value = ''; 
            usageInput.value = ''; 
            totalInput.value = '';
            this.selectedMedication = null;
            nameInput.focus();
        } else {
            this.notify("Preencha nome e posologia", "error");
        }
    }



    async handleSaveTemplate() {
        if (this.items.length === 0) return this.notify("Receita vazia!", "error");
        const name = prompt("Nome do modelo para salvar:");
        if (name) {
            try {
                await savePrescriptionTemplate(this.userId, name, this.items);
                this.notify("Modelo salvo com sucesso!");
                await this.refreshTemplatesList();
                this.updateTemplateSelect();
            } catch (e) { this.notify("Erro ao salvar", "error"); }
        }
    }

    handleLoadTemplate() {
        const id = document.getElementById('template-selector').value;
        const t = this.templates.find(temp => temp.id === id);
        
        if (t) {
            // 1. Capta o peso e data de nascimento do paciente atual na tela
            const weightVal = document.getElementById('presc-weight').value;
            const dobVal = document.getElementById('presc-dob').value;
            const contextData = this.prepareContext(weightVal, dobVal);

            // 2. Mapeia os itens do modelo, recalculando as fórmulas para o paciente atual
            this.items = t.items.map(item => {
                // Se for observação, apenas copia o item como está
                if (item.isObs) return { ...item };

                // Recupera a fórmula original (se existir) ou o texto estático
                const baseUsage = item.originalUsage || item.usage || '';
                const baseTotal = item.originalTotal || item.total || '';

                let processedUsage = baseUsage;
                let processedTotal = baseTotal;

                // Reprocessa as fórmulas matemáticas ${...} usando o contexto atual
                if (baseUsage.includes('${')) {
                    processedUsage = formulaEngine.parseText(baseUsage, contextData);
                    // Se der erro por falta de peso, mantém uma indicação clara
                    if (processedUsage.includes("[Erro")) {
                        this.notify(`Atenção: Falta peso para calcular ${item.name}`, "error");
                    }
                }
                
                if (baseTotal.includes('${')) {
                    processedTotal = formulaEngine.parseText(baseTotal, contextData);
                }

                // Devolve o item atualizado
                return {
                    name: item.name,
                    usage: processedUsage,
                    originalUsage: baseUsage, // Mantém a fórmula salva para futuras edições
                    total: processedTotal,
                    originalTotal: baseTotal,
                    isObs: item.isObs
                };
            });

            this.refreshList();
            Toast.info("Modelo carregado e recalculado!");
        }
    }

    // --- MÉTODOS DE IMPRESSÃO ---

    askPrescriptionType() {
        return new Promise((resolve) => {
            const modalHtml = `
                <div id="type-selection-overlay" class="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-[60] backdrop-blur-sm animate-fade-in">
                    <div class="bg-white p-6 rounded-xl shadow-2xl max-w-sm w-full text-center border border-gray-200 transform transition-all scale-100">
                        <div class="mb-4 text-blue-600 text-5xl">📄</div>
                        <h3 class="text-xl font-bold text-gray-800 mb-2">Qual o modelo de impressão?</h3>
                        <p class="text-gray-500 text-sm mb-6">Selecione o layout adequado para os medicamentos prescritos.</p>
                        
                        <div class="flex flex-col gap-3">
                            <button id="btn-type-common" class="w-full bg-blue-50 text-blue-700 font-bold py-3 px-4 rounded-lg border border-blue-200 hover:bg-blue-100 transition flex items-center justify-center gap-2 group">
                                <span>Receita Simples (Comum)</span>
                                <span class="group-hover:translate-x-1 transition-transform">→</span>
                            </button>
                            <button id="btn-type-special" class="w-full bg-yellow-50 text-yellow-700 font-bold py-3 px-4 rounded-lg border border-yellow-200 hover:bg-yellow-100 transition flex items-center justify-center gap-2 group">
                                <span>Receita de Controle Especial</span>
                                <span class="text-xs bg-yellow-200 px-2 py-0.5 rounded text-yellow-800 uppercase tracking-wider">C1/C5</span>
                            </button>
                        </div>
                        <button id="btn-type-cancel" class="mt-4 text-gray-400 text-sm hover:text-red-500 underline decoration-dotted">Cancelar Impressão</button>
                    </div>
                </div>
            `;

            const wrapper = document.createElement('div');
            wrapper.innerHTML = modalHtml;
            document.body.appendChild(wrapper);

            const close = (value) => {
                wrapper.remove();
                resolve(value);
            };

            wrapper.querySelector('#btn-type-common').onclick = () => close('comum');
            wrapper.querySelector('#btn-type-special').onclick = () => close('especial');
            wrapper.querySelector('#btn-type-cancel').onclick = () => close(null);
            wrapper.querySelector('#type-selection-overlay').onclick = (e) => {
                if(e.target.id === 'type-selection-overlay') close(null);
            }
        });
    }

    async printPrescription(tipoReceitaPreDefinido = null) {
        let type = tipoReceitaPreDefinido || await this.askPrescriptionType();
        if (!type) return;

        // CORREÇÃO: Verificação de segurança para o estado global antes da impressão
        const globalConfig = (window.state && window.state.config) ? window.state.config : {};
        const globalUser = (window.state && window.state.user) ? window.state.user : { uid: this.userId };

        const pData = {
            name: document.getElementById('presc-name')?.value || '',
            gender: document.getElementById('presc-gender')?.value || '', // NOVO 22/02/26
            cpf: document.getElementById('presc-cpf')?.value || '',       // NOVO 22/02/26
            weight: document.getElementById('presc-weight')?.value || '',
            address: document.getElementById('presc-address')?.value || '',
            birthdate: document.getElementById('presc-dob')?.value 
                ? new Date(document.getElementById('presc-dob').value).toLocaleDateString('pt-BR') 
                : '',
            age: document.getElementById('presc-dob')?.value 
                ? this.calculateDisplayAge(document.getElementById('presc-dob').value) // NOVO CÁLCULO 22/02/26
                : '',
            items: this.items,
            institution: this.institutionData 
        };

        if (typeof PrescriptionView !== 'undefined' && typeof PrescriptionView.getPrintHTML === 'function') {
            // Usa as variáveis locais validadas em vez de window.state direto
            const html = PrescriptionView.getPrintHTML(pData, globalConfig, globalUser, type);
            
            const printWindow = window.open('', '', 'height=800,width=1200');
            printWindow.document.write(html);
            printWindow.document.close();
            
            printWindow.onload = () => {
                setTimeout(() => { 
                    printWindow.print(); 
                    printWindow.close(); 
                }, 500);
            };
        } else {
            console.error("Classe PrescriptionView não encontrada!");
            alert("Erro interno: Visualizador de impressão não configurado.");
        }
    }

    // --- HELPERS LÓGICOS ---
    prepareContext(weightString, birthDateString) {
        const safeWeight = weightString ? weightString.toString().replace(',', '.') : '0';
        const weight = parseFloat(safeWeight) || 0;
        let anos = 0; let meses = 0;
        
        if (birthDateString) {
            const today = new Date(); const birth = new Date(birthDateString);
            anos = today.getFullYear() - birth.getFullYear();
            const m = today.getMonth() - birth.getMonth();
            if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) anos--;
            meses = (anos * 12) + (today.getMonth() - birth.getMonth());
            if (today.getDate() < birth.getDate()) meses--; 
            meses = Math.max(0, meses); anos = Math.max(0, anos);
        }
        return { peso: weight, weight: weight, anos, years: anos, meses, months: meses };
    }

    calculateDisplayAge(dateString) {
        const today = new Date(); const birth = new Date(dateString);
        let age = today.getFullYear() - birth.getFullYear();
        if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) age--;
        return age + " anos";
    }

    updateTemplateSelect() {
        const select = this.container.querySelector('#template-selector');
        if(select) select.innerHTML = '<option value="">Carregar Modelo...</option>' + 
            this.templates.map(t => `<option value="${t.id}">${t.templateName}</option>`).join('');
    }

    // --- LISTA E EDIÇÃO ---

    refreshList() {
        const listEl = document.getElementById('medication-list');
        if (!listEl) return;
        
        // NOVO 22/02/2026: Salvar Rascunho Automático
        const draftKey = `draft_presc_${this.patientData?.id || 'novo'}`;
        if (this.items.length > 0) {
            localStorage.setItem(draftKey, JSON.stringify(this.items));
        } else {
            localStorage.removeItem(draftKey);
        }


        listEl.innerHTML = PrescriptionView.getListHTML(this.items);

        // FUNÇÕES GLOBAIS PARA A VIEW (EDITAR / REMOVER / MOVER)
        window.removeMedItem = (idx) => { this.items.splice(idx, 1); this.refreshList(); };
        window.moveMedItem = (idx, direction) => {
            const newIdx = idx + direction;
            if (newIdx < 0 || newIdx >= this.items.length) return;
            [this.items[idx], this.items[newIdx]] = [this.items[newIdx], this.items[idx]];
            this.refreshList();
        };
        
        // LÓGICA DE EDIÇÃO
        window.editMedItem = (idx) => {
            const item = this.items[idx];
            // Joga valores de volta para os inputs
            document.getElementById('input-med-name').value = item.name;
            // Prefere o original (com fórmula) se existir, senão o processado
            document.getElementById('input-med-usage').value = item.originalUsage || item.usage;
            document.getElementById('input-med-total').value = item.originalTotal || item.total || '';
            
            // Remove da lista (para o usuário "re-adicionar" atualizado)
            this.items.splice(idx, 1);
            this.refreshList();
            
            // Foca
            document.getElementById('input-med-usage').focus();
        };
    }

    setupCalculator() {
        const w = this.container.querySelector('#presc-weight');
        const d = this.container.querySelector('#calc-dose-ref');
        const u = this.container.querySelector('#calc-unit');
        const r = this.container.querySelector('#calc-result');
        const btn = this.container.querySelector('#btn-apply-calc');
        const calc = () => {
            const weight = parseFloat(w.value.replace(',', '.'));
            const dose = parseFloat(d.value.replace(',', '.'));
            if(weight && dose) r.innerText = `${(weight * dose).toFixed(1).replace('.', ',')} ${u.value}`;
            else r.innerText = "---";
        };
        if(w) w.oninput = calc; 
        if(d) d.oninput = calc; 
        if(u) u.onchange = calc;
        
        if(btn) {
            btn.onclick = () => {
                if(r.innerText !== "---") {
                    const inp = this.container.querySelector('#input-med-usage');
                    const txt = `Tomar ${r.innerText}`;
                    // Adiciona ao final se já tiver texto
                    inp.value = inp.value ? `${inp.value} - ${txt}` : txt;
                    inp.focus();
                }
            };
        }
    }
}