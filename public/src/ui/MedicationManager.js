// src/ui/MedicationManager.js

import { 
    addMedicationToCatalog, 
    getMedicationCatalog, 
    updateMedicationInCatalog, 
    deleteMedicationFromCatalog 
} from '../services/prescriptionService.js';
import { Toast } from './toast.js';

export class MedicationManager {
    constructor() {
        this.medications = [];
        this.currentEditId = null;
        this.container = null;
        // Estado local para controle da UI de ingredientes
        this.ingredients = []; 
    }

    async open() {
        this.renderBase();
        await this.loadMedications();
    }

    async loadMedications() {
        this.updateListUI([], true); 
        try {
            this.medications = await getMedicationCatalog();
            // Ordenação: Frequência > Alfabética
            this.medications.sort((a, b) => {
                const countA = a.usageCount || 0;
                const countB = b.usageCount || 0;
                if (countA !== countB) return countB - countA;
                return a.name.localeCompare(b.name);
            });
            this.updateListUI(this.medications);
        } catch (error) {
            console.error(error);
            Toast.error("Erro ao carregar catálogo.");
            this.updateListUI([]);
        }
    }

    renderBase() {
        if (document.getElementById('med-manager-overlay')) {
            document.getElementById('med-manager-overlay').remove();
        }

        const html = `
            <div id="med-manager-overlay" class="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-[70] backdrop-blur-sm animate-fade-in">
                <div class="bg-white w-11/12 max-w-6xl h-[90vh] rounded-xl shadow-2xl flex flex-col">
                    
                    <div class="flex-none flex justify-between items-center p-4 border-b bg-gray-50 rounded-t-xl">
                        <div class="flex items-center gap-3">
                            <span class="text-2xl">💊</span>
                            <div>
                                <h2 class="text-xl font-bold text-gray-800">Farmácia & Terapêutica</h2>
                                <p class="text-xs text-gray-500">Gestão completa de medicamentos e protocolos</p>
                            </div>
                        </div>
                        <button id="btn-close-manager" class="text-gray-400 hover:text-red-500 text-2xl font-bold transition">&times;</button>
                    </div>

                    <div class="flex-grow flex flex-col lg:flex-row overflow-hidden">
                        
                        <div class="w-full lg:w-5/12 bg-gray-50 border-r overflow-y-auto custom-scrollbar">
                            <div class="p-5">
                                <div class="flex justify-between items-center mb-4">
                                    <h3 id="form-title" class="font-bold text-gray-700 flex items-center gap-2"><span>➕</span> Novo Item</h3>
                                    <button type="button" id="btn-cancel-edit" class="hidden text-xs text-red-600 hover:bg-red-50 px-2 py-1 rounded border border-red-200">Cancelar Edição</button>
                                </div>
                                
                                <form id="med-form" class="space-y-4">
                                    
                                    <div class="bg-white p-3 rounded border shadow-sm space-y-3">
                                        <div class="grid grid-cols-2 gap-3">
                                            <div class="col-span-2">
                                                <label class="label-sm">Nome de Exibição (Busca)</label>
                                                <input type="text" id="m-name" class="input-std font-bold" placeholder="Ex: Atak Clav 400+57mg" required>
                                            </div>
                                            <div>
                                                <label class="label-sm">Nome Comercial</label>
                                                <input type="text" id="m-brand" class="input-std" placeholder="Ex: Atak Clav">
                                            </div>
                                            <div>
                                                <label class="label-sm">Fabricante</label>
                                                <input type="text" id="m-manufacturer" class="input-std" placeholder="Ex: Momenta">
                                            </div>
                                            <div>
                                                <label class="label-sm">Apresentação</label>
                                                <input type="text" id="m-presentation" class="input-std" placeholder="Ex: Susp. Oral">
                                            </div>
                                            <div>
                                                <label class="label-sm">Volume/Qtd</label>
                                                <input type="text" id="m-volume" class="input-std" placeholder="Ex: 70mL">
                                            </div>
                                        </div>
                                    </div>

                                    <div class="bg-white p-3 rounded border shadow-sm">
                                        <label class="label-sm text-blue-800">Posologia Padrão (Texto/Fórmula)</label>
                                        <textarea id="m-usage" rows="2" class="input-std font-mono text-sm bg-blue-50" placeholder="Ex: Tomar \${teto(peso * 0.25)}ml de 12/12h..."></textarea>
                                        <p class="text-[10px] text-gray-400 mt-1 text-right">Use <code>\${peso}</code> para automação simples</p>
                                    </div>

                                    <button type="button" id="btn-toggle-advanced" class="w-full py-2 text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200 dashed flex justify-center items-center gap-2">
                                        <span>⚙️ Mostrar Dados Farmacológicos Avançados</span>
                                        <span id="arrow-advanced">▼</span>
                                    </button>

                                    <div id="advanced-section" class="hidden space-y-4 animate-fade-in">
                                        
                                        <div class="bg-white p-3 rounded border shadow-sm border-l-4 border-l-purple-500">
                                            <div class="flex justify-between items-center mb-2">
                                                <label class="label-sm text-purple-800">Composição (Substâncias)</label>
                                                <button type="button" id="btn-add-ingredient" class="text-[10px] bg-purple-100 text-purple-700 px-2 py-0.5 rounded font-bold hover:bg-purple-200">+ Substância</button>
                                            </div>
                                            <div id="ingredients-list" class="space-y-2">
                                                </div>
                                        </div>

                                        <div class="bg-white p-3 rounded border shadow-sm">
                                            <h4 class="text-xs font-bold text-gray-500 uppercase mb-2 border-b pb-1">Parâmetros Clínicos</h4>
                                            
                                            <div class="grid grid-cols-2 gap-3 mb-3">
                                                <div>
                                                    <label class="label-sm">Dose Padrão (mg/kg)</label>
                                                    <input type="number" id="m-std-dose" class="input-std" placeholder="Ex: 50">
                                                </div>
                                                <div>
                                                    <label class="label-sm">Dose Máx (mg/dia)</label>
                                                    <input type="number" id="m-max-dose" class="input-std" placeholder="Ex: 2000">
                                                </div>
                                                <div>
                                                    <label class="label-sm">Gestação (Categoria)</label>
                                                    <select id="m-pregnancy" class="input-std">
                                                        <option value="">-</option>
                                                        <option value="A">A</option><option value="B">B</option>
                                                        <option value="C">C</option><option value="D">D</option><option value="X">X</option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <label class="label-sm">Tipo Receita</label>
                                                    <select id="m-rx-type" class="input-std">
                                                        <option value="comum">Simples</option>
                                                        <option value="especial">Controle Esp.</option>
                                                    </select>
                                                </div>
                                            </div>

                                            <div class="space-y-2">
                                                <div>
                                                    <label class="label-sm">Indicações / Interações</label>
                                                    <textarea id="m-indications" rows="2" class="input-std" placeholder="Resumo clínico..."></textarea>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div class="pt-2 sticky bottom-0 bg-gray-50 pb-2 border-t mt-4">
                                        <button type="submit" id="btn-save-med" class="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-4 rounded shadow transition text-sm">Salvar Medicamento</button>
                                    </div>
                                </form>
                            </div>
                        </div>

                        <div class="w-full lg:w-7/12 flex flex-col bg-white">
                            <div class="p-3 border-b flex items-center gap-2 bg-gray-50">
                                <span class="text-gray-400">🔍</span>
                                <input type="text" id="search-meds" class="w-full bg-transparent outline-none text-sm" placeholder="Buscar por nome, substância ou laboratório...">
                            </div>

                            <div class="flex-grow overflow-y-auto p-0 custom-scrollbar">
                                <table class="w-full text-sm text-left">
                                    <thead class="text-xs text-gray-700 uppercase bg-gray-100 sticky top-0 z-10">
                                        <tr>
                                            <th class="px-4 py-3">Medicamento</th>
                                            <th class="px-4 py-3 hidden sm:table-cell">Composição</th>
                                            <th class="px-4 py-3 text-center w-16">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody id="med-table-body" class="divide-y divide-gray-100"></tbody>
                                </table>
                                <div id="empty-state" class="hidden flex flex-col items-center justify-center h-40 text-gray-400">
                                    <span class="text-2xl mb-2">💊</span>
                                    <p>Nenhum medicamento encontrado.</p>
                                </div>
                            </div>
                            <div class="p-2 border-t text-[10px] text-gray-400 text-center" id="total-meds-count">...</div>
                        </div>
                    </div>
                </div>
            </div>

            <style>
                .label-sm { display: block; font-size: 10px; font-weight: 700; color: #4b5563; margin-bottom: 2px; text-transform: uppercase; }
                .input-std { width: 100%; border: 1px solid #d1d5db; border-radius: 4px; padding: 6px; font-size: 13px; outline: none; transition: border 0.2s; }
                .input-std:focus { border-color: #3b82f6; ring: 1px; }
            </style>
        `;

        this.container = document.createElement('div');
        this.container.innerHTML = html;
        document.body.appendChild(this.container);
        this.bindEvents();
    }

    // --- LÓGICA DE INGREDIENTES DINÂMICOS ---
    addIngredientRow(data = { name: '', conc: '', unit: 'mg/mL' }) {
        const container = document.getElementById('ingredients-list');
        const id = Date.now() + Math.random(); // ID temporário para o DOM
        
        const row = document.createElement('div');
        row.className = "flex gap-2 items-end animate-fade-in";
        row.id = `ing-row-${id}`;
        
        row.innerHTML = `
            <div class="flex-grow">
                <input type="text" class="input-std ing-name" placeholder="Substância" value="${data.name}">
            </div>
            <div class="w-20">
                <input type="text" class="input-std ing-conc" placeholder="Conc." value="${data.conc}">
            </div>
            <div class="w-20">
                <select class="input-std ing-unit">
                    <option value="mg/mL" ${data.unit === 'mg/mL' ? 'selected' : ''}>mg/mL</option>
                    <option value="mg" ${data.unit === 'mg' ? 'selected' : ''}>mg</option>
                    <option value="UI" ${data.unit === 'UI' ? 'selected' : ''}>UI</option>
                    <option value="g" ${data.unit === 'g' ? 'selected' : ''}>g</option>
                </select>
            </div>
            <button type="button" onclick="document.getElementById('ing-row-${id}').remove()" class="text-red-500 hover:bg-red-50 p-1 rounded">✕</button>
        `;
        container.appendChild(row);
    }

    getIngredientsFromUI() {
        const rows = document.querySelectorAll('#ingredients-list > div');
        const ings = [];
        rows.forEach(row => {
            const name = row.querySelector('.ing-name').value.trim();
            const conc = row.querySelector('.ing-conc').value.trim();
            const unit = row.querySelector('.ing-unit').value;
            if (name) ings.push({ name, conc, unit });
        });
        return ings;
    }

    // --- RENDERIZAÇÃO DA LISTA ---
    updateListUI(meds, isLoading = false) {
        const tbody = document.getElementById('med-table-body');
        const emptyState = document.getElementById('empty-state');
        const countLabel = document.getElementById('total-meds-count');

        if (!tbody) return;
        if (isLoading) { tbody.innerHTML = '<tr><td colspan="3" class="p-4 text-center">Carregando...</td></tr>'; return; }
        if (meds.length === 0) { tbody.innerHTML = ''; emptyState.classList.remove('hidden'); return; }

        emptyState.classList.add('hidden');
        countLabel.innerText = `${meds.length} itens no catálogo`;

        tbody.innerHTML = meds.map(m => {
            // Formata composição para exibição (ex: "Amoxicilina + Clavulanato")
            let compDisplay = '-';
            if (m.ingredients && m.ingredients.length > 0) {
                compDisplay = m.ingredients.map(i => `<span class="bg-gray-100 px-1 rounded text-xs border">${i.name}</span>`).join(' + ');
            } else if (m.concentration) {
                compDisplay = m.concentration; // Fallback antigo
            }

            return `
            <tr class="hover:bg-blue-50 transition group border-b last:border-0">
                <td class="px-4 py-2 cursor-pointer" onclick="window._medMgrEdit('${m.id}')">
                    <div class="font-bold text-gray-800 text-sm">${m.name}</div>
                    <div class="text-[10px] text-gray-500 flex gap-2">
                        <span>${m.brandName || ''}</span>
                        <span>${m.manufacturer ? '• ' + m.manufacturer : ''}</span>
                    </div>
                </td>
                <td class="px-4 py-2 hidden sm:table-cell text-xs text-gray-600 align-middle">
                    ${compDisplay}
                </td>
                <td class="px-4 py-2 text-center align-middle">
                    <div class="flex justify-center gap-1 opacity-60 group-hover:opacity-100 transition">
                        <button onclick="window._medMgrDel('${m.id}')" class="text-red-500 hover:bg-red-100 p-1 rounded" title="Excluir">🗑️</button>
                    </div>
                </td>
            </tr>
        `}).join('');

        window._medMgrEdit = (id) => this.startEdit(id);
        window._medMgrDel = (id) => this.deleteMed(id);
    }

    // --- EVENTOS E CONTROLE ---
    bindEvents() {
        const close = () => { this.container.remove(); delete window._medMgrEdit; delete window._medMgrDel; };
        document.getElementById('btn-close-manager').onclick = close;
        document.getElementById('med-manager-overlay').onclick = (e) => { if (e.target.id === 'med-manager-overlay') close(); };
        
        // Toggle Avançado
        const advSection = document.getElementById('advanced-section');
        const btnAdv = document.getElementById('btn-toggle-advanced');
        btnAdv.onclick = () => {
            advSection.classList.toggle('hidden');
            const isHidden = advSection.classList.contains('hidden');
            btnAdv.innerHTML = isHidden 
                ? `<span>⚙️ Mostrar Dados Farmacológicos Avançados</span> <span>▼</span>`
                : `<span>⚙️ Ocultar Dados Avançados</span> <span>▲</span>`;
        };

        // Adicionar Ingrediente
        document.getElementById('btn-add-ingredient').onclick = () => this.addIngredientRow();

        // Submit
        document.getElementById('med-form').onsubmit = async (e) => { e.preventDefault(); await this.handleSubmit(); };
        document.getElementById('btn-cancel-edit').onclick = () => this.resetForm();

        // Busca
        document.getElementById('search-meds').oninput = (e) => {
            const term = e.target.value.toLowerCase();
            const filtered = this.medications.filter(m => 
                m.name.toLowerCase().includes(term) || 
                (m.brandName && m.brandName.toLowerCase().includes(term)) ||
                (m.ingredients && m.ingredients.some(i => i.name.toLowerCase().includes(term)))
            );
            this.updateListUI(filtered);
        };
    }

    async handleSubmit() {
        // Coleta de Dados Básicos
        const name = document.getElementById('m-name').value;
        const brandName = document.getElementById('m-brand').value;
        const manufacturer = document.getElementById('m-manufacturer').value;
        const presentation = document.getElementById('m-presentation').value;
        const volume = document.getElementById('m-volume').value;
        const usage = document.getElementById('m-usage').value;

        // Coleta de Dados Avançados
        const ingredients = this.getIngredientsFromUI();
        const clinical = {
            stdDose: document.getElementById('m-std-dose').value,
            maxDose: document.getElementById('m-max-dose').value,
            pregnancy: document.getElementById('m-pregnancy').value,
            type: document.getElementById('m-rx-type').value,
            indications: document.getElementById('m-indications').value
        };

        if (!name) return Toast.info("Preencha o nome de exibição.");
        
        const btn = document.getElementById('btn-save-med');
        btn.disabled = true; btn.innerText = "Salvando...";

        const data = { 
            name, brandName, manufacturer, presentation, volume, usage,
            ingredients, clinical 
        };

        try {
            if (this.currentEditId) {
                await updateMedicationInCatalog(this.currentEditId, data);
                Toast.success("Atualizado!");
                // Update local
                const idx = this.medications.findIndex(m => m.id === this.currentEditId);
                if (idx !== -1) this.medications[idx] = { ...this.medications[idx], ...data };
            } else {
                const docRef = await addMedicationToCatalog(data);
                Toast.success("Adicionado!");
                this.medications.push({ id: docRef.id, ...data, usageCount: 0 });
            }
            
            // Reordena
            this.medications.sort((a, b) => a.name.localeCompare(b.name));
            this.updateListUI(this.medications);
            this.resetForm();
        } catch (error) { console.error(error); Toast.error("Erro ao salvar."); } 
        finally { btn.disabled = false; btn.innerText = "Salvar Medicamento"; }
    }

    startEdit(id) {
        const med = this.medications.find(m => m.id === id);
        if (!med) return;
        this.currentEditId = id;

        // Preenche Básicos
        document.getElementById('m-name').value = med.name || '';
        document.getElementById('m-brand').value = med.brandName || '';
        document.getElementById('m-manufacturer').value = med.manufacturer || '';
        document.getElementById('m-presentation').value = med.presentation || '';
        document.getElementById('m-volume').value = med.volume || '';
        document.getElementById('m-usage').value = med.usage || '';

        // Preenche Avançados
        document.getElementById('ingredients-list').innerHTML = ''; // Limpa lista anterior
        if (med.ingredients && med.ingredients.length > 0) {
            med.ingredients.forEach(ing => this.addIngredientRow(ing));
        } else {
            // Tenta compatibilidade com dados antigos
            if (med.concentration) this.addIngredientRow({ name: 'Principal', conc: med.concentration, unit: '' });
        }

        if (med.clinical) {
            document.getElementById('m-std-dose').value = med.clinical.stdDose || '';
            document.getElementById('m-max-dose').value = med.clinical.maxDose || '';
            document.getElementById('m-pregnancy').value = med.clinical.pregnancy || '';
            document.getElementById('m-rx-type').value = med.clinical.type || 'comum';
            document.getElementById('m-indications').value = med.clinical.indications || '';
        }

        // UI Mode Edit
        document.getElementById('form-title').innerHTML = `<span>✏️</span> Editando Item`;
        document.getElementById('btn-cancel-edit').classList.remove('hidden');
        document.getElementById('advanced-section').classList.remove('hidden'); // Abre auto ao editar
        
        // Foca
        document.getElementById('m-name').focus();
    }

    async deleteMed(id) {
        if (!confirm("Excluir item?")) return;
        try {
            await deleteMedicationFromCatalog(id);
            this.medications = this.medications.filter(m => m.id !== id);
            this.updateListUI(this.medications);
            if (this.currentEditId === id) this.resetForm();
            Toast.success("Excluído.");
        } catch(e) { console.error(e); }
    }

    resetForm() {
        this.currentEditId = null;
        document.getElementById('med-form').reset();
        document.getElementById('ingredients-list').innerHTML = '';
        document.getElementById('form-title').innerHTML = `<span>➕</span> Novo Item`;
        document.getElementById('btn-cancel-edit').classList.add('hidden');
        document.getElementById('advanced-section').classList.add('hidden');
    }
}