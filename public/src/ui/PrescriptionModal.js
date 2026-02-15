// /src/ui/PrescriptionModal.js

import { db } from '../config/firebase.js';
import { collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// 1. Adicionamos 'getInstitutionData' aos imports
import { getMedicationCatalog, savePrescriptionTemplate, getUserTemplates, getInstitutionData } from '../services/prescriptionService.js';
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
        this.institutionData = {}; // Inicializa vazio para evitar erros
    }

    async init() {
        this.medCatalog = await getMedicationCatalog();
        await this.refreshTemplatesList();
        
        // 2. Carrega os dados da instituição ao iniciar
        try {
            // Nota: Assume que o userId é o ID do estabelecimento. 
            // Se for um funcionário, precisaria passar o ID do dono aqui.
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

    // --- RENDERIZAÇÃO DA UI ---
    render(p) {
        const ageDisplay = p.birthdate ? this.calculateDisplayAge(p.birthdate) : '';
        
        // Obtém o HTML da View
        const html = PrescriptionView.getModalHTML(p, ageDisplay, this.medCatalog);
        
        this.container = document.createElement('div');
        this.container.innerHTML = html;
        document.body.appendChild(this.container);

        this.bindEvents();
        this.setupCalculator(); // Calculadora rápida visual
        this.refreshList();
    }

    /**
     * Exibe um modal perguntando o tipo de receita.
     * Retorna uma Promise que resolve com 'comum', 'especial' ou null (cancelar).
     */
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

    // 3. MÉTODO DE IMPRESSÃO ATUALIZADO
    async printPrescription(tipoReceitaPreDefinido = null) {
        let type = tipoReceitaPreDefinido || await this.askPrescriptionType();
        if (!type) return;

        // --- LER DADOS DO MÉDICO DO LOCALSTORAGE ---
        const doctorSettings = JSON.parse(localStorage.getItem('doctorSettings') || '{}');
    
        // Usa estes dados para preencher o cabeçalho/rodapé
        const doctorName = doctorSettings.name || 'Médico Responsável';
        const doctorCRM = doctorSettings.crm || '-----';
        const doctorUF = doctorSettings.uf || '';
        const doctorRoom = doctorSettings.room || '';
        
        // Captura elementos com segurança
        const elName = document.getElementById('presc-name');
        const elWeight = document.getElementById('presc-weight');
        const elAddress = document.getElementById('presc-address');
        const elDob = document.getElementById('presc-dob');

        // Captura os dados atuais do modal e INJETA a configuração global (institution)
        const pData = {
            name: elName ? elName.value : '',
            weight: elWeight ? elWeight.value : '',
            address: elAddress ? elAddress.value : '',
            birthdate: elDob && elDob.value 
                ? new Date(elDob.value).toLocaleDateString('pt-BR') 
                : '',
            items: this.items,
            // AQUI ESTÁ A MÁGICA: Passa os dados do Firestore para a View
            institution: this.institutionData 
        };

        if (typeof PrescriptionView !== 'undefined' && typeof PrescriptionView.getPrintHTML === 'function') {
            const html = PrescriptionView.getPrintHTML(pData, state.config,state.user, type);
            const printWindow = window.open('', '', 'height=800,width=1200');
            printWindow.document.write(html);
            printWindow.document.close();
            
            // Aguarda carregamento do CSS antes de imprimir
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

    // --- EVENTOS ---
    bindEvents() {
        const close = () => this.container.remove();
        
        this.container.querySelector('#btn-close-modal').onclick = close;
        this.container.querySelector('#btn-cancel').onclick = close;
        this.container.querySelector('#presc-modal-overlay').onclick = (e) => {
            if(e.target.id === 'presc-modal-overlay') close();
        };

        const btnHelp = this.container.querySelector('#btn-show-help');
        if (btnHelp) btnHelp.onclick = (e) => { e.preventDefault(); showFormulaHelp(); };

        this.container.querySelector('#btn-add-med').onclick = () => this.handleAddMedication();

        // Botão Imprimir
        this.container.querySelector('#btn-print').onclick = async () => {
            const tipo = await this.askPrescriptionType();
            if (tipo) this.printPrescription(tipo);
        };        
        
        this.container.querySelector('#btn-save-template').onclick = () => this.handleSaveTemplate();
        this.container.querySelector('#btn-load-template').onclick = () => this.handleLoadTemplate();
    }

    // Lógica de Adicionar Medicamento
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
            const contextData = this.prepareContext(weightVal, dobVal);
            
            let processedUsage = usage;
            let processedTotal = total;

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
            this.notify("Medicamento adicionado!");
            
            nameInput.value = ''; usageInput.value = ''; totalInput.value = '';
            nameInput.focus();
        } else {
            this.notify("Preencha nome e posologia", "error");
        }
    }

    // --- HANDLERS AUXILIARES ---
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
        w.oninput = calc; d.oninput = calc; u.onchange = calc;
        btn.onclick = () => {
            if(r.innerText !== "---") {
                const inp = this.container.querySelector('#input-med-usage');
                const txt = `Tomar ${r.innerText}`;
                inp.value = inp.value ? `${inp.value} - ${txt}` : txt;
                inp.focus();
            }
        };
    }
}