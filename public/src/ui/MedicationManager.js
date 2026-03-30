// src/ui/MedicationManager.js

import {
    addMedicationToCatalog,
    getMedicationCatalog,
    updateMedicationInCatalog,
    deleteMedicationFromCatalog
} from '../services/prescriptionService.js';
import { Toast } from './toast.js';
import { getDocs, query, where, limit } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getActiveCatalogRef } from '../services/catalogResolver.js';

export class MedicationManager {
    constructor() {
        this.medications = [];
        this.currentEditId = null;
        this.container = null;
        this.onClose = null; // Callback para sincronização com outros modais
        this.globalSearchMode = false;
        this.currentPage = 1;
        this.itemsPerPage = 10;
        this.filteredMeds = [];
    }

    async open() {
        this.renderBase();
        await this.loadMedications();
    }

    async loadMedications() {
        this.updateListUI([], true); 
        try {
            this.medications = await getMedicationCatalog();
            
            // Ordenação: Frequência (Decrescente) > Alfabética (Crescente)
            this.medications.sort((a, b) => {
                const countA = a.usageCount || 0;
                const countB = b.usageCount || 0;
                if (countA !== countB) return countB - countA;
                return a.name.localeCompare(b.name);
            });
            
            this.filteredMeds = [...this.medications];
            this.currentPage = 1;
            this.updateListUI(this.filteredMeds);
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
                                <h2 class="text-xl font-bold text-gray-800">Catálogo de Medicamentos</h2>
                                <p class="text-xs text-gray-500">Gestão de medicamentos, protocolos e correlações clínicas</p>
                            </div>
                        </div>
                        <button id="btn-close-manager" class="text-gray-400 hover:text-red-500 text-2xl font-bold transition">&times;</button>
                    </div>

                    <div class="flex-grow flex flex-col lg:flex-row overflow-hidden">
                        
                        <div class="w-full lg:w-5/12 bg-gray-50 border-r overflow-y-auto custom-scrollbar">
                            <div class="p-5">
                                <div class="flex justify-between items-center mb-4">
                                    <h3 id="form-title" class="font-bold text-gray-700 flex items-center gap-2"><span>➕</span> Novo Item</h3>
                                    <button type="button" id="btn-cancel-edit" class="hidden text-xs text-red-600 hover:bg-red-50 px-2 py-1 rounded border border-red-200">Cancelar</button>
                                </div>
                                
                                <form id="med-form" class="space-y-4">
                                    
                                    <div class="bg-white p-3 rounded border shadow-sm space-y-3">
                                        <div class="grid grid-cols-2 gap-3">
                                            <div class="col-span-2">
                                                <label class="label-sm">Nome de Exibição</label>
                                                <input type="text" id="m-name" class="input-std font-bold" placeholder="Ex: Amoxicilina 250mg/5mL" required>
                                            </div>
                                            <div>
                                                <label class="label-sm">Marca</label>
                                                <input type="text" id="m-brand" class="input-std" placeholder="Ex: Amoxil">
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

                                    <div class="bg-white p-3 rounded border shadow-sm border-l-4 border-l-green-500">
                                        <div class="flex justify-between items-center mb-2">
                                            <label class="label-sm text-green-800">Protocolos (Posologia + Total)</label>
                                            <button type="button" id="btn-add-protocol" class="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded font-bold hover:bg-green-200">+ Opção</button>
                                        </div>
                                        <div id="protocols-list" class="space-y-3"></div>
                                        <p class="text-[9px] text-gray-400 mt-2 text-right">O campo Total também aceita fórmulas (ex: <code>\${dias}</code> frascos)</p>
                                    </div>

                                    <button type="button" id="btn-toggle-advanced" class="w-full py-2 text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200 dashed flex justify-center items-center gap-2">
                                        <span>⚙️ Dados Clínicos & Ingredientes</span>
                                        <span id="arrow-advanced">▼</span>
                                    </button>

                                    <div id="advanced-section" class="hidden space-y-4 animate-fade-in">
                                        <div class="bg-white p-3 rounded border shadow-sm border-l-4 border-l-purple-500">
                                            <div class="flex justify-between items-center mb-2">
                                                <label class="label-sm text-purple-800">Composição (Substâncias)</label>
                                                <button type="button" id="btn-add-ingredient" class="text-[10px] bg-purple-100 text-purple-700 px-2 py-0.5 rounded font-bold hover:bg-purple-200">+ Substância</button>
                                            </div>
                                            <div id="ingredients-list" class="space-y-2"></div>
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
                                                    <label class="label-sm">Gestação</label>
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
                                            <div>
                                                <label class="label-sm">Indicações / Interações</label>
                                                <textarea id="m-indications" rows="2" class="input-std" placeholder="Resumo clínico..."></textarea>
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
                                <input type="text" id="search-meds" class="flex-1 bg-transparent outline-none text-sm" placeholder="Buscar por nome, marca ou substância...">
                                <button id="btn-toggle-global-search" title="Buscar no catálogo CMED global" class="text-lg text-gray-400 hover:text-blue-600 transition-colors" style="line-height:1">🌐</button>
                            </div>
                            <div class="flex-grow overflow-y-auto p-0 custom-scrollbar">
                                <table class="w-full text-sm text-left">
                                    <thead class="text-xs text-gray-700 uppercase bg-gray-100 sticky top-0 z-10">
                                        <tr>
                                            <th class="px-4 py-3">Medicamento</th>
                                            <th class="px-4 py-3 hidden sm:table-cell">Detalhes</th>
                                            <th class="px-4 py-3 text-center w-24">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody id="med-table-body" class="divide-y divide-gray-100"></tbody>
                                </table>
                                <div id="empty-state" class="hidden flex flex-col items-center justify-center h-40 text-gray-400">
                                    <p>Nenhum medicamento encontrado.</p>
                                </div>
                            </div>
                            <!-- Paginação -->
                            <div class="p-3 border-t bg-gray-50 flex items-center justify-between text-xs text-gray-600">
                                <div id="pagination-info">Mostrando 0 a 0 de 0</div>
                                <div class="flex gap-2">
                                    <button id="btn-prev-page" class="px-3 py-1 bg-white border rounded hover:bg-gray-100 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition">Anterior</button>
                                    <button id="btn-next-page" class="px-3 py-1 bg-white border rounded hover:bg-gray-100 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition">Próxima</button>
                                </div>
                            </div>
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
        
        if (!this.currentEditId) {
            this.addProtocolRow({ label: 'Padrão', text: '', total: '' });
        }
    }

    addProtocolRow(data = { label: '', text: '', total: '', count: 0 }) {
        const container = document.getElementById('protocols-list');
        const id = Date.now() + Math.random();
        const row = document.createElement('div');
        row.className = "bg-gray-50 p-2 rounded border border-gray-200 animate-fade-in protocol-row";
        row.id = `proto-row-${id}`;
        
        row.innerHTML = `
            <div class="flex justify-between items-center mb-1 gap-2">
                <input type="text" class="bg-transparent border-b border-gray-300 text-xs font-bold text-gray-700 w-2/5 focus:outline-none focus:border-green-500 proto-label" placeholder="Etiqueta" value="${data.label}">
                <input type="text" class="bg-white border border-gray-300 rounded px-2 py-0.5 text-[10px] text-gray-600 w-1/4 focus:outline-none focus:border-green-500 proto-total" placeholder="Total" value="${data.total || ''}">
                <div class="flex items-center gap-2">
                    <span class="text-[9px] text-gray-400">Usado: <span class="proto-count">${data.count || 0}</span>x</span>
                    <button type="button" onclick="document.getElementById('proto-row-${id}').remove()" class="text-red-400 hover:text-red-600 font-bold px-1">✕</button>
                </div>
            </div>
            <textarea class="w-full text-xs border rounded p-1 font-mono focus:ring-1 ring-green-200 outline-none proto-text" rows="2" placeholder="Fórmula...">${data.text}</textarea>
        `;
        container.appendChild(row);
    }

    getProtocolsFromUI() {
        const rows = document.querySelectorAll('.protocol-row');
        const protos = [];
        rows.forEach(row => {
            const label = row.querySelector('.proto-label').value.trim();
            const text = row.querySelector('.proto-text').value.trim();
            const total = row.querySelector('.proto-total').value.trim();
            const count = parseInt(row.querySelector('.proto-count').innerText) || 0;
            if (text) protos.push({ label: label || 'Geral', text, total, count });
        });
        return protos;
    }

    addIngredientRow(data = { name: '', conc: '', unit: 'mg/mL' }) {
        const container = document.getElementById('ingredients-list');
        const id = Date.now() + Math.random();
        const row = document.createElement('div');
        row.className = "flex gap-2 items-end animate-fade-in ingredient-row";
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
                    ${['mg', 'mg/mL', 'mg/g', 'g', 'mcg', 'UI', 'UI/mL', '%'].map(u => 
                        `<option value="${u}" ${data.unit === u ? 'selected' : ''}>${u}</option>`
                    ).join('')}
                </select>
            </div>
            <button type="button" onclick="document.getElementById('ing-row-${id}').remove()" class="text-red-500 hover:bg-red-50 p-1 rounded">✕</button>
        `;
        container.appendChild(row);
    }
    
    // CORREÇÃO: Recupera corretamente nome, concentração e unidade de cada ingrediente
    getIngredientsFromUI() {
        const rows = document.querySelectorAll('.ingredient-row');
        const ings = [];
        rows.forEach(row => {
            const name = row.querySelector('.ing-name').value.trim();
            const conc = row.querySelector('.ing-conc').value.trim();
            const unit = row.querySelector('.ing-unit').value;
            if (name) ings.push({ name, conc, unit });
        });
        return ings;
    }

    updateListUI(meds, isLoading = false) {
        const tbody = document.getElementById('med-table-body');
        const paginationInfo = document.getElementById('pagination-info');
        const btnPrev = document.getElementById('btn-prev-page');
        const btnNext = document.getElementById('btn-next-page');

        if (!tbody) return;
        
        if (isLoading) { 
            tbody.innerHTML = '<tr><td colspan="3" class="p-4 text-center">Carregando...</td></tr>'; 
            if (paginationInfo) paginationInfo.textContent = 'Carregando...';
            if (btnPrev) btnPrev.disabled = true;
            if (btnNext) btnNext.disabled = true;
            return; 
        }
        
        if (meds.length === 0) { 
            tbody.innerHTML = ''; 
            document.getElementById('empty-state').classList.remove('hidden'); 
            if (paginationInfo) paginationInfo.textContent = '0 resultados';
            if (btnPrev) btnPrev.disabled = true;
            if (btnNext) btnNext.disabled = true;
            return; 
        }
        
        document.getElementById('empty-state').classList.add('hidden');

        // Lógica de Paginação
        const totalItems = meds.length;
        const totalPages = Math.ceil(totalItems / this.itemsPerPage);
        if (this.currentPage > totalPages) this.currentPage = totalPages;
        if (this.currentPage < 1) this.currentPage = 1;

        const startIndex = (this.currentPage - 1) * this.itemsPerPage;
        const endIndex = Math.min(startIndex + this.itemsPerPage, totalItems);
        const paginatedMeds = meds.slice(startIndex, endIndex);

        if (paginationInfo) {
            paginationInfo.textContent = `Mostrando ${startIndex + 1} a ${endIndex} de ${totalItems} (${totalPages} págs)`;
        }
        if (btnPrev) btnPrev.disabled = this.currentPage === 1;
        if (btnNext) btnNext.disabled = this.currentPage === totalPages;

        tbody.innerHTML = paginatedMeds.map(m => {
            const protoCount = m.protocols ? m.protocols.length : (m.usage ? 1 : 0);
            return `
            <tr class="hover:bg-blue-50 transition border-b group">
                <td class="px-4 py-2 cursor-pointer" onclick="window._medMgrEdit('${m.id}')">
                    <div class="font-bold text-gray-800 text-sm">${m.name}</div>
                    <div class="text-[10px] text-gray-500 flex gap-2">
                        <span>${m.brandName || ''}</span>
                        ${m.manufacturer ? `<span class="text-gray-400">• ${m.manufacturer}</span>` : ''}
                    </div>
                </td>
                <td class="px-4 py-2 text-xs text-gray-600 align-middle">
                    ${protoCount > 0 
                        ? `<span class="bg-green-100 text-green-800 px-2 py-0.5 rounded-full font-bold border border-green-200 shadow-sm">${protoCount} opções</span>` 
                        : '<span class="text-gray-300">-</span>'}
                </td>
                <td class="px-4 py-2 text-center align-middle w-24">
                    <div class="flex justify-center gap-1 opacity-60 group-hover:opacity-100 transition">
                        <button onclick="window._medMgrEdit('${m.id}')" class="p-1.5 text-blue-600 hover:bg-blue-100 rounded" title="Editar">✏️</button>
                        <button onclick="window._medMgrDel('${m.id}')" class="p-1.5 text-red-600 hover:bg-red-100 rounded" title="Excluir">🗑️</button>
                    </div>
                </td>
            </tr>`;
        }).join('');
        
        window._medMgrEdit = (id) => this.startEdit(id);
        window._medMgrDel = (id) => this.deleteMed(id);
    }

    bindEvents() {
        // CORREÇÃO: Adicionada chamada ao callback onClose para sincronizar com o PrescriptionModal
        const close = () => { 
            if (this.onClose) this.onClose(); 
            this.container.remove(); 
            delete window._medMgrEdit; 
            delete window._medMgrDel; 
        };
        
        document.getElementById('btn-close-manager').onclick = close;
        document.getElementById('med-manager-overlay').onclick = (e) => { if (e.target.id === 'med-manager-overlay') close(); };
        document.getElementById('btn-cancel-edit').onclick = () => { this.resetForm(); };

        document.getElementById('btn-add-protocol').onclick = () => this.addProtocolRow();
        document.getElementById('btn-add-ingredient').onclick = () => this.addIngredientRow();
        
        document.getElementById('btn-toggle-advanced').onclick = () => {
            document.getElementById('advanced-section').classList.toggle('hidden');
        };

        const btnPrev = document.getElementById('btn-prev-page');
        const btnNext = document.getElementById('btn-next-page');

        if (btnPrev) {
            btnPrev.onclick = () => {
                if (this.currentPage > 1) {
                    this.currentPage--;
                    this.updateListUI(this.filteredMeds);
                }
            };
        }

        if (btnNext) {
            btnNext.onclick = () => {
                const maxPage = Math.ceil(this.filteredMeds.length / this.itemsPerPage);
                if (this.currentPage < maxPage) {
                    this.currentPage++;
                    this.updateListUI(this.filteredMeds);
                }
            };
        }

        document.getElementById('med-form').onsubmit = async (e) => { e.preventDefault(); await this.handleSubmit(); };
        
        const btnGlobal = document.getElementById('btn-toggle-global-search');
        if (btnGlobal) {
            btnGlobal.onclick = () => {
                this.globalSearchMode = !this.globalSearchMode;
                btnGlobal.style.color = this.globalSearchMode ? '#4f46e5' : '';
                document.getElementById('search-meds').placeholder = this.globalSearchMode
                    ? 'Buscar no catálogo CMED global...'
                    : 'Buscar por nome, marca ou substância...';
                document.getElementById('search-meds').value = '';
                
                this.currentPage = 1;
                this.filteredMeds = [...this.medications];
                this.updateListUI(this.globalSearchMode ? [] : this.filteredMeds);
            };
        }

        document.getElementById('search-meds').oninput = async (e) => {
            const term = e.target.value;
            if (this.globalSearchMode) {
                if (term.length < 3) { 
                    this.currentPage = 1;
                    this.filteredMeds = [];
                    this.updateListUI(this.filteredMeds); 
                    return; 
                }
                await this._globalSearch(term);
            } else {
                const tl = term.toLowerCase();
                this.filteredMeds = this.medications.filter(m =>
                    m.name.toLowerCase().includes(tl) ||
                    (m.brandName && m.brandName.toLowerCase().includes(tl)) ||
                    (m.ingredients && m.ingredients.some(i => i.name.toLowerCase().includes(tl)))
                );
                this.currentPage = 1;
                this.updateListUI(this.filteredMeds);
            }
        };
    }

    async handleSubmit() {
        const name = document.getElementById('m-name').value;
        const brandName = document.getElementById('m-brand').value;
        const manufacturer = document.getElementById('m-manufacturer').value;
        const presentation = document.getElementById('m-presentation').value;
        const volume = document.getElementById('m-volume').value;
        
        const protocols = this.getProtocolsFromUI();
        const ingredients = this.getIngredientsFromUI();

        const clinical = {
            stdDose: document.getElementById('m-std-dose').value,
            maxDose: document.getElementById('m-max-dose').value,
            pregnancy: document.getElementById('m-pregnancy').value,
            type: document.getElementById('m-rx-type').value,
            indications: document.getElementById('m-indications').value
        };

        if (!name) return Toast.info("Preencha o nome.");
        if (protocols.length === 0) return Toast.info("Adicione pelo menos uma posologia.");

        const btn = document.getElementById('btn-save-med');
        btn.disabled = true; btn.innerText = "Salvando...";

        const data = { name, brandName, manufacturer, presentation, volume, protocols, ingredients, clinical };

        try {
            if (this.currentEditId) {
                await updateMedicationInCatalog(this.currentEditId, data);
                Toast.success("Atualizado!");
                const idx = this.medications.findIndex(m => m.id === this.currentEditId);
                if (idx !== -1) this.medications[idx] = { ...this.medications[idx], ...data };
            } else {
                const docRef = await addMedicationToCatalog(data);
                Toast.success("Criado!");
                this.medications.push({ id: docRef.id, ...data, usageCount: 0 });
            }
            
            this.medications.sort((a, b) => {
                const countA = a.usageCount || 0;
                const countB = b.usageCount || 0;
                if (countA !== countB) return countB - countA;
                return a.name.localeCompare(b.name);
            });
            
            // Re-aplicar o filtro de busca ao salvar
            const term = document.getElementById('search-meds').value.trim().toLowerCase();
            this.filteredMeds = term ? this.medications.filter(m =>
                m.name.toLowerCase().includes(term) ||
                (m.brandName && m.brandName.toLowerCase().includes(term)) ||
                (m.ingredients && m.ingredients.some(i => i.name.toLowerCase().includes(term)))
            ) : [...this.medications];

            this.updateListUI(this.filteredMeds);
            this.resetForm();
        } catch (error) { console.error(error); Toast.error("Erro ao salvar."); } 
        finally { btn.disabled = false; btn.innerText = "Salvar Medicamento"; }
    }

    startEdit(id) {
        const med = this.medications.find(m => m.id === id);
        if (!med) return;
        this.currentEditId = id;

        document.getElementById('m-name').value = med.name || '';
        document.getElementById('m-brand').value = med.brandName || '';
        document.getElementById('m-manufacturer').value = med.manufacturer || '';
        document.getElementById('m-presentation').value = med.presentation || '';
        document.getElementById('m-volume').value = med.volume || '';
        
        document.getElementById('protocols-list').innerHTML = '';
        if (med.protocols && med.protocols.length > 0) {
            med.protocols.forEach(p => this.addProtocolRow(p));
        } else if (med.usage) {
            this.addProtocolRow({ label: 'Padrão', text: med.usage, total: '', count: med.usageCount || 0 });
        } else {
            this.addProtocolRow();
        }

        document.getElementById('ingredients-list').innerHTML = '';
        if (med.ingredients) med.ingredients.forEach(i => this.addIngredientRow(i));

        if (med.clinical) {
            document.getElementById('m-std-dose').value = med.clinical.stdDose || '';
            document.getElementById('m-max-dose').value = med.clinical.maxDose || '';
            document.getElementById('m-pregnancy').value = med.clinical.pregnancy || '';
            document.getElementById('m-rx-type').value = med.clinical.type || 'comum';
            document.getElementById('m-indications').value = med.clinical.indications || '';
        }

        document.getElementById('form-title').innerHTML = `<span>✏️</span> Editando`;
        document.getElementById('btn-cancel-edit').classList.remove('hidden');
        document.getElementById('advanced-section').classList.remove('hidden');
        
        this.container.querySelector('.overflow-y-auto').scrollTop = 0;
        document.getElementById('m-name').focus();
    }

    async deleteMed(id) {
        const isConfirmed = await RegexUI.danger('Excluir Medicamento', 'Tem certeza que deseja excluir este medicamento do catálogo?', { confirmText: 'Sim, excluir' });
        if (!isConfirmed) return;
        await deleteMedicationFromCatalog(id);
        
        this.medications = this.medications.filter(m => m.id !== id);
        this.filteredMeds = this.filteredMeds.filter(m => m.id !== id);
        
        this.updateListUI(this.filteredMeds);
        if (this.currentEditId === id) this.resetForm();
    }

    resetForm() {
        this.currentEditId = null;
        document.getElementById('med-form').reset();
        document.getElementById('protocols-list').innerHTML = '';
        this.addProtocolRow();
        document.getElementById('ingredients-list').innerHTML = '';
        document.getElementById('form-title').innerHTML = `<span>➕</span> Novo Item`;
        document.getElementById('btn-cancel-edit').classList.add('hidden');
        document.getElementById('advanced-section').classList.add('hidden');
    }

    async _globalSearch(term) {
        const tbody = document.getElementById('med-table-body');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="3" class="p-4 text-center text-xs text-gray-400">Buscando no catálogo global...</td></tr>';
        document.getElementById('empty-state').classList.add('hidden');
        try {
            const catalogRef = await getActiveCatalogRef();
            const normalized = term.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
            const words = term.split(/\s+/)
                .map(w => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''))
                .filter(w => w.length >= 3);
            const searchWord = words[0] || normalized;
            if (!searchWord) { tbody.innerHTML = ''; return; }
            const q = query(catalogRef, where('search_terms', 'array-contains', searchWord), limit(15));
            const snap = await getDocs(q);
            let docs = snap.docs;
            if (words.length > 1) {
                docs = docs.filter(d => {
                    const v = d.data();
                    const text = `${v.name || ''} ${v.trade_name || ''} ${v.presentation || ''}`.toLowerCase();
                    return words.every(w => text.includes(w));
                });
            }
            if (!docs.length) {
                tbody.innerHTML = '<tr><td colspan="3" class="p-4 text-center text-xs text-gray-400">Nenhum resultado encontrado no catálogo global.</td></tr>';
                if (document.getElementById('pagination-info')) document.getElementById('pagination-info').textContent = 'Catálogo Global (0 resultados)';
                return;
            }
            if (document.getElementById('pagination-info')) document.getElementById('pagination-info').textContent = `Catálogo Global (1 - ${docs.length})`;
            if (document.getElementById('btn-prev-page')) document.getElementById('btn-prev-page').disabled = true;
            if (document.getElementById('btn-next-page')) document.getElementById('btn-next-page').disabled = true;

            tbody.innerHTML = docs.map(d => {
                const v = d.data();
                const displayName = v.trade_name || v.name || d.id;
                const sub = [v.name, v.presentation].filter(Boolean).join(' · ');
                const mfr = v.manufacturer || '';
                return `<tr class="hover:bg-blue-50 transition border-b cursor-pointer" onclick="window._medMgrGlobalSelect(${JSON.stringify(JSON.stringify(v))})">
                    <td class="px-4 py-2">
                        <div class="font-bold text-gray-800 text-sm">${displayName}</div>
                        <div class="text-[10px] text-gray-500">${sub}</div>
                    </td>
                    <td class="px-4 py-2 text-xs text-blue-500 align-middle">🌐 Global</td>
                    <td class="px-4 py-2 text-xs text-gray-400 align-middle">${mfr}</td>
                </tr>`;
            }).join('');
            window._medMgrGlobalSelect = (jsonStr) => {
                const v = JSON.parse(jsonStr);
                const nameEl = document.getElementById('m-name');
                const brandEl = document.getElementById('m-brand');
                const mfrEl = document.getElementById('m-manufacturer');
                const presEl = document.getElementById('m-presentation');
                const volEl = document.getElementById('m-volume');
                if (nameEl) nameEl.value = v.trade_name || v.name || '';
                if (brandEl) brandEl.value = v.trade_name || '';
                if (mfrEl) mfrEl.value = v.manufacturer || '';
                if (presEl) presEl.value = v.presentation || '';
                if (volEl) volEl.value = v.concentration || '';
                // Switch off global mode and show form
                const btnGlobal = document.getElementById('btn-toggle-global-search');
                if (btnGlobal) { this.globalSearchMode = false; btnGlobal.style.color = ''; }
                document.getElementById('search-meds').placeholder = 'Buscar por nome, marca ou substância...';
                document.getElementById('search-meds').value = '';
                this.updateListUI(this.medications);
                document.getElementById('m-name').focus();
            };
        } catch (err) {
            console.error('[MedManager] Global search error:', err);
            tbody.innerHTML = '<tr><td colspan="3" class="p-4 text-center text-xs text-red-400">Erro ao buscar no catálogo global.</td></tr>';
        }
    }
}