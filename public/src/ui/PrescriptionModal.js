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

export class PrescriptionModal {
    constructor(firebaseUserId) {
        this.userId = firebaseUserId;
        this.items = [];
        this.medCatalog = [];
        this.templates = [];
        this.container = null;
        this.institutionData = {}; 
        this.selectedMedication = null; // Armazena o med atual para gerir protocolos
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
        this.items = [];
        this.render(patientData);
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
        this.enableAutoClose(this.container.querySelector('#input-med-usage'));
        this.enableAutoClose(this.container.querySelector('#input-med-total'));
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
            }
        });
    }

    bindEvents() {
        const close = () => this.container.remove();
        this.container.querySelector('#btn-close-modal').onclick = close;
        this.container.querySelector('#btn-cancel').onclick = close;
        this.container.querySelector('#presc-modal-overlay').onclick = (e) => { if(e.target.id === 'presc-modal-overlay') close(); };
        
        this.container.querySelector('#btn-show-help').onclick = (e) => { e.preventDefault(); showFormulaHelp(); };
        
        this.container.querySelector('#btn-add-med').onclick = () => this.handleAddMedication();
        
        this.container.querySelector('#btn-print').onclick = async () => {
            await this.printPrescription();
        };        
        
        this.container.querySelector('#btn-save-template').onclick = () => this.handleSaveTemplate();
        this.container.querySelector('#btn-load-template').onclick = () => this.handleLoadTemplate();
        
        this.container.querySelector('#btn-manage-meds').onclick = () => {
            const manager = new MedicationManager();
            manager.open();
            // Recarrega catálogo ao fechar para atualizar lista
            manager.onClose = () => this.init(); 
        };

        // --- LÓGICA DE SELEÇÃO E LISTA FLUTUANTE DE PROTOCOLOS ---
        const nameInput = this.container.querySelector('#input-med-name');
        
        // Dispara quando seleciona uma opção do datalist ou termina de digitar
        nameInput.addEventListener('change', () => {
            this.handleMedicationSelect(nameInput.value);
        });

        // Fecha a lista flutuante se clicar fora
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.protocol-dropdown') && !e.target.closest('#input-med-name')) {
                this.closeProtocolDropdown();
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
            }
        }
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
                    <span class="text-[9px] text-gray-300 group-hover:text-blue-400 transition">
                        ${p.count || 0} usos
                    </span>
                </div>
            </div>
        `).join('');

        // Eventos de clique na lista
        dropdown.querySelectorAll('div[data-idx]').forEach(item => {
            item.onclick = () => {
                const idx = item.getAttribute('data-idx');
                const selectedProto = sortedProtos[idx];
                
                this.setUsageInputValue(selectedProto.text);
                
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
            // Dispara input event para o auto-resize se houvesse, ou apenas validação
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
                originalTotal: total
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
            this.items = [...t.items];
            this.refreshList();
            this.notify("Modelo carregado!");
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

        const elName = document.getElementById('presc-name');
        const elWeight = document.getElementById('presc-weight');
        const elAddress = document.getElementById('presc-address');
        const elDob = document.getElementById('presc-dob');

        const pData = {
            name: elName ? elName.value : '',
            weight: elWeight ? elWeight.value : '',
            address: elAddress ? elAddress.value : '',
            birthdate: elDob && elDob.value 
                ? new Date(elDob.value).toLocaleDateString('pt-BR') 
                : '',
            items: this.items,
            institution: this.institutionData 
        };

        if (typeof PrescriptionView !== 'undefined' && typeof PrescriptionView.getPrintHTML === 'function') {
            // state.config e state.user vêm do contexto global (window.state)
            const html = PrescriptionView.getPrintHTML(pData, window.state.config, window.state.user, type);
            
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

    refreshList() {
        const listEl = document.getElementById('medication-list');
        if (!listEl) return;
        
        listEl.innerHTML = PrescriptionView.getListHTML(this.items);

        window.removeMedItem = (idx) => { this.items.splice(idx, 1); this.refreshList(); };
        window.moveMedItem = (idx, direction) => {
            const newIdx = idx + direction;
            if (newIdx < 0 || newIdx >= this.items.length) return;
            [this.items[idx], this.items[newIdx]] = [this.items[newIdx], this.items[idx]];
            this.refreshList();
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