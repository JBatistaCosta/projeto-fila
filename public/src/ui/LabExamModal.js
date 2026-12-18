// src/ui/LabExamModal.js
// Modal for requesting laboratory exams — Full Edition + TUSS/TISS
// Features: TUSS-coded catalog, search by name/code, custom exams, edit/reorder, templates

import { nomeParaImpressao } from '../utils/pacientesMedico.js';
import { db, state } from '../core/firebaseConfig.js';
import {
    collection, getDocs, doc, updateDoc, setDoc, deleteDoc,
    increment, serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { Toast } from './toast.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { LAB_FREQUENTES, LAB_CATALOGO } from '../data/examesLabTuss.js';
import { catalogoParaTelas } from '../services/catalogoExamesService.js';
import { buscarPacotes, textoIndicacao } from '../utils/examesCatalogo.js';
import { perguntar, avisarErro, pedirTexto } from './dialogos.js';
import { abrirModelosExame } from './ModelosExameDialog.js';
import { juntarItens } from '../utils/modelosExames.js';
import { buscarExames, montarVocabulario, maisPedidos } from '../utils/buscaExames.js';
import { searchCid10 } from '../services/cid10SearchService.js';
import { inserirCidNaJustificativa } from '../utils/cidPedido.js';
import { resumoDeExames } from '../utils/resumoDocumento.js';

// ─── Catálogo de exames com código TUSS (ANS) e SUS (SIGTAP) ────────────────
// Dados gerados da tabela oficial por scripts/gerarExamesTuss.py (public/src/data/examesLabTuss.js).
// "Mais pedidos" aparecem em categorias; o restante do TUSS (laboratório e genética) aparece na busca.
const _mk = (category) => ([tuss, name, sus, susNome, nomeTuss, apelidos]) => ({ name, tuss, sus, susNome, nomeTuss: nomeTuss || '', apelidos: apelidos || '', category });
let LAB_EXAM_CATEGORIES = {};
let LAB_RESTO = [];
let LAB_PACOTES = [];      // pacotes do Super Admin (um nome que adiciona vários exames)
let VOCAB = new Map();     // palavras do catálogo (para corrigir erro de digitação na busca)
let ALL_EXAMS_FLAT = [];   // lista plana (frequentes primeiro) com termos de busca normalizados: nome, código TUSS e código SUS

/** Troca o catálogo em uso (embutido ou o publicado pelo Super Admin em exam_catalog/lab). */
function aplicarCatalogoLab(frequentes, resto, pacotes = []) {
    LAB_PACOTES = pacotes.filter(p => p.tp === 'lab');
    LAB_EXAM_CATEGORIES = Object.fromEntries(frequentes.map(([cat, lista]) => [cat, lista.map(_mk(cat))]));
    LAB_RESTO = resto;
    ALL_EXAMS_FLAT = [
        ...Object.values(LAB_EXAM_CATEGORIES).flat(),
        ...resto.map(_mk('Catálogo TUSS')),
    ].map(e => ({ ...e, _search: _normalize(e.name + ' ' + e.nomeTuss + ' ' + e.apelidos + ' ' + (e.susNome || '')) + ' ' + e.tuss + ' ' + (e.sus || '') }));
    VOCAB = montarVocabulario(ALL_EXAMS_FLAT);
}

/** Normalize string for accent-insensitive search */
function _normalize(str) {
    return (str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

aplicarCatalogoLab(LAB_FREQUENTES, LAB_CATALOGO);

export class LabExamModal {
    constructor(firebaseUserId) {
        this.userId = firebaseUserId;
        this.container = null;
        this.patientData = null;
        this.institutionData = {};
        this.selectedExams = []; // [{ name, tuss, category, observation, isCustom }]
        this.templates = [];
        this.onSave = null;
        this._dragIdx = null;
    }

    async init() {
        this.institutionData = window.state?.config || {};
        try {   // catálogo publicado pelo Super Admin (se não houver ou falhar, fica o embutido)
            const c = await catalogoParaTelas();
            if (c.lab) aplicarCatalogoLab(c.lab.frequentes, c.lab.resto, c.pacotes);
            else LAB_PACOTES = (c.pacotes || []).filter(p => p.tp === 'lab');
        } catch (e) { console.warn('Catálogo de laboratório embutido em uso:', e?.message); }
        if (!this.soloMode) await this.loadTemplates();   // médico sem unidade: sem modelos da unidade (por enquanto)
    }

    // ─────────────────────────────────────────────────────────────────
    // TEMPLATES — Load / Save / Sidebar / Manager
    // ─────────────────────────────────────────────────────────────────

    async loadTemplates() {
        try {
            const templates = [];
            const estId = state.establishmentId;

            const [estSnap, userSnap] = await Promise.all([
                getDocs(collection(db, `institutions/${estId}/establishment_lab_templates`)).catch(() => null),
                getDocs(collection(db, `institutions/${this.userId}/user_lab_templates`)).catch(() => null),
            ]);

            if (estSnap) {
                estSnap.forEach(d => templates.push({
                    id: d.id, ...d.data(), scope: 'Clínica',
                    color: 'bg-blue-100 text-blue-700 border-blue-200',
                    dbPath: `institutions/${estId}/establishment_lab_templates`
                }));
            }
            if (userSnap) {
                userSnap.forEach(d => templates.push({
                    id: d.id, ...d.data(), scope: 'Pessoal',
                    color: 'bg-green-100 text-green-700 border-green-200',
                    dbPath: `institutions/${this.userId}/user_lab_templates`
                }));
            }

            this.templates = templates.sort((a, b) => (b.usageCount || 0) - (a.usageCount || 0));
            this._renderTemplateSidebar();
        } catch (e) { console.error('[LabExamModal] loadTemplates:', e); }
    }

    _renderTemplateSidebar(searchTerm = '') {
        const container = document.getElementById('lab-template-list-container');
        if (!container) return;

        const filtered = this.templates.filter(t =>
            (t.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (t.items || []).some(i => (i.name || '').toLowerCase().includes(searchTerm.toLowerCase()))
        );

        if (!filtered.length) {
            container.innerHTML = '<p class="text-sm text-gray-500 italic text-center mt-5">Nenhum modelo encontrado.</p>';
            return;
        }

        const getBadge = (scope) => scope === 'Clínica'
            ? '<span class="text-[10px] bg-blue-100 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full">🏥 Local</span>'
            : '<span class="text-[10px] bg-green-100 text-green-700 border border-green-200 px-2 py-0.5 rounded-full">👤 Meu</span>';

        container.innerHTML = filtered.map(t => `
            <div class="lab-template-row bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden mb-2" data-id="${t.id}">
                <div class="p-3 flex justify-between items-center hover:bg-gray-50 transition cursor-pointer lab-template-header">
                    <div class="flex-1">
                        <div class="flex items-center gap-2 mb-1">
                            <h4 class="font-bold text-sm text-gray-800">${t.name || 'Sem Nome'}</h4>
                            ${getBadge(t.scope)}
                        </div>
                        <div class="text-[10px] text-gray-400 font-medium">${(t.items || []).length} exames · Usado ${t.usageCount || 0}×</div>
                    </div>
                    <div class="flex items-center gap-2">
                        <button class="btn-apply-lab-template text-xs font-bold bg-teal-50 text-teal-600 px-3 py-1.5 rounded hover:bg-teal-600 hover:text-white transition">Aplicar</button>
                        <span class="transform transition-transform duration-200 text-gray-400 text-sm lab-icon-expand">▼</span>
                    </div>
                </div>
                <div class="lab-template-preview hidden bg-gray-50 p-3 border-t border-gray-100 text-xs text-gray-600">
                    <ul class="space-y-1">
                        ${(t.items || []).map(i => `
                            <li class="pl-2 border-l-2 ${i.isCustom ? 'border-amber-400' : 'border-teal-400'}">
                                ${i.isCustom ? '✏️ ' : ''}<strong>${i.name}</strong>
                                ${i.tuss ? `<span class="text-gray-400 text-[10px] ml-1">[${i.tuss}]</span>` : ''}
                                ${i.observation ? `<br><span class="text-gray-400 italic">${i.observation}</span>` : ''}
                            </li>
                        `).join('')}
                    </ul>
                </div>
            </div>
        `).join('');
    }

    async _handleSaveTemplate() {
        if (!this.selectedExams.length) return Toast.error('A lista de exames está vazia!');

        const sidebar = this.container.querySelector('#lab-template-sidebar');
        const backdrop = this.container.querySelector('#lab-template-sidebar-backdrop');
        if (sidebar) sidebar.classList.remove('translate-x-full');
        if (backdrop) backdrop.classList.remove('hidden');

        const existing = document.getElementById('lab-inline-save-box');
        if (existing) existing.remove();

        const inlineHtml = `
            <div id="lab-inline-save-box" class="bg-teal-50 border-b border-teal-200 p-4 shadow-inner relative flex-shrink-0 animate-fade-in z-[80]">
                <label class="block text-xs font-bold text-gray-600 mb-1">Nome do Protocolo</label>
                <input type="text" id="lab-inline-template-name" class="w-full bg-white border border-teal-300 rounded focus:border-teal-600 outline-none text-sm font-bold text-gray-800 p-2 mb-3" placeholder="Ex: Check-up Geral">
                <label class="block text-xs font-bold text-gray-600 mb-1">Visibilidade</label>
                <select id="lab-inline-template-scope" class="w-full bg-white border border-teal-300 rounded p-2 text-sm text-gray-700 outline-none">
                    <option value="Pessoal">👤 Pessoal (Apenas eu)</option>
                    <option value="Clínica">🏥 Institucional (Todos na unidade)</option>
                </select>
                <div class="flex justify-end gap-2 mt-4">
                    <button id="lab-btn-inline-cancel" class="text-xs text-gray-500 hover:text-red-500 font-medium px-2 transition">Cancelar</button>
                    <button id="lab-btn-inline-confirm" class="text-xs bg-teal-600 text-white px-4 py-1.5 rounded shadow hover:bg-teal-700 font-bold transition">Salvar Modelo</button>
                </div>
            </div>
        `;

        const listContainer = document.getElementById('lab-template-list-container');
        if (!listContainer) return;
        listContainer.insertAdjacentHTML('beforebegin', inlineHtml);

        const inputName = document.getElementById('lab-inline-template-name');
        inputName.focus();

        const saveAction = async () => {
            const name = inputName.value.trim();
            const scope = document.getElementById('lab-inline-template-scope').value;
            if (!name) return Toast.error('O nome não pode estar vazio.');

            const existingTpl = this.templates.find(t =>
                ((t.name || '').toLowerCase() === name.toLowerCase()) && t.scope === scope
            );
            if (existingTpl && !(await perguntar('Atualizar modelo?', `Já existe um modelo "${name}" neste escopo. Atualizar?`, { confirmar: 'Atualizar' }))) return;

            inputName.disabled = true;
            document.getElementById('lab-btn-inline-confirm').innerText = 'Salvando...';

            try {
                const estId = state.establishmentId;
                const path = scope === 'Clínica'
                    ? `institutions/${estId}/establishment_lab_templates`
                    : `institutions/${this.userId}/user_lab_templates`;

                const itemsToSave = this.selectedExams.map(e => ({
                    name: e.name, tuss: e.tuss || '', sus: e.sus || '', susNome: e.susNome || '', category: e.category || 'Personalizado',
                    observation: e.observation || '', isCustom: !!e.isCustom
                }));

                if (existingTpl) {
                    await updateDoc(doc(db, path, existingTpl.id), { items: itemsToSave });
                    Toast.success('Modelo atualizado!');
                } else {
                    await setDoc(doc(collection(db, path)), { name, items: itemsToSave, usageCount: 0 });
                    Toast.success('Novo modelo salvo!');
                }

                document.getElementById('lab-inline-save-box')?.remove();
                await this.loadTemplates();
            } catch (e) {
                console.error('[LabExamModal] save template:', e);
                Toast.error('Erro ao salvar modelo.');
                inputName.disabled = false;
                document.getElementById('lab-btn-inline-confirm').innerText = 'Salvar Modelo';
            }
        };

        document.getElementById('lab-btn-inline-confirm').onclick = saveAction;
        document.getElementById('lab-btn-inline-cancel').onclick = () => document.getElementById('lab-inline-save-box')?.remove();
    }

    _openTemplateManager() {
        const getBadge = (scope) => scope === 'Clínica'
            ? '<span class="text-[10px] bg-blue-100 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full">🏥 Local</span>'
            : '<span class="text-[10px] bg-green-100 text-green-700 border border-green-200 px-2 py-0.5 rounded-full">👤 Meu</span>';

        const managerHtml = `
            <div id="lab-template-manager-overlay" class="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-[90] backdrop-blur-sm animate-fade-in">
                <div class="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden border border-gray-200">
                    <div class="p-4 border-b bg-gray-50 flex justify-between items-center">
                        <div>
                            <h2 class="text-lg font-bold text-gray-800 flex items-center gap-2">⚙️ Gerenciar Modelos Lab</h2>
                            <p class="text-xs text-gray-500 mt-1">Renomeie ou exclua modelos de exames laboratoriais.</p>
                        </div>
                        <button id="lab-btn-close-manager" class="text-gray-400 hover:text-red-500 font-bold text-2xl p-2 rounded-full hover:bg-red-50 transition">✕</button>
                    </div>
                    <div class="p-0 overflow-y-auto flex-1 bg-white custom-scrollbar">
                        <table class="w-full text-left border-collapse">
                            <thead class="bg-gray-50 sticky top-0 border-b border-gray-200 z-10 text-xs text-gray-500 uppercase">
                                <tr><th class="py-3 px-4 font-bold">Nome</th><th class="py-3 px-4 font-bold w-24">Escopo</th><th class="py-3 px-4 font-bold w-20 text-center">Itens</th><th class="py-3 px-4 font-bold w-32 text-right">Ações</th></tr>
                            </thead>
                            <tbody id="lab-manager-list-body" class="text-sm"></tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', managerHtml);
        const overlay = document.getElementById('lab-template-manager-overlay');
        const tbody = document.getElementById('lab-manager-list-body');

        const renderTable = () => {
            tbody.innerHTML = this.templates.map((t, i) => `
                <tr class="hover:bg-teal-50/50 transition group border-b border-gray-100" data-index="${i}">
                    <td class="py-3 px-4">
                        <div class="flex items-center gap-2">
                            <span class="text-gray-400">📄</span>
                            <span class="lab-tpl-name-display font-medium text-gray-800">${t.name || 'Sem Nome'}</span>
                            <input type="text" class="lab-tpl-name-input hidden w-full border-b border-teal-500 outline-none bg-transparent py-1 text-gray-800 font-medium" value="${t.name || ''}">
                        </div>
                    </td>
                    <td class="py-3 px-4">${getBadge(t.scope)}</td>
                    <td class="py-3 px-4 text-center text-gray-500 font-mono text-xs">${(t.items || []).length}</td>
                    <td class="py-3 px-4 text-right">
                        <div class="flex justify-end gap-1">
                            <button class="lab-btn-edit-name text-blue-500 hover:text-blue-700 p-1.5 rounded hover:bg-blue-100 transition" title="Renomear">✏️</button>
                            <button class="lab-btn-save-name hidden text-green-600 hover:text-green-800 p-1.5 rounded hover:bg-green-100 transition" title="Confirmar">💾</button>
                            <button class="lab-btn-delete-tpl text-red-500 hover:text-red-700 p-1.5 rounded hover:bg-red-100 transition" title="Excluir">🗑️</button>
                        </div>
                    </td>
                </tr>
            `).join('');
        };

        renderTable();

        document.getElementById('lab-btn-close-manager').onclick = () => overlay.remove();
        overlay.onclick = (e) => { if (e.target.id === 'lab-template-manager-overlay') overlay.remove(); };

        tbody.addEventListener('click', async (e) => {
            const row = e.target.closest('tr[data-index]');
            if (!row) return;
            const index = parseInt(row.dataset.index);
            const t = this.templates[index];

            if (e.target.closest('.lab-btn-edit-name')) {
                row.querySelector('.lab-tpl-name-display').classList.add('hidden');
                row.querySelector('.lab-btn-edit-name').classList.add('hidden');
                const input = row.querySelector('.lab-tpl-name-input');
                const btnSave = row.querySelector('.lab-btn-save-name');
                input.classList.remove('hidden');
                btnSave.classList.remove('hidden');
                input.focus();
            }

            if (e.target.closest('.lab-btn-save-name')) {
                const newName = row.querySelector('.lab-tpl-name-input').value.trim();
                if (!newName) return Toast.error('O nome não pode ser vazio.');
                try {
                    await updateDoc(doc(db, t.dbPath, t.id), { name: newName });
                    t.name = newName;
                    renderTable();
                    this._renderTemplateSidebar();
                    Toast.success('Nome atualizado!');
                } catch (err) { Toast.error('Erro ao renomear.'); console.error(err); }
            }

            if (e.target.closest('.lab-btn-delete-tpl')) {
                if (await perguntar('Excluir modelo?', `Excluir o modelo "${t.name}" permanentemente?`, { confirmar: 'Sim, excluir', perigo: true })) {
                    try {
                        await deleteDoc(doc(db, t.dbPath, t.id));
                        this.templates.splice(index, 1);
                        renderTable();
                        this._renderTemplateSidebar();
                        Toast.success('Modelo excluído!');
                    } catch (err) { Toast.error('Erro ao excluir.'); console.error(err); }
                }
            }
        });
    }

    // ─────────────────────────────────────────────────────────────────
    // OPEN / RENDER
    // ─────────────────────────────────────────────────────────────────

    open(patientData, existingRequest = null) {
        this.patientData = patientData;
        if (existingRequest) {
            // Clona profundamente os exames para evitar mutar o original antes de salvar
            this.selectedExams = existingRequest.exams.map(e => ({ ...e }));
            this.render();
            // Após o render, preenche os campos adicionais
            setTimeout(() => {
                if (!this.container) return;
                const justif = this.container.querySelector('#lab-justification');
                if (justif) justif.value = existingRequest.justification || '';
                const obs = this.container.querySelector('#lab-obs');
                if (obs) obs.value = existingRequest.obs || '';
                if (existingRequest.destination) {
                    const destRadio = this.container.querySelector(`input[name="lab-destination"][value="${existingRequest.destination}"]`);
                    if (destRadio) destRadio.checked = true;
                }
                this._refreshSelectedList();
            }, 0);
        } else {
            this.selectedExams = [];
            this.render();

            // Restore saved draft (fields persist across saves without close)
            const draftKey = `draft_lab_${this.patientData?.id || 'novo'}`;
            const draft = this.soloMode ? null : JSON.parse(localStorage.getItem(draftKey) || 'null');   // médico sem unidade: sem rascunho
            if (draft) {
                if (Array.isArray(draft.selectedExams) && draft.selectedExams.length > 0) {
                    this.selectedExams = draft.selectedExams;
                    this._refreshSelectedList();
                }
                const justEl = this.container.querySelector('#lab-justification');
                const obsEl  = this.container.querySelector('#lab-obs');
                const destEl = draft.destination
                    ? this.container.querySelector(`input[name="lab-destination"][value="${draft.destination}"]`)
                    : null;
                if (justEl && draft.justification) justEl.value = draft.justification;
                if (obsEl  && draft.obs)           obsEl.value  = draft.obs;
                if (destEl)                        destEl.checked = true;
            }
        }
    }

    render() {
        const categoriesHtml = Object.entries(LAB_EXAM_CATEGORIES).map(([cat, exams]) => `
            <div class="mb-1">
                <button type="button" onclick="this.nextElementSibling.classList.toggle('hidden')"
                    class="w-full text-left px-3 py-1 bg-teal-50 hover:bg-teal-100 text-teal-800 font-bold text-xs rounded-lg border border-teal-200 transition flex justify-between items-center">
                    ${cat} <span class="text-[9px] text-teal-400 font-mono">${exams.length}</span> <span class="text-teal-400 text-sm">▾</span>
                </button>
                <div class="hidden mt-1 grid grid-cols-1 gap-0.5 pl-2">
                    ${exams.map(ex => `
                        <label class="flex items-center gap-2 cursor-pointer text-xs text-gray-700 py-0.5 px-2 hover:bg-gray-50 rounded group">
                            <input type="checkbox" class="lab-exam-check" value="${esc(ex.name)}" data-cat="${esc(cat)}" data-tuss="${ex.tuss || ''}" data-sus="${ex.sus || ''}" data-susnome="${esc(ex.susNome || '')}" onchange="window._labModalToggle(this)">
                            <span class="flex-1">${esc(ex.name)}</span>
                            <span class="text-[9px] text-gray-300 font-mono group-hover:text-teal-500 transition" title="${ex.sus ? 'SUS (SIGTAP): ' + esc(ex.susNome) : 'Sem código SUS no mapeamento'}">${ex.tuss || ''}${ex.sus ? ' · ' + ex.sus : ''}</span>
                        </label>`).join('')}
                </div>
            </div>`).join('');

        const html = `
        <div id="lab-exam-modal-overlay" class="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-[75] backdrop-blur-sm">
            <div id="lab-exam-card" class="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-gray-200 relative">
                <!-- Header -->
                <div id="lab-exam-header" class="bg-teal-600 text-white px-4 py-2 flex justify-between items-center flex-shrink-0">
                    <div>
                        <h2 class="text-lg font-bold">🔬 Solicitação de Exames <span class="text-xs font-semibold bg-teal-700 px-2 py-0.5 rounded-full align-middle">Laboratório</span></h2>
                        <p class="text-xs opacity-90 text-teal-100">Paciente: <strong>${this.patientData?.name || 'N/D'}</strong></p>
                    </div>
                    <div class="flex items-center gap-2">
                        <button id="lab-btn-open-templates" class="bg-teal-700 hover:bg-teal-800 text-white px-3 py-1.5 rounded text-xs font-bold transition flex items-center gap-1">📑 Modelos</button>
                        <button id="btn-close-lab-modal" class="text-teal-100 hover:text-white font-bold text-2xl p-1 rounded hover:bg-teal-700 transition">✕</button>
                    </div>
                </div>

                <div id="lab-exam-body" class="flex-1 overflow-y-auto p-3 grid grid-cols-1 lg:grid-cols-2 gap-3 bg-gray-50">

                    <!-- LEFT: Exam Picker -->
                    <div class="flex flex-col gap-2">
                        <div id="lab-mais-pedidos-box" class="hidden bg-white rounded-lg border border-gray-200 p-3">
                            <h3 class="text-xs font-bold text-gray-600 uppercase mb-2">⭐ Meus mais pedidos <span class="font-normal normal-case text-gray-400">(clique para adicionar)</span></h3>
                            <div id="lab-mais-pedidos" class="flex flex-wrap gap-1.5"></div>
                        </div>
                        <!-- Search by name or TUSS code -->
                        <div class="bg-white rounded-lg border border-gray-200 p-3">
                            <h3 class="text-xs font-bold text-gray-600 uppercase mb-1">Busca por Nome, Código TUSS ou SUS</h3>
                            <input type="text" id="lab-exam-search" oninput="window._labModalSearch(this.value)"
                                placeholder="Ex: hemograma, TSH, EAS, 40304361, tireoide… (Enter adiciona o primeiro)" autocomplete="off"
                                class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-teal-500 outline-none">
                            <p class="text-[10px] text-gray-400 mt-0.5">Catálogo TUSS (ANS) com ${LAB_RESTO.length + Object.values(LAB_EXAM_CATEGORIES).flat().length} exames e código SUS (SIGTAP) quando há correspondência segura.</p>
                            <div id="lab-search-results" class="mt-2 max-h-56 overflow-y-auto space-y-1"></div>
                        </div>

                        <!-- Custom exam (uma linha só) -->
                        <div class="bg-amber-50 rounded-lg border border-amber-200 p-2">
                            <h3 class="text-xs font-bold text-amber-700 uppercase mb-1">✏️ Exame Personalizado (Texto Livre)</h3>
                            <div class="flex gap-2">
                                <input type="text" id="lab-custom-exam-input"
                                    placeholder="Nome do exame..."
                                    class="flex-1 min-w-0 border border-amber-300 rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-amber-400 outline-none bg-white">
                                <input type="text" id="lab-custom-tuss-input"
                                    placeholder="TUSS (opcional)"
                                    class="w-36 border border-amber-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-amber-400 outline-none bg-white font-mono"
                                    maxlength="10">
                                <button type="button" id="lab-btn-add-custom"
                                    class="bg-amber-500 hover:bg-amber-600 text-white font-bold px-4 rounded-lg text-sm transition shadow-sm">+</button>
                            </div>
                        </div>

                        <!-- Categories -->
                        <div class="bg-white rounded-lg border border-gray-200 p-2 flex-1 overflow-y-auto max-h-[40vh]">
                            <h3 class="text-xs font-bold text-gray-600 uppercase mb-1">Categorias</h3>
                            ${categoriesHtml}
                        </div>
                    </div>

                    <!-- RIGHT: Selected List + Options -->
                    <div id="lab-coluna-direita" class="flex flex-col gap-2">
                        <!-- Selected exams -->
                        <div class="bg-white rounded-lg border border-gray-200 p-2 flex-1">
                            <div class="flex justify-between items-center mb-1">
                                <h3 class="text-xs font-bold text-gray-600 uppercase">
                                    Exames Selecionados <span id="lab-selected-count" class="text-teal-600 font-bold">0</span>
                                </h3>
                                <button type="button" id="lab-btn-save-template" class="text-[10px] bg-gray-100 hover:bg-teal-100 text-gray-600 hover:text-teal-700 px-2 py-1 rounded font-bold transition">💾 Salvar como Modelo</button>
                            </div>
                            <div id="lab-selected-list" class="min-h-[80px] max-h-[35vh] overflow-y-auto space-y-1">
                                <p class="text-xs text-gray-400 italic text-center py-4">Nenhum exame selecionado.</p>
                            </div>
                        </div>

                        <!-- Options -->
                        <div class="bg-white rounded-lg border border-gray-200 p-2 space-y-2">
                            <div>
                                <label class="text-xs font-bold text-gray-600 block mb-0.5">Justificativa / CID</label>
                                <input type="text" id="lab-justification"
                                    class="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
                                    placeholder="Ex: Investigação diagnóstica / J18.9">
                                <div class="relative mt-1">
                                    <input type="text" id="lab-cid-busca" autocomplete="off" placeholder="🔎 Buscar CID-10 (código ou nome) e inserir na justificativa"
                                        class="w-full border border-gray-200 rounded-lg p-1.5 text-xs focus:ring-2 focus:ring-teal-500 outline-none">
                                    <div id="lab-cid-lista" class="hidden absolute left-0 right-0 z-20 mt-1 max-h-52 overflow-y-auto border border-gray-200 rounded-lg bg-white shadow"></div>
                                </div>
                            </div>
                            <div>
                                <label class="text-xs font-bold text-gray-600 block mb-1">Destino</label>
                                <div class="flex gap-3">
                                    <label class="flex items-center gap-2 cursor-pointer text-sm">
                                        <input type="radio" name="lab-destination" value="interno" checked class="text-teal-600">
                                        <span class="font-medium text-gray-700">🏥 Interno</span>
                                    </label>
                                    <label class="flex items-center gap-2 cursor-pointer text-sm">
                                        <input type="radio" name="lab-destination" value="externo" class="text-teal-600">
                                        <span class="font-medium text-gray-700">📄 Externo</span>
                                    </label>
                                </div>
                            </div>
                            <div>
                                <label class="text-xs font-bold text-gray-600 block mb-0.5">Observações Gerais</label>
                                <textarea id="lab-obs" rows="2"
                                    class="w-full border border-gray-300 rounded-lg px-2 py-1 text-sm focus:ring-2 focus:ring-teal-500 outline-none resize-none"
                                    placeholder="Instruções de coleta, urgência, etc."></textarea>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Footer -->
                <div id="lab-exam-footer" class="bg-white border-t border-gray-200 px-4 py-2 flex justify-end gap-3 flex-shrink-0">
                    <button id="btn-cancel-lab" class="px-4 py-2 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded transition">Cancelar</button>
                    <button id="btn-save-print-lab" class="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold rounded shadow transition flex items-center gap-2">
                        🖨️ Salvar e Imprimir
                    </button>
                    <button id="btn-save-lab" class="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold rounded shadow transition flex items-center gap-2">
                        💾 Salvar
                    </button>
                </div>

                <!-- Template Sidebar -->
                <div id="lab-template-sidebar-backdrop" class="hidden fixed inset-0 bg-black bg-opacity-30 z-[76]"></div>
                <div id="lab-template-sidebar" class="fixed top-0 right-0 h-full w-[380px] bg-white shadow-2xl z-[77] transform translate-x-full transition-transform duration-300 ease-in-out flex flex-col border-l border-gray-200">
                    <div class="bg-teal-600 text-white p-4 flex justify-between items-center flex-shrink-0">
                        <h3 class="font-bold text-sm">📑 Modelos de Exames Lab.</h3>
                        <button id="lab-btn-close-templates" class="text-teal-200 hover:text-white text-xl">✕</button>
                    </div>
                    <div class="p-3 border-b bg-gray-50 flex-shrink-0">
                        <input type="text" id="lab-input-search-templates" placeholder="Buscar modelo..."
                            class="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:ring-2 focus:ring-teal-500">
                    </div>
                    <div class="p-3 flex-shrink-0 border-b flex gap-2">
                        <button id="lab-btn-manage-templates" class="flex-1 text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 py-2 rounded font-bold transition">⚙️ Gerenciar</button>
                    </div>
                    <div id="lab-template-list-container" class="flex-1 overflow-y-auto p-3 custom-scrollbar"></div>
                </div>
            </div>
        </div>`;

        this.container = document.createElement('div');
        this.container.innerHTML = html;
        document.body.appendChild(this.container);

        this._bindGlobals();
        this._bindEvents();
        if (this.soloMode) {
            this.container.querySelector('#lab-btn-save-template')?.classList.add('hidden');   // o botão "Modelos" do topo abre os modelos pessoais do médico (ModelosExameDialog)
            this.container.querySelector('#lab-btn-open-templates')?.addEventListener('click', () => abrirModelosExame({
                uid: this.userId, tipo: 'lab',
                obterEstado: () => ({ itens: this.selectedExams, justification: this.container.querySelector('#lab-justification')?.value.trim() || '', obs: this.container.querySelector('#lab-obs')?.value.trim() || '' }),
                aplicar: (m) => this._aplicarModeloPessoal(m),
            }));
            // Página inteira, como a receita, o atestado e o pedido de imagem (CSS em prescricao.html); volta ao fechar
            document.body.classList.add('lab-page-on');
            window.scrollTo(0, 0);
            this._carregarMaisPedidos();
            // Sem unidade não há laboratório "interno": o pedido sai sempre como externo (o bloco Destino some)
            const ext = this.container.querySelector('input[name="lab-destination"][value="externo"]');
            if (ext) { ext.checked = true; ext.closest('label')?.parentElement?.parentElement?.classList.add('hidden'); }
        } else {
            this._renderTemplateSidebar();
        }
    }

    // ─────────────────────────────────────────────────────────────────
    // GLOBAL FUNCTIONS (inline handlers)
    // ─────────────────────────────────────────────────────────────────

    _bindGlobals() {
        window._labModalToggle = (checkbox) => {
            const name = checkbox.value;
            const cat  = checkbox.dataset.cat;
            const tuss = checkbox.dataset.tuss || '';
            const sus = checkbox.dataset.sus || '';
            const susNome = checkbox.dataset.susnome || '';
            const mesmo = (e) => e.name === name && (e.tuss || '') === tuss;
            if (checkbox.checked) {
                if (!this.selectedExams.some(mesmo)) {
                    this.selectedExams.push({ name, tuss, sus, susNome, category: cat, observation: '', isCustom: false });
                }
            } else {
                this.selectedExams = this.selectedExams.filter(e => !mesmo(e));
            }
            this._refreshSelectedList();
        };

        window._labModalSearch = (term) => {
            const container = document.getElementById('lab-search-results');
            if (!container) return;
            if (!term.trim()) { container.innerHTML = ''; return; }

            const { achados: results, total, corrigidoPara } = buscarExames(ALL_EXAMS_FLAT, term, { vocab: VOCAB, limite: 60 });
            const todos = { length: total };
            this._ultimosAchados = results;
            const pacotes = buscarPacotes(LAB_PACOTES, term);
            const porTuss = new Map(ALL_EXAMS_FLAT.map(e => [e.tuss, e]));
            const htmlPacotes = pacotes.map(pk => `
                <div class="flex items-center gap-2 text-xs py-1.5 px-2 bg-amber-50 border border-amber-200 rounded mb-1" data-pacote="${esc(pk.id)}">
                    <span class="flex-1"><b>${pk.k === 'modelo' ? '📋' : '📦'} ${esc(pk.n)}</b>${pk.k === 'modelo' && !pk.rev ? ' <span class="text-amber-700">(a conferir)</span>' : ''} <span class="text-gray-500">(${pk.t.length} exames: ${esc(pk.t.map(c => porTuss.get(c)?.name || c).join(', '))})</span></span>
                    <button type="button" class="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-600 text-white font-bold" onclick="window._labAddPacote('${esc(pk.id)}')">Adicionar todos</button>
                </div>`).join('');
            if (!results.length && !pacotes.length) {
                container.innerHTML = '<p class="text-xs text-gray-400 italic">Nenhum resultado no catálogo.</p>';
                return;
            }
            const aviso = corrigidoPara ? `<p class="text-[10px] text-amber-700 px-2 py-1">Nada com "${esc(term)}". Mostrando resultados para <b>${esc(corrigidoPara)}</b>.</p>` : '';
            container.innerHTML = aviso + htmlPacotes + results.map((e, i) => `
                <label class="flex items-center gap-2 cursor-pointer text-xs text-gray-700 py-1.5 px-2 hover:bg-teal-50 rounded group${i === 0 ? ' bg-teal-50/60' : ''}" ${i === 0 ? 'data-primeiro' : ''}>
                    <input type="checkbox" value="${esc(e.name)}" data-cat="${esc(e.category)}" data-tuss="${e.tuss || ''}" data-sus="${e.sus || ''}" data-susnome="${esc(e.susNome || '')}" onchange="window._labModalToggle(this)" ${this.selectedExams.some(s => s.name === e.name && (s.tuss || '') === e.tuss) ? 'checked' : ''}>
                    <span class="flex-1" title="${esc(e.nomeTuss || '')}">${esc(e.name)}</span>
                    <span class="text-[9px] text-gray-400 font-mono group-hover:text-teal-600" title="${e.sus ? 'SUS (SIGTAP): ' + esc(e.susNome) : 'Sem código SUS no mapeamento'}">${e.tuss || ''}${e.sus ? ' · SUS ' + e.sus : ''}</span>
                </label>`).join('') + (todos.length > results.length ? `<p class="text-[10px] text-gray-400 italic px-2 py-1">Mostrando ${results.length} de ${todos.length}. Digite mais para refinar.</p>` : '');
        };

        // Pacote: adiciona de uma vez todos os exames dele que existem no catálogo (sem repetir o que já está na lista)
        window._labAddPacote = (id) => {
            const pk = LAB_PACOTES.find(p => p.id === id);
            if (!pk) return;
            const porTuss = new Map(ALL_EXAMS_FLAT.map(e => [e.tuss, e]));
            let novos = 0;
            for (const c of pk.t) {
                const e = porTuss.get(c);
                if (!e || this.selectedExams.some(x => x.name === e.name && (x.tuss || '') === e.tuss)) continue;
                this.selectedExams.push({ name: e.name, tuss: e.tuss, sus: e.sus || '', susNome: e.susNome || '', category: e.category, observation: '', isCustom: false });
                novos++;
            }
            this._refreshSelectedList();
            if (pk.k === 'modelo') {   // modelo de protocolo: preenche a justificativa/CID se estiver vazia (o médico pode editar)
                const j = this.container.querySelector('#lab-justification');
                const txt = textoIndicacao(pk);
                if (j && !j.value.trim() && txt) j.value = txt;
            }
            Toast.success(novos ? `Pacote "${pk.n}": ${novos} exame(s) adicionado(s).` : `Pacote "${pk.n}": os exames já estavam na lista.`);
        };

        window._labRemoveSelected = (idx) => {
            const removido = this.selectedExams[idx];
            this.selectedExams.splice(idx, 1);
            if (removido) {
                this.container?.querySelectorAll('input[data-tuss]').forEach(cb => {
                    if (cb.value === removido.name && (cb.dataset.tuss || '') === (removido.tuss || '')) cb.checked = false;
                });
            }
            this._refreshSelectedList();
        };

        window._labMoveItem = (idx, dir) => {
            const newIdx = idx + dir;
            if (newIdx < 0 || newIdx >= this.selectedExams.length) return;
            [this.selectedExams[idx], this.selectedExams[newIdx]] = [this.selectedExams[newIdx], this.selectedExams[idx]];
            this._refreshSelectedList();
        };

        window._labEditObs = async (idx) => {
            const item = this.selectedExams[idx];
            if (!item) return;
            const obs = await pedirTexto('Observação para este exame', item.observation || '', { placeholder: 'Ex.: em jejum de 12 h' });
            if (obs !== null && obs !== undefined) {
                item.observation = String(obs).trim();
                this._refreshSelectedList();
            }
        };
    }

    // ─────────────────────────────────────────────────────────────────
    // SELECTED LIST UI
    // ─────────────────────────────────────────────────────────────────

    _refreshSelectedList() {
        const container = this.container?.querySelector('#lab-selected-list');
        const count = this.container?.querySelector('#lab-selected-count');
        if (!container) return;
        if (count) count.textContent = this.selectedExams.length;

        if (!this.selectedExams.length) {
            container.innerHTML = '<p class="text-xs text-gray-400 italic text-center py-4">Nenhum exame selecionado.</p>';
            return;
        }

        container.innerHTML = this.selectedExams.map((e, i) => {
            const bgClass = e.isCustom ? 'bg-amber-50 border-amber-200' : 'bg-teal-50 border-teal-100';
            const catLabel = e.isCustom
                ? '<span class="text-amber-500 text-[10px] font-bold">✏️ Personalizado</span>'
                : `<span class="text-gray-400 text-[10px]">${e.category}</span>`;
            const tussLabel = (e.tuss ? `<span class="text-[9px] font-mono text-teal-500 bg-teal-50 border border-teal-200 px-1 rounded ml-1">${esc(e.tuss)}</span>` : '')
                + (e.sus ? `<span class="text-[9px] font-mono text-blue-600 bg-blue-50 border border-blue-200 px-1 rounded ml-1" title="${esc(e.susNome || '')}">SUS ${esc(e.sus)}</span>` : '');
            const ult = this.ultimoResultado ? this.ultimoResultado(e) : '';
            const ultLabel = ult ? `<span class="text-[10px] text-indigo-600 ml-1" title="Resultado já lançado na aba Resultados (só informa)">↺ ${esc(ult)}</span>` : '';
            const obsDisplay = e.observation ? `<div class="text-[10px] text-gray-500 italic mt-0.5 truncate max-w-[320px]">📝 ${e.observation}</div>` : '';

            return `
            <div class="flex items-center gap-1 ${bgClass} border rounded px-2 py-0.5 text-xs group" draggable="true"
                 ondragstart="window._labDragStart(event, ${i})" ondragover="event.preventDefault()" ondrop="window._labDrop(event, ${i})">
                <div class="flex flex-col gap-0.5 opacity-50 group-hover:opacity-100 transition mr-1">
                    <button type="button" onclick="window._labMoveItem(${i}, -1)" class="text-[10px] text-gray-400 hover:text-teal-600 leading-none"${i === 0 ? ' disabled' : ''}>▲</button>
                    <button type="button" onclick="window._labMoveItem(${i}, 1)" class="text-[10px] text-gray-400 hover:text-teal-600 leading-none"${i === this.selectedExams.length - 1 ? ' disabled' : ''}>▼</button>
                </div>
                <div class="flex-1 min-w-0">
                    <div class="flex items-baseline gap-1 min-w-0"><span class="text-gray-800 font-medium truncate" title="${esc(e.name)}">${esc(e.name)}</span><span class="flex-none whitespace-nowrap">${tussLabel}</span>${ultLabel}<span class="flex-none ml-auto pl-1">${catLabel}</span></div>
                    ${obsDisplay}
                </div>
                <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                    <button type="button" onclick="window._labEditObs(${i})" class="text-blue-400 hover:text-blue-600 p-0.5 rounded hover:bg-blue-50" title="Observação">✏️</button>
                    <button type="button" onclick="window._labRemoveSelected(${i})" class="text-red-400 hover:text-red-600 p-0.5 rounded hover:bg-red-50" title="Remover">🗑️</button>
                </div>
            </div>`;
        }).join('');

        window._labDragStart = (e, idx) => { this._dragIdx = idx; e.dataTransfer.effectAllowed = 'move'; };
        window._labDrop = (e, targetIdx) => {
            e.preventDefault();
            if (this._dragIdx === null || this._dragIdx === targetIdx) return;
            const [moved] = this.selectedExams.splice(this._dragIdx, 1);
            this.selectedExams.splice(targetIdx, 0, moved);
            this._dragIdx = null;
            this._refreshSelectedList();
        };
    }

    // ─────────────────────────────────────────────────────────────────
    // MAIS PEDIDOS, ENTER NA BUSCA E CID-10
    // ─────────────────────────────────────────────────────────────────

    /** Exames que o médico mais pediu (do histórico de pedidos de laboratório), em botões de um clique. */
    async _carregarMaisPedidos() {
        try {
            const { listarExamesRecentes } = await import('../services/medicoSoloService.js');
            const registros = await listarExamesRecentes(this.userId, 200);
            if (!this.container?.isConnected) return;
            const lista = maisPedidos(registros, 8);
            if (!lista.length) return;
            this._maisPedidos = lista;
            const box = this.container.querySelector('#lab-mais-pedidos-box');
            this.container.querySelector('#lab-mais-pedidos').innerHTML = lista.map((e, i) =>
                `<button type="button" data-mais="${i}" onclick="window._labMaisPedido(${i})" class="px-2.5 py-1 rounded-full border text-xs font-bold bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-600 hover:text-white transition" title="Pedido ${e.vezes}× · ${esc(e.name)}">${esc(e.name.length > 38 ? e.name.slice(0, 36) + '…' : e.name)}</button>`).join('');
            box.classList.remove('hidden');
            window._labMaisPedido = (i) => {
                const e = this._maisPedidos?.[i];
                if (!e) return;
                if (this.selectedExams.some(x => x.name === e.name && (x.tuss || '') === e.tuss)) return Toast.info('Esse exame já está no pedido.');
                this.selectedExams.push({ name: e.name, tuss: e.tuss, sus: e.sus, susNome: e.susNome, category: e.category, observation: '', isCustom: false });
                this._refreshSelectedList();
            };
        } catch (e) { console.warn('[Exame] mais pedidos:', e?.message); }
    }

    /** Enter na busca adiciona o primeiro exame achado, limpa o campo e mantém o cursor nele (para digitar o próximo). */
    _ligarBuscaEnter() {
        const input = this.container.querySelector('#lab-exam-search');
        if (!input) return;
        input.addEventListener('keydown', (ev) => {
            if (ev.key !== 'Enter') return;
            ev.preventDefault();
            const e = (this._ultimosAchados || [])[0];
            if (!e) return;
            if (this.selectedExams.some(x => x.name === e.name && (x.tuss || '') === (e.tuss || ''))) { Toast.info('Esse exame já está no pedido.'); return; }
            this.selectedExams.push({ name: e.name, tuss: e.tuss || '', sus: e.sus || '', susNome: e.susNome || '', category: e.category, observation: '', isCustom: false });
            this._refreshSelectedList();
            input.value = ''; this._ultimosAchados = [];
            const res = this.container.querySelector('#lab-search-results'); if (res) res.innerHTML = '';
            input.focus();
        });
    }

    /** Busca CID-10 no catálogo oficial; escolher insere o código na justificativa (o médico edita). */
    _ligarCid() {
        const input = this.container.querySelector('#lab-cid-busca');
        const lista = this.container.querySelector('#lab-cid-lista');
        if (!input || !lista) return;
        let timer = null; let seq = 0;
        const fechar = () => { seq++; lista.classList.add('hidden'); };
        input.addEventListener('input', () => {
            clearTimeout(timer);
            const termo = input.value.trim();
            if (termo.length < 3) return fechar();
            const meu = ++seq;
            timer = setTimeout(async () => {
                let achados = [];
                try { achados = await searchCid10(termo); } catch (e) { console.warn('[Exame] CID-10:', e); }
                if (meu !== seq) return;
                lista.innerHTML = achados.length
                    ? achados.map((c, i) => `<div class="px-3 py-1.5 hover:bg-teal-50 cursor-pointer border-b border-gray-100 text-xs" data-i="${i}"><b class="font-mono text-teal-700">${esc(c.code)}</b> ${esc(c.name)}</div>`).join('')
                    : '<p class="px-3 py-2 text-xs text-gray-400 italic">Nenhum CID encontrado.</p>';
                lista._achados = achados;
                lista.classList.remove('hidden');
            }, 250);
        });
        lista.addEventListener('mousedown', (ev) => {
            const linha = ev.target.closest('[data-i]');
            if (!linha) return;
            ev.preventDefault();
            const cid = lista._achados[Number(linha.dataset.i)];
            const just = this.container.querySelector('#lab-justification');
            if (just) just.value = inserirCidNaJustificativa(just.value, cid);
            input.value = '';
            fechar();
        });
        input.addEventListener('blur', () => setTimeout(fechar, 150));
        input.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fechar(); });
    }

    // ─────────────────────────────────────────────────────────────────
    // EVENT BINDINGS
    // ─────────────────────────────────────────────────────────────────

    _bindEvents() {
        const close = () => {
            delete window._labModalToggle; delete window._labModalSearch;
            delete window._labRemoveSelected; delete window._labMoveItem;
            delete window._labEditObs; delete window._labDragStart; delete window._labDrop; delete window._labMaisPedido;
            document.body.classList.remove('lab-page-on');
            this.container.remove();
        };
        this.container.querySelector('#btn-close-lab-modal').onclick = close;
        this.container.querySelector('#btn-cancel-lab').onclick = close;
        this.container.querySelector('#lab-exam-modal-overlay').onclick = (e) => { if (e.target.id === 'lab-exam-modal-overlay' && !this.soloMode) close(); };   // em página inteira, clicar ao lado não pode perder o pedido

        // Save buttons
        this.container.querySelector('#btn-save-lab').onclick = () => this._handleSave(false, close);
        this.container.querySelector('#btn-save-print-lab').onclick = () => this._handleSave(true, close);
        if (this.soloMode) import('./PrintUtils.js').then(({ PrintUtils }) => PrintUtils.inserirBotaoEnviar(this.container.querySelector('#btn-save-print-lab'), () => this._handleSave(true, close, true)));

        this._ligarBuscaEnter();
        this._ligarCid();

        // Custom exam with optional TUSS
        const customInput = this.container.querySelector('#lab-custom-exam-input');
        const customTussInput = this.container.querySelector('#lab-custom-tuss-input');
        const addCustom = () => {
            const name = customInput.value.trim();
            if (!name) return Toast.error('Digite o nome do exame.');
            if (this.selectedExams.some(e => e.name.toLowerCase() === name.toLowerCase())) {
                return Toast.info('Exame já adicionado.');
            }
            const tuss = customTussInput.value.trim();
            this.selectedExams.push({ name, tuss, category: 'Personalizado', observation: '', isCustom: true });
            this._refreshSelectedList();
            customInput.value = '';
            customTussInput.value = '';
            Toast.success('Exame personalizado adicionado!');
        };
        this.container.querySelector('#lab-btn-add-custom').onclick = addCustom;
        customInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } });

        // Save as template
        this.container.querySelector('#lab-btn-save-template').onclick = () => this._handleSaveTemplate();

        // Template sidebar
        const sidebar = this.container.querySelector('#lab-template-sidebar');
        const backdrop = this.container.querySelector('#lab-template-sidebar-backdrop');

        const openSidebar = () => {
            if (sidebar) sidebar.classList.remove('translate-x-full');
            if (backdrop) backdrop.classList.remove('hidden');
            this._renderTemplateSidebar();
        };
        const closeSidebar = () => {
            if (sidebar) sidebar.classList.add('translate-x-full');
            if (backdrop) backdrop.classList.add('hidden');
        };

        if (!this.soloMode) this.container.querySelector('#lab-btn-open-templates')?.addEventListener('click', openSidebar);
        this.container.querySelector('#lab-btn-close-templates')?.addEventListener('click', closeSidebar);
        backdrop?.addEventListener('click', closeSidebar);

        this.container.querySelector('#lab-btn-manage-templates')?.addEventListener('click', () => this._openTemplateManager());

        const searchInput = this.container.querySelector('#lab-input-search-templates');
        if (searchInput) searchInput.addEventListener('input', (e) => this._renderTemplateSidebar(e.target.value));

        // Template apply (event delegation)
        const templateContainer = this.container.querySelector('#lab-template-list-container');
        if (templateContainer) {
            templateContainer.addEventListener('click', async (e) => {
                const row = e.target.closest('.lab-template-row');
                if (!row) return;

                if (e.target.closest('.lab-template-header') && !e.target.closest('.btn-apply-lab-template')) {
                    const preview = row.querySelector('.lab-template-preview');
                    const icon = row.querySelector('.lab-icon-expand');
                    if (preview.classList.contains('hidden')) {
                        preview.classList.remove('hidden');
                        icon?.classList.add('rotate-180');
                    } else {
                        preview.classList.add('hidden');
                        icon?.classList.remove('rotate-180');
                    }
                    return;
                }

                if (e.target.closest('.btn-apply-lab-template')) {
                    const templateId = row.dataset.id;
                    const t = this.templates.find(tp => tp.id === templateId);
                    if (!t || !t.items) return;

                    let merged = 0;
                    for (const item of t.items) {
                        if (!this.selectedExams.some(e => e.name.toLowerCase() === item.name.toLowerCase())) {
                            this.selectedExams.push({
                                name: item.name, tuss: item.tuss || '', sus: item.sus || '', susNome: item.susNome || '',
                                category: item.category || 'Modelo',
                                observation: item.observation || '',
                                isCustom: !!item.isCustom
                            });
                            merged++;
                        }
                    }
                    this._refreshSelectedList();
                    Toast.success(`Modelo aplicado! +${merged} exames (${t.items.length - merged} duplicados ignorados).`);
                    closeSidebar();

                    try {
                        await updateDoc(doc(db, t.dbPath, templateId), { usageCount: increment(1) });
                        this.loadTemplates();
                    } catch (err) { console.error('[LabExamModal] increment usage:', err); }
                }
            });
        }
    }

    // ─────────────────────────────────────────────────────────────────
    // SAVE — persists { name, tuss, category, observation, isCustom }
    // ─────────────────────────────────────────────────────────────────

    /** Médico sem unidade: usa um modelo pessoal (soma os exames sem repetir; preenche justificativa e observações se estiverem vazias). */
    _aplicarModeloPessoal(m) {
        const novos = (m.itens || []).map(i => ({ name: i.name || '', tuss: i.tuss || '', sus: i.sus || '', susNome: i.susNome || '', category: i.category || 'Modelo', observation: i.observation || '', isCustom: !!i.isCustom }));
        const r = juntarItens(this.selectedExams, novos);
        this.selectedExams.splice(0, this.selectedExams.length, ...r.lista);
        const just = this.container.querySelector('#lab-justification');
        const obs = this.container.querySelector('#lab-obs');
        if (just && !just.value.trim() && m.justification) just.value = m.justification;
        if (obs && !obs.value.trim() && m.obs) obs.value = m.obs;
        this._refreshSelectedList();
        Toast.success(`Modelo "${m.name}": +${r.adicionados} exame(s)${r.repetidos ? ` (${r.repetidos} já estavam no pedido)` : ''}.`);
    }

    _handleSave(andPrint, close, enviar = false) {
        if (!this.selectedExams.length) { Toast.error('Selecione pelo menos um exame.'); return; }

        const justification = this.container.querySelector('#lab-justification')?.value.trim() || '';
        const obs = this.container.querySelector('#lab-obs')?.value.trim() || '';
        const destination = this.container.querySelector('input[name="lab-destination"]:checked')?.value || 'externo';

        const request = {
            exams: this.selectedExams.map(e => ({
                name: e.name,
                tuss: e.tuss || '',
                sus: e.sus || '',
                susNome: e.susNome || '',
                category: e.category || 'Personalizado',
                observation: e.observation || '',
                isCustom: !!e.isCustom
            })),
            justification, obs, destination,
            createdAt: new Date().toISOString(),
            patient: {
                name: this.patientData?.name || '',
                birthdate: this.patientData?.birthdate || '',
                gender: this.patientData?.gender || '',
                cpf: this.patientData?.cpf || '',
                cns: this.patientData?.cns || '',
                address: this.patientData?.address || ''
            }
        };

        if (typeof this.onSave === 'function') this.onSave(request);

        // Persist draft so fields survive save without close
        const draftKey = `draft_lab_${this.patientData?.id || 'novo'}`;
        if (!this.soloMode) localStorage.setItem(draftKey, JSON.stringify({ selectedExams: this.selectedExams, justification, obs, destination }));
        Toast.success('Exames laboratoriais salvos! ✅');

        if (andPrint) {
            const config = window.state?.config || this.institutionData;
            Promise.all([
                import('./LabExamView.js'),
                import('./PrintUtils.js')
            ]).then(([{ LabExamView }, { PrintUtils }]) => {
                const html = LabExamView.getPrintHTML(this.printNameMode ? { ...request, patient: { ...request.patient, name: nomeParaImpressao(request.patient?.name, this.printNameMode) } } : request, config, window.state?.user || {});
                const ctxEnvio = this.soloMode ? { tipo: 'exame', resumo: resumoDeExames('lab', request), enviarDireto: enviar, paciente: { id: this.patientData?.id, name: request.patient?.name || this.patientData?.name || '' } } : null;
                PrintUtils.openPrintWindow(html, ctxEnvio);
            }).catch(() => {});
        }
    }
}
