// src/ui/MedicationManager.js

import {
    addMedicationToCatalog,
    getMedicationCatalog,
    updateMedicationInCatalog,
    deleteMedicationFromCatalog
} from '../services/prescriptionService.js';
import { Toast } from './toast.js';
import { bindCasesPanel } from './CasesPanel.js';
import { getDocs, query, where, limit } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getActiveCatalogRef } from '../services/catalogResolver.js';
import { searchGlobalCatalog, detectSearchType } from '../services/medicationSearchService.js';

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
        this.activeFilter = 'all';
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
                                                <label class="label-sm">Nome de Exibição (DCB)</label>
                                                <input type="text" id="m-name" class="input-std font-bold" placeholder="Ex: Amoxicilina 250mg/5mL" required>
                                            </div>
                                            <div>
                                                <label class="label-sm">Marca</label>
                                                <input type="text" id="m-brand" class="input-std" placeholder="Ex: Amoxil">
                                            </div>
                                            <div>
                                                <label class="label-sm">Concentração</label>
                                                <input type="text" id="m-concentration" class="input-std" placeholder="Ex: 500 mg, 20 mg/mL">
                                            </div>
                                            <div>
                                                <label class="label-sm">Forma Farmacêutica</label>
                                                <select id="m-form" class="input-std">
                                                    <option value="">-</option>
                                                    <option value="comprimido">Comprimido</option>
                                                    <option value="capsula">Cápsula</option>
                                                    <option value="xarope">Xarope</option>
                                                    <option value="suspensao">Suspensão</option>
                                                    <option value="solucao">Solução</option>
                                                    <option value="ampola">Ampola</option>
                                                    <option value="frasco">Frasco-ampola</option>
                                                    <option value="supositorio">Supositório</option>
                                                    <option value="creme">Creme/Pomada</option>
                                                    <option value="gotas">Gotas</option>
                                                    <option value="aerosol">Aerosol/Spray</option>
                                                    <option value="adesivo">Adesivo</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label class="label-sm">Via de Administração</label>
                                                <select id="m-route" class="input-std">
                                                    <option value="">-</option>
                                                    <option value="VO">Oral (VO)</option>
                                                    <option value="IV">Intravenosa (IV)</option>
                                                    <option value="IM">Intramuscular (IM)</option>
                                                    <option value="SC">Subcutânea (SC)</option>
                                                    <option value="SL">Sublingual (SL)</option>
                                                    <option value="topica">Tópica</option>
                                                    <option value="inalatoria">Inalatória</option>
                                                    <option value="retal">Retal</option>
                                                    <option value="oftalmica">Oftálmica</option>
                                                    <option value="otologica">Otológica</option>
                                                    <option value="nasal">Nasal</option>
                                                    <option value="vaginal">Vaginal</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label class="label-sm">Tarja</label>
                                                <select id="m-tarja" class="input-std">
                                                    <option value="livre">Livre / Isento</option>
                                                    <option value="vermelha">Vermelha</option>
                                                    <option value="preta">Preta</option>
                                                    <option value="amarela">Amarela</option>
                                                    <option value="azul">Azul</option>
                                                </select>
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

                                        <div class="bg-white p-3 rounded border shadow-sm border-l-4 border-l-red-500">
                                            <h4 class="text-xs font-bold text-gray-500 uppercase mb-2 border-b pb-1">Segurança Clínica</h4>
                                            <div class="space-y-2 mb-3">
                                                <label class="flex items-center gap-2 text-xs font-semibold text-red-700 cursor-pointer">
                                                    <input type="checkbox" id="m-high-alert" class="w-4 h-4">
                                                    <span>⚠️ Medicamento Potencialmente Perigoso (ISMP / Alto Risco)</span>
                                                </label>
                                                <label class="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                                                    <input type="checkbox" id="m-renal-adjust" class="w-4 h-4">
                                                    <span>Requer ajuste de dose por função renal</span>
                                                </label>
                                            </div>
                                            <div class="grid grid-cols-2 gap-3 mb-3">
                                                <div>
                                                    <label class="label-sm">Lista 344/98</label>
                                                    <select id="m-lista-344" class="input-std">
                                                        <option value="">Não se aplica</option>
                                                        <option value="A1">A1 (entorpecente)</option>
                                                        <option value="A2">A2 (entorpecente)</option>
                                                        <option value="A3">A3 (psicotrópico)</option>
                                                        <option value="B1">B1 (psicotrópico)</option>
                                                        <option value="B2">B2 (anorexígeno)</option>
                                                        <option value="C1">C1 (controle especial)</option>
                                                        <option value="C2">C2 (retinóide sistêmico)</option>
                                                        <option value="C3">C3 (imunossupressor)</option>
                                                        <option value="C4">C4 (anti-retroviral)</option>
                                                        <option value="C5">C5 (anabolizante)</option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <label class="label-sm">Cat. Gestação</label>
                                                    <select id="m-pregnancy" class="input-std">
                                                        <option value="">-</option>
                                                        <option value="A">A</option><option value="B">B</option>
                                                        <option value="C">C</option><option value="D">D</option><option value="X">X</option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <label class="label-sm">Dose Diária Máx</label>
                                                    <input type="text" id="m-max-daily-dose" class="input-std" placeholder="Ex: 4 g/dia">
                                                </div>
                                                <div>
                                                    <label class="label-sm">Dose Pediátrica</label>
                                                    <input type="text" id="m-pediatric-dose" class="input-std" placeholder="Ex: 30-50 mg/kg/dia">
                                                </div>
                                                <div>
                                                    <label class="label-sm">Dose Padrão (mg/kg)</label>
                                                    <input type="number" id="m-std-dose" class="input-std" placeholder="Ex: 50">
                                                </div>
                                                <div>
                                                    <label class="label-sm">Tipo Receita (legado)</label>
                                                    <select id="m-rx-type" class="input-std">
                                                        <option value="comum">Simples</option>
                                                        <option value="especial">Controle Esp.</option>
                                                    </select>
                                                </div>
                                            </div>
                                            <div class="space-y-2">
                                                <div>
                                                    <label class="label-sm">Contraindicações <span class="text-gray-400 normal-case">(uma por linha)</span></label>
                                                    <textarea id="m-contraindications" rows="2" class="input-std" placeholder="Ex:&#10;Insuficiência hepática grave&#10;Gestação 1º trimestre"></textarea>
                                                </div>
                                                <div>
                                                    <label class="label-sm">Interações Relevantes <span class="text-gray-400 normal-case">(uma por linha)</span></label>
                                                    <textarea id="m-interactions" rows="2" class="input-std" placeholder="Ex:&#10;Varfarina (potencializa)&#10;IMAO (crise hipertensiva)"></textarea>
                                                </div>
                                                <div>
                                                    <label class="label-sm">Indicações / Notas</label>
                                                    <textarea id="m-indications" rows="2" class="input-std" placeholder="Resumo clínico..."></textarea>
                                                </div>
                                            </div>
                                        </div>

                                        <div class="bg-white p-3 rounded border shadow-sm border-l-4 border-l-blue-500">
                                            <h4 class="text-xs font-bold text-gray-500 uppercase mb-2 border-b pb-1">Interoperabilidade & Gestão</h4>
                                            <div class="grid grid-cols-2 gap-3 mb-3">
                                                <div>
                                                    <label class="label-sm">Código TUSS</label>
                                                    <input type="text" id="m-tuss" class="input-std" placeholder="Ex: 90031040">
                                                </div>
                                                <div>
                                                    <label class="label-sm">Código ATC</label>
                                                    <input type="text" id="m-atc" class="input-std" placeholder="Ex: J01CA04">
                                                </div>
                                                <div>
                                                    <label class="label-sm">Código CMED / EAN</label>
                                                    <input type="text" id="m-cmed" class="input-std" placeholder="Ex: 1234567890123">
                                                </div>
                                                <div>
                                                    <label class="label-sm">Classe Terapêutica</label>
                                                    <input type="text" id="m-therapeutic-class" class="input-std" list="therapeutic-class-list" placeholder="Ex: Antibiótico beta-lactâmico">
                                                    <datalist id="therapeutic-class-list">
                                                        <option value="Antibiótico"></option>
                                                        <option value="Antifúngico"></option>
                                                        <option value="Antiviral"></option>
                                                        <option value="Anti-inflamatório (AINE)"></option>
                                                        <option value="Analgésico"></option>
                                                        <option value="Antipirético"></option>
                                                        <option value="Anti-hipertensivo"></option>
                                                        <option value="Anticoagulante"></option>
                                                        <option value="Antidiabético"></option>
                                                        <option value="Antidepressivo"></option>
                                                        <option value="Ansiolítico"></option>
                                                        <option value="Antipsicótico"></option>
                                                        <option value="Broncodilatador"></option>
                                                        <option value="Corticoide"></option>
                                                        <option value="Diurético"></option>
                                                    </datalist>
                                                </div>
                                            </div>
                                            <div class="space-y-2">
                                                <label class="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                                                    <input type="checkbox" id="m-is-standardized" class="w-4 h-4">
                                                    <span>Padronizado pela instituição</span>
                                                </label>
                                                <label class="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                                                    <input type="checkbox" id="m-is-rename" class="w-4 h-4">
                                                    <span>Constante na RENAME (lista nacional SUS)</span>
                                                </label>
                                                <label class="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                                                    <input type="checkbox" id="m-is-remume" class="w-4 h-4">
                                                    <span>Constante na REMUME (lista municipal)</span>
                                                </label>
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
                                <input type="text" id="search-meds" class="flex-1 bg-transparent outline-none text-sm" placeholder="Buscar por nome, marca, substância, ATC, classe...">
                                <button id="btn-toggle-global-search" title="Buscar no catálogo CMED global" class="text-lg text-gray-400 hover:text-blue-600 transition-colors" style="line-height:1">🌐</button>
                            </div>
                            <div id="med-filter-bar" class="px-3 py-2 border-b bg-white flex flex-wrap gap-1.5 text-[10px]">
                                <button type="button" class="med-filter-chip px-2 py-1 rounded-full border border-gray-300 bg-gray-50 hover:bg-gray-100 font-bold uppercase active-filter" data-filter="all">Todos</button>
                                <button type="button" class="med-filter-chip px-2 py-1 rounded-full border border-gray-300 bg-gray-50 hover:bg-gray-100 font-bold uppercase" data-filter="standardized">Padronizados</button>
                                <button type="button" class="med-filter-chip px-2 py-1 rounded-full border border-gray-300 bg-gray-50 hover:bg-gray-100 font-bold uppercase" data-filter="rename">RENAME</button>
                                <button type="button" class="med-filter-chip px-2 py-1 rounded-full border border-gray-300 bg-gray-50 hover:bg-gray-100 font-bold uppercase" data-filter="remume">REMUME</button>
                                <button type="button" class="med-filter-chip px-2 py-1 rounded-full border border-red-300 bg-red-50 hover:bg-red-100 text-red-700 font-bold uppercase" data-filter="high_alert">⚠️ Alto Risco</button>
                                <button type="button" class="med-filter-chip px-2 py-1 rounded-full border border-yellow-300 bg-yellow-50 hover:bg-yellow-100 text-yellow-800 font-bold uppercase" data-filter="controlled">Controlados (344)</button>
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
                    <button type="button" class="proto-cases-btn text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded px-1.5 py-0.5 hover:bg-blue-100" title="Prescrição diferente por idade, peso, altura, superfície corporal ou alergia">🔀 <span class="proto-cases-label"></span></button>
                    <button type="button" onclick="document.getElementById('proto-row-${id}').remove()" class="text-red-400 hover:text-red-600 font-bold px-1">✕</button>
                </div>
            </div>
            <textarea class="w-full text-xs border rounded p-1 font-mono focus:ring-1 ring-green-200 outline-none proto-text" rows="2" placeholder="Fórmula...">${data.text}</textarea>
        `;
        container.appendChild(row);
        row._cases = data.cases || null;
        this.updateProtocolCasesLabel(row);
        row.querySelector('.proto-cases-btn').onclick = () => this.openProtocolCases(row);
    }

    updateProtocolCasesLabel(row) {
        const n = row._cases ? this.countCases(row._cases) : 0;
        row.querySelector('.proto-cases-label').textContent = n ? `${n} casos` : 'Casos';
    }

    countCases(node) {
        return node.cases.reduce((acc, c) => acc + (c.then?.node ? this.countCases(c.then.node) : 1), 0) + (node.otherwise ? (node.otherwise.node ? this.countCases(node.otherwise.node) : 1) : 0);
    }

    /** Editor dos casos de uma posologia do catálogo: texto + total de cada caso, com teste de cobertura (sem paciente). */
    openProtocolCases(row) {
        document.getElementById('proto-cases-overlay')?.remove();
        const ov = document.createElement('div');
        ov.id = 'proto-cases-overlay';
        ov.className = 'fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-4';
        ov.innerHTML = `<div class="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-4 space-y-3">
            <div class="flex justify-between items-center"><h3 class="font-bold text-gray-800">🔀 Casos desta posologia: ${row.querySelector('.proto-label').value || 'Padrão'}</h3>
                <button type="button" id="pc-close" class="text-2xl text-gray-400 hover:text-red-500 font-bold">&times;</button></div>
            <p class="text-xs text-gray-500">Escreva a prescrição do caso nos campos abaixo e use "✏️ editar" para trocar de caso. Na receita, o sistema escolhe o caso pelo paciente.</p>
            <div class="grid grid-cols-12 gap-2">
                <div class="col-span-9"><label class="text-[11px] font-bold text-gray-600">Posologia do caso (pode usar fórmulas)</label>
                    <textarea id="pc-usage" rows="2" class="w-full border rounded p-2 text-sm font-mono"></textarea></div>
                <div class="col-span-3"><label class="text-[11px] font-bold text-gray-600">Total</label>
                    <input id="pc-total" type="text" class="w-full border rounded p-2 text-sm" placeholder="Ex.: 1 frasco"></div>
            </div>
            <div id="cases-host"></div>
            <div class="flex justify-end gap-2"><button type="button" id="pc-cancel" class="px-3 py-1.5 rounded border text-sm">Cancelar</button>
                <button type="button" id="pc-save" class="px-3 py-1.5 rounded bg-blue-600 text-white font-bold text-sm">Guardar casos</button></div></div>`;
        document.body.appendChild(ov);
        const usage = ov.querySelector('#pc-usage'), total = ov.querySelector('#pc-total');
        usage.value = row.querySelector('.proto-text').value;
        total.value = row.querySelector('.proto-total').value;
        const panel = bindCasesPanel(ov, {
            captureRx: () => ({ usage: usage.value, qty: total.value, unit: '', posology: null }),
            loadRx: (rx) => { usage.value = rx ? rx.usage : ''; total.value = rx ? rx.qty : ''; },
            getPatient: () => ({}),
            showTest: false,
        });
        if (row._cases) panel.setTree(row._cases);
        const close = () => ov.remove();
        ov.querySelector('#pc-close').onclick = close;
        ov.querySelector('#pc-cancel').onclick = close;
        ov.querySelector('#pc-save').onclick = () => {
            if (panel.enabled()) {
                const chk = panel.check();
                if (!chk.ok) return Toast.error(`Casos: ${chk.problems[0]}`);
                row._cases = panel.getTree();
                // texto/total "comuns" da linha = primeira prescrição (compatível com quem não conhece os casos)
                let first = null;
                (function walk(n) { for (const sl of [...n.cases.map(c => c.then), n.otherwise]) { if (!sl || first) continue; if (sl.node) walk(sl.node); else first = sl.rx; } })(row._cases);
                row.querySelector('.proto-text').value = first?.usage || '';
                row.querySelector('.proto-total').value = first?.qty || '';
            } else {
                row._cases = null;
                row.querySelector('.proto-text').value = usage.value;
                row.querySelector('.proto-total').value = total.value;
            }
            this.updateProtocolCasesLabel(row);
            close();
        };
    }

    getProtocolsFromUI() {
        const rows = document.querySelectorAll('.protocol-row');
        const protos = [];
        rows.forEach(row => {
            const label = row.querySelector('.proto-label').value.trim();
            const text = row.querySelector('.proto-text').value.trim();
            const total = row.querySelector('.proto-total').value.trim();
            const count = parseInt(row.querySelector('.proto-count').innerText) || 0;
            if (text) protos.push({ label: label || 'Geral', text, total, count, ...(row._cases ? { cases: row._cases } : {}) });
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
            const badges = [];
            if (m.is_high_alert) badges.push('<span class="bg-red-600 text-white text-[8px] font-bold px-1 py-0.5 rounded uppercase" title="Alto Risco (ISMP)">⚠️</span>');
            if (m.lista_344) badges.push(`<span class="bg-yellow-100 text-yellow-800 border border-yellow-300 text-[8px] font-bold px-1 py-0.5 rounded uppercase" title="Lista 344/98">${m.lista_344}</span>`);
            if (m.is_rename) badges.push('<span class="bg-blue-100 text-blue-700 border border-blue-300 text-[8px] font-bold px-1 py-0.5 rounded uppercase" title="RENAME">RN</span>');
            if (m.is_remume) badges.push('<span class="bg-indigo-100 text-indigo-700 border border-indigo-300 text-[8px] font-bold px-1 py-0.5 rounded uppercase" title="REMUME">RM</span>');
            if (m.is_standardized) badges.push('<span class="bg-green-100 text-green-700 border border-green-300 text-[8px] font-bold px-1 py-0.5 rounded uppercase" title="Padronizado">★</span>');
            return `
            <tr class="hover:bg-blue-50 transition border-b group">
                <td class="px-4 py-2 cursor-pointer" onclick="window._medMgrEdit('${m.id}')">
                    <div class="font-bold text-gray-800 text-sm flex items-center gap-1.5 flex-wrap">${m.name} ${badges.join('')}</div>
                    <div class="text-[10px] text-gray-500 flex gap-2">
                        <span>${m.brandName || ''}</span>
                        ${m.manufacturer ? `<span class="text-gray-400">• ${m.manufacturer}</span>` : ''}
                        ${m.therapeutic_class ? `<span class="text-blue-500">• ${m.therapeutic_class}</span>` : ''}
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
                    ? 'Nome comercial, substância, EAN (13 dígitos) ou Reg. ANVISA...'
                    : 'Buscar por nome, substância, ATC, classe...';
                document.getElementById('search-meds').value = '';
                
                this.currentPage = 1;
                this.filteredMeds = [...this.medications];
                this.updateListUI(this.globalSearchMode ? [] : this.filteredMeds);
            };
        }

        document.querySelectorAll('.med-filter-chip').forEach(chip => {
            chip.onclick = () => {
                this.activeFilter = chip.dataset.filter;
                document.querySelectorAll('.med-filter-chip').forEach(c => {
                    c.classList.toggle('active-filter', c.dataset.filter === this.activeFilter);
                    c.classList.toggle('ring-2', c.dataset.filter === this.activeFilter);
                    c.classList.toggle('ring-blue-400', c.dataset.filter === this.activeFilter);
                });
                this.applySearchAndFilter();
            };
        });

        document.getElementById('search-meds').oninput = async (e) => {
            const term = e.target.value.trim();
            if (this.globalSearchMode) {
                // Mínimo dinâmico: 6 para numérico (EAN/ANVISA), 3 para texto
                const minLen = /^\d+$/.test(term) ? 6 : 3;
                if (term.length < minLen) {
                    this.currentPage = 1;
                    this.filteredMeds = [];
                    this.updateListUI(this.filteredMeds);
                    return;
                }
                await this._globalSearch(term);
            } else {
                this.applySearchAndFilter();
            }
        };
    }

    matchesFilter(m) {
        switch (this.activeFilter) {
            case 'standardized': return !!m.is_standardized;
            case 'rename': return !!m.is_rename;
            case 'remume': return !!m.is_remume;
            case 'high_alert': return !!m.is_high_alert;
            case 'controlled': return !!m.lista_344;
            default: return true;
        }
    }

    applySearchAndFilter() {
        const term = (document.getElementById('search-meds')?.value || '').toLowerCase().trim();
        this.filteredMeds = this.medications.filter(m => {
            if (!this.matchesFilter(m)) return false;
            if (!term) return true;
            return (
                m.name.toLowerCase().includes(term) ||
                (m.brandName && m.brandName.toLowerCase().includes(term)) ||
                (m.concentration && m.concentration.toLowerCase().includes(term)) ||
                (m.atcCode && m.atcCode.toLowerCase().includes(term)) ||
                (m.therapeutic_class && m.therapeutic_class.toLowerCase().includes(term)) ||
                (m.ingredients && m.ingredients.some(i => i.name.toLowerCase().includes(term)))
            );
        });
        this.currentPage = 1;
        this.updateListUI(this.filteredMeds);
    }

    async handleSubmit() {
        const name = document.getElementById('m-name').value;
        const brandName = document.getElementById('m-brand').value;
        const manufacturer = document.getElementById('m-manufacturer').value;
        const presentation = document.getElementById('m-presentation').value;
        const volume = document.getElementById('m-volume').value;
        const concentration = document.getElementById('m-concentration').value;
        const form = document.getElementById('m-form').value;
        const route = document.getElementById('m-route').value;
        const tarja = document.getElementById('m-tarja').value || 'livre';

        const protocols = this.getProtocolsFromUI();
        const ingredients = this.getIngredientsFromUI();

        const is_high_alert = document.getElementById('m-high-alert').checked;
        const requires_renal_adjust = document.getElementById('m-renal-adjust').checked;
        const lista_344 = document.getElementById('m-lista-344').value || null;
        const pregnancy_category = document.getElementById('m-pregnancy').value || '';
        const max_daily_dose = document.getElementById('m-max-daily-dose').value;
        const pediatric_dose = document.getElementById('m-pediatric-dose').value;
        const contraindications = document.getElementById('m-contraindications').value
            .split('\n').map(s => s.trim()).filter(Boolean);
        const interactions = document.getElementById('m-interactions').value
            .split('\n').map(s => s.trim()).filter(Boolean);

        const tussCode = document.getElementById('m-tuss').value.trim();
        const atcCode = document.getElementById('m-atc').value.trim();
        const cmedCode = document.getElementById('m-cmed').value.trim();
        const therapeutic_class = document.getElementById('m-therapeutic-class').value.trim();
        const is_standardized = document.getElementById('m-is-standardized').checked;
        const is_rename = document.getElementById('m-is-rename').checked;
        const is_remume = document.getElementById('m-is-remume').checked;

        const clinical = {
            stdDose: document.getElementById('m-std-dose').value,
            maxDose: max_daily_dose,
            pregnancy: pregnancy_category,
            type: document.getElementById('m-rx-type').value,
            indications: document.getElementById('m-indications').value
        };

        if (!name) return Toast.info("Preencha o nome.");
        if (protocols.length === 0) return Toast.info("Adicione pelo menos uma posologia.");

        const btn = document.getElementById('btn-save-med');
        btn.disabled = true; btn.innerText = "Salvando...";

        const data = {
            name, brandName, manufacturer, presentation, volume,
            concentration, form, route, tarja,
            is_high_alert, requires_renal_adjust, lista_344,
            pregnancy_category, max_daily_dose, pediatric_dose,
            contraindications, interactions,
            tussCode, atcCode, cmedCode, therapeutic_class,
            is_standardized, is_rename, is_remume,
            protocols, ingredients, clinical
        };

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
            
            this.applySearchAndFilter();
            this.resetForm();
        } catch (error) {
            console.error(error);
            Toast.error(error?.code === 'permission-denied'
                ? "Sem permissão: só quem criou o medicamento (ou um administrador) pode alterá-lo."
                : "Erro ao salvar.");
        }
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
        document.getElementById('m-concentration').value = med.concentration || '';
        document.getElementById('m-form').value = med.form || '';
        document.getElementById('m-route').value = med.route || '';
        document.getElementById('m-tarja').value = med.tarja || 'livre';
        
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

        document.getElementById('m-high-alert').checked = !!med.is_high_alert;
        document.getElementById('m-renal-adjust').checked = !!med.requires_renal_adjust;
        document.getElementById('m-lista-344').value = med.lista_344 || '';
        document.getElementById('m-pediatric-dose').value = med.pediatric_dose || '';
        document.getElementById('m-contraindications').value = (med.contraindications || []).join('\n');
        document.getElementById('m-interactions').value = (med.interactions || []).join('\n');

        document.getElementById('m-tuss').value = med.tussCode || '';
        document.getElementById('m-atc').value = med.atcCode || '';
        document.getElementById('m-cmed').value = med.cmedCode || '';
        document.getElementById('m-therapeutic-class').value = med.therapeutic_class || '';
        document.getElementById('m-is-standardized').checked = !!med.is_standardized;
        document.getElementById('m-is-rename').checked = !!med.is_rename;
        document.getElementById('m-is-remume').checked = !!med.is_remume;

        const clin = med.clinical || {};
        document.getElementById('m-std-dose').value = clin.stdDose || '';
        document.getElementById('m-max-daily-dose').value = med.max_daily_dose || clin.maxDose || '';
        document.getElementById('m-pregnancy').value = med.pregnancy_category || clin.pregnancy || '';
        document.getElementById('m-rx-type').value = clin.type || 'comum';
        document.getElementById('m-indications').value = clin.indications || '';

        document.getElementById('form-title').innerHTML = `<span>✏️</span> Editando`;
        document.getElementById('btn-cancel-edit').classList.remove('hidden');
        document.getElementById('advanced-section').classList.remove('hidden');
        
        this.container.querySelector('.overflow-y-auto').scrollTop = 0;
        document.getElementById('m-name').focus();
    }

    async deleteMed(id) {
        const isConfirmed = await RegexUI.danger('Excluir Medicamento', 'Tem certeza que deseja excluir este medicamento do catálogo?', { confirmText: 'Sim, excluir' });
        if (!isConfirmed) return;
        try {
            await deleteMedicationFromCatalog(id);
        } catch (error) {
            console.error(error);
            Toast.error(error?.code === 'permission-denied'
                ? "Sem permissão: só quem criou o medicamento (ou um administrador) pode excluí-lo."
                : "Erro ao excluir.");
            return;
        }

        this.medications = this.medications.filter(m => m.id !== id);
        this.filteredMeds = this.filteredMeds.filter(m => m.id !== id);
        
        this.updateListUI(this.filteredMeds);
        if (this.currentEditId === id) this.resetForm();
    }

    resetForm() {
        this.currentEditId = null;
        document.getElementById('med-form').reset();
        document.getElementById('m-tarja').value = 'livre';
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
        tbody.innerHTML = '<tr><td colspan="3" class="p-4 text-center text-xs text-gray-400">Buscando no catálogo CMED...</td></tr>';
        document.getElementById('empty-state').classList.add('hidden');
        try {
            const results = await searchGlobalCatalog(term, 20);

            if (!results.length) {
                tbody.innerHTML = '<tr><td colspan="3" class="p-4 text-center text-xs text-gray-400">Nenhum resultado no catálogo global.</td></tr>';
                if (document.getElementById('pagination-info')) document.getElementById('pagination-info').textContent = 'Catálogo Global (0 resultados)';
                return;
            }
            if (document.getElementById('pagination-info'))
                document.getElementById('pagination-info').textContent = `Catálogo Global (${results.length} resultado${results.length > 1 ? 's' : ''})`;
            if (document.getElementById('btn-prev-page')) document.getElementById('btn-prev-page').disabled = true;
            if (document.getElementById('btn-next-page')) document.getElementById('btn-next-page').disabled = true;

            tbody.innerHTML = results.map(({ id, data: v, matchType }) => {
                const tradeName   = v.trade_name || '';
                const substance   = v.name || id;
                const displayName = tradeName || substance;
                const subLine     = tradeName && substance && tradeName !== substance
                    ? `Substância: ${substance}` : '';
                const detail = [v.concentration, v.form, v.presentation].filter(Boolean).join(' · ');
                const mfr = v.manufacturer || v.default_manufacturer || '';

                const matchBadge = matchType === 'ean'
                    ? '<span class="ml-1 text-[9px] bg-blue-100 text-blue-700 font-bold px-1 rounded">EAN</span>'
                    : matchType === 'anvisa'
                    ? '<span class="ml-1 text-[9px] bg-orange-100 text-orange-700 font-bold px-1 rounded">ANVISA</span>'
                    : '';

                const eanStr = (v.ean_list || []).length
                    ? `<span class="font-mono text-blue-500">${v.ean_list[0]}</span>` : '';
                const anvisaStr = v.registro_anvisa
                    ? `<span class="font-mono text-orange-500">Reg. ${v.registro_anvisa}</span>` : '';
                const extraInfo = matchType !== 'text' && (eanStr || anvisaStr)
                    ? `<div class="text-[10px] flex gap-2 mt-0.5">${eanStr}${anvisaStr}</div>` : '';

                return `<tr class="hover:bg-blue-50 transition border-b cursor-pointer" onclick="window._medMgrGlobalSelect(${JSON.stringify(JSON.stringify({ ...v, _id: id }))})">
                    <td class="px-4 py-2.5">
                        <div class="font-bold text-gray-800 text-sm flex items-center flex-wrap gap-1">
                            ${displayName}${matchBadge}
                        </div>
                        ${subLine ? `<div class="text-[10px] text-gray-500">${subLine}</div>` : ''}
                        ${detail ? `<div class="text-[10px] text-gray-400">${detail}</div>` : ''}
                        ${extraInfo}
                    </td>
                    <td class="px-4 py-2 text-xs text-blue-500 align-top whitespace-nowrap">🌐 Global</td>
                    <td class="px-4 py-2 text-xs text-gray-400 align-top">${mfr}</td>
                </tr>`;
            }).join('');

            window._medMgrGlobalSelect = (jsonStr) => {
                const v = JSON.parse(jsonStr);
                const set = (elId, val) => { const el = document.getElementById(elId); if (el && val) el.value = val; };
                set('m-name',              v.name || v.trade_name || '');
                set('m-brand',             v.trade_name || '');
                set('m-manufacturer',      v.manufacturer || v.default_manufacturer || '');
                set('m-presentation',      v.presentation || '');
                set('m-volume',            v.unit_volume || '');
                set('m-concentration',     v.concentration || '');
                set('m-form',              v.form || '');
                set('m-route',             v.route || '');
                set('m-cmed',              (v.ean_list || [])[0] || v.registro_anvisa || '');
                set('m-atc',               v.atc_code || '');
                set('m-therapeutic-class', v.therapeutic_class || '');
                const btnGlobal = document.getElementById('btn-toggle-global-search');
                if (btnGlobal) { this.globalSearchMode = false; btnGlobal.style.color = ''; }
                document.getElementById('search-meds').placeholder = 'Buscar por nome, substância, EAN ou Reg. ANVISA...';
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
