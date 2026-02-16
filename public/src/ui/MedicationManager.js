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
    }

    async open() {
        this.renderBase();
        await this.loadMedications();
    }

    async loadMedications() {
        this.updateListUI([], true); 
        try {
            this.medications = await getMedicationCatalog();
            
            // --- ATUALIZAÇÃO: Ordenação por Frequência ---
            this.medications.sort((a, b) => {
                const countA = a.usageCount || 0;
                const countB = b.usageCount || 0;
                
                // 1. Quem tem mais uso fica em cima (Decrescente)
                if (countA !== countB) return countB - countA;
                
                // 2. Empate? Ordem alfabética (Crescente)
                return a.name.localeCompare(b.name);
            });
            // ---------------------------------------------

            this.updateListUI(this.medications);
        } catch (error) {
            console.error(error);
            Toast.error("Erro ao carregar medicamentos.");
            this.updateListUI([]);
        }
    }

    renderBase() {
        if (document.getElementById('med-manager-overlay')) {
            document.getElementById('med-manager-overlay').remove();
        }

        const html = `
            <div id="med-manager-overlay" class="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-[70] backdrop-blur-sm animate-fade-in">
                <div class="bg-white w-11/12 max-w-4xl h-[85vh] rounded-xl shadow-2xl flex flex-col">
                    
                    <div class="flex-none flex justify-between items-center p-4 border-b bg-gray-50 rounded-t-xl">
                        <div class="flex items-center gap-3">
                            <span class="text-2xl">💊</span>
                            <div>
                                <h2 class="text-xl font-bold text-gray-800">Catálogo de Medicamentos</h2>
                                <p class="text-xs text-gray-500">Gerencie e edite seus medicamentos favoritos</p>
                            </div>
                        </div>
                        <button id="btn-close-manager" class="text-gray-400 hover:text-red-500 text-2xl font-bold transition">&times;</button>
                    </div>

                    <div class="flex-grow flex flex-col md:flex-row overflow-hidden">
                        
                        <div class="w-full md:w-1/3 bg-gray-50 p-4 border-r overflow-y-auto">
                            <h3 id="form-title" class="font-bold text-gray-700 mb-4 flex items-center gap-2"><span>➕</span> Novo Medicamento</h3>
                            
                            <form id="med-form" class="space-y-3">
                                <div>
                                    <label class="block text-xs font-bold text-gray-600 mb-1">Nome Comercial / Genérico</label>
                                    <input type="text" id="m-name" class="w-full border rounded p-2 focus:ring-2 ring-blue-200 outline-none" placeholder="Ex: Amoxicilina" required>
                                </div>

                                <div>
                                    <label class="block text-xs font-bold text-gray-600 mb-1">Concentração / Apresentação</label>
                                    <input type="text" id="m-concentration" class="w-full border rounded p-2 focus:ring-2 ring-blue-200 outline-none" placeholder="Ex: 250mg/5ml Susp.">
                                </div>

                                <div>
                                    <label class="block text-xs font-bold text-gray-600 mb-1">Posologia Padrão <span class="font-normal text-gray-400 text-[10px]">(Aceita fórmulas)</span></label>
                                    <textarea id="m-usage" rows="3" class="w-full border rounded p-2 focus:ring-2 ring-blue-200 outline-none text-sm font-mono" placeholder="Ex: Tomar 5ml de 8/8h..."></textarea>
                                </div>
                                
                                <div class="pt-2 flex gap-2">
                                    <button type="submit" id="btn-save-med" class="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded shadow transition">Salvar</button>
                                    <button type="button" id="btn-cancel-edit" class="hidden px-3 py-2 text-gray-600 hover:bg-gray-200 rounded font-medium">Cancelar</button>
                                </div>
                            </form>

                            <div class="mt-6 p-3 bg-blue-100 rounded text-xs text-blue-800 border border-blue-200">
                                <strong>Dica:</strong> Use as variáveis <code>\${peso}</code> ou <code>\${anos}</code> na posologia para cálculo automático.
                            </div>
                        </div>

                        <div class="w-full md:w-2/3 flex flex-col bg-white">
                            
                            <div class="p-3 border-b flex items-center gap-2">
                                <span class="text-gray-400">🔍</span>
                                <input type="text" id="search-meds" class="w-full outline-none text-sm" placeholder="Buscar medicamento...">
                            </div>

                            <div class="flex-grow overflow-y-auto p-0">
                                <table class="w-full text-sm text-left">
                                    <thead class="text-xs text-gray-700 uppercase bg-gray-100 sticky top-0">
                                        <tr>
                                            <th class="px-4 py-3">Medicamento</th>
                                            <th class="px-4 py-3 hidden sm:table-cell text-center w-16">Uso</th>
                                            <th class="px-4 py-3 text-center w-24">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody id="med-table-body" class="divide-y divide-gray-100"></tbody>
                                </table>
                                <div id="empty-state" class="hidden p-8 text-center text-gray-400">Nenhum medicamento encontrado.</div>
                            </div>
                            
                            <div class="p-2 border-t text-xs text-gray-400 text-center" id="total-meds-count">Carregando...</div>
                        </div>
                    </div>
                </div>
            </div>
        `;

        this.container = document.createElement('div');
        this.container.innerHTML = html;
        document.body.appendChild(this.container);
        this.bindEvents();
    }

    updateListUI(meds, isLoading = false) {
        const tbody = document.getElementById('med-table-body');
        const emptyState = document.getElementById('empty-state');
        const countLabel = document.getElementById('total-meds-count');

        if (!tbody) return;

        if (isLoading) {
            tbody.innerHTML = '<tr><td colspan="3" class="p-4 text-center text-gray-500">Carregando catálogo...</td></tr>';
            return;
        }

        if (meds.length === 0) {
            tbody.innerHTML = '';
            emptyState.classList.remove('hidden');
            countLabel.innerText = '0 registros';
            return;
        }

        emptyState.classList.add('hidden');
        countLabel.innerText = `${meds.length} registros`;

        tbody.innerHTML = meds.map(m => `
            <tr class="hover:bg-blue-50 transition group">
                <td class="px-4 py-3">
                    <div class="font-bold text-gray-800">${m.name}</div>
                    <div class="text-xs text-gray-500">${m.concentration || ''}</div>
                </td>
                
                <td class="px-4 py-3 hidden sm:table-cell text-center align-middle">
                    ${m.usageCount > 0 
                        ? `<span class="bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full text-[10px] font-bold border border-yellow-200" title="${m.usageCount} prescrições">★ ${m.usageCount}</span>` 
                        : '<span class="text-gray-300 text-xs">-</span>'}
                </td>

                <td class="px-4 py-3 text-center align-middle">
                    <div class="flex justify-center gap-1 opacity-60 group-hover:opacity-100 transition">
                        <button onclick="window._medMgrEdit('${m.id}')" class="p-1.5 text-blue-600 hover:bg-blue-100 rounded" title="Editar">✏️</button>
                        <button onclick="window._medMgrDel('${m.id}')" class="p-1.5 text-red-600 hover:bg-red-100 rounded" title="Excluir">🗑️</button>
                    </div>
                </td>
            </tr>
        `).join('');

        window._medMgrEdit = (id) => this.startEdit(id);
        window._medMgrDel = (id) => this.deleteMed(id);
    }

    bindEvents() {
        const close = () => { this.container.remove(); delete window._medMgrEdit; delete window._medMgrDel; };
        document.getElementById('btn-close-manager').onclick = close;
        document.getElementById('med-manager-overlay').onclick = (e) => { if (e.target.id === 'med-manager-overlay') close(); };
        document.getElementById('med-form').onsubmit = async (e) => { e.preventDefault(); await this.handleSubmit(); };
        document.getElementById('btn-cancel-edit').onclick = () => { this.resetForm(); };
        
        document.getElementById('search-meds').oninput = (e) => {
            const term = e.target.value.toLowerCase();
            const filtered = this.medications.filter(m => 
                m.name.toLowerCase().includes(term) || 
                (m.concentration && m.concentration.toLowerCase().includes(term))
            );
            this.updateListUI(filtered);
        };
    }

    async handleSubmit() {
        const name = document.getElementById('m-name').value;
        const concentration = document.getElementById('m-concentration').value;
        const usage = document.getElementById('m-usage').value;
        const btn = document.getElementById('btn-save-med');

        if (!name) return Toast.info("Preencha pelo menos o nome.");
        btn.disabled = true; btn.innerText = "Salvando...";

        const data = { name, concentration, usage };

        try {
            if (this.currentEditId) {
                await updateMedicationInCatalog(this.currentEditId, data);
                Toast.success("Atualizado!");
                
                const idx = this.medications.findIndex(m => m.id === this.currentEditId);
                if (idx !== -1) {
                    // Mantém o usageCount antigo ao editar
                    this.medications[idx] = { ...this.medications[idx], ...data };
                }
            } else {
                const docRef = await addMedicationToCatalog(data);
                Toast.success("Adicionado!");
                // Novos começam com 0
                this.medications.push({ id: docRef.id, ...data, usageCount: 0 });
            }

            // REORDENA APÓS SALVAR (Para manter a consistência)
            this.medications.sort((a, b) => {
                const countA = a.usageCount || 0;
                const countB = b.usageCount || 0;
                if (countA !== countB) return countB - countA;
                return a.name.localeCompare(b.name);
            });
            
            this.updateListUI(this.medications);
            this.resetForm();

        } catch (error) { console.error(error); Toast.error("Erro ao salvar."); } 
        finally { btn.disabled = false; btn.innerText = "Salvar"; }
    }

    startEdit(id) {
        const med = this.medications.find(m => m.id === id);
        if (!med) return;
        this.currentEditId = id;
        document.getElementById('m-name').value = med.name;
        document.getElementById('m-concentration').value = med.concentration || '';
        document.getElementById('m-usage').value = med.usage || '';
        document.getElementById('form-title').innerHTML = `<span>✏️</span> Editando`;
        document.getElementById('btn-save-med').innerText = "Atualizar";
        document.getElementById('btn-save-med').className = "flex-1 bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded shadow transition";
        document.getElementById('btn-cancel-edit').classList.remove('hidden');
        document.getElementById('m-name').focus();
    }

    async deleteMed(id) {
        if (!confirm("Excluir este medicamento?")) return;
        try {
            await deleteMedicationFromCatalog(id);
            Toast.success("Excluído.");
            this.medications = this.medications.filter(m => m.id !== id);
            this.updateListUI(this.medications);
            if (this.currentEditId === id) this.resetForm();
        } catch (error) { console.error(error); Toast.error("Erro ao excluir."); }
    }

    resetForm() {
        this.currentEditId = null;
        document.getElementById('med-form').reset();
        document.getElementById('form-title').innerHTML = `<span>➕</span> Novo Medicamento`;
        document.getElementById('btn-save-med').innerText = "Salvar";
        document.getElementById('btn-save-med').className = "flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded shadow transition";
        document.getElementById('btn-cancel-edit').classList.add('hidden');
    }
}