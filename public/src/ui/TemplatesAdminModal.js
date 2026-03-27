// src/ui/TemplatesAdminModal.js
// Módulo de Gestão de Modelos e Snippets com governança clínica.
// Suporta três escopos: Sistema (sys_admin), Unidade (admin/diretor), Pessoal.
// Audit trail em Firestore. Editor Quill com sidebar de tags @{}.

import {
    collection, addDoc, getDocs, setDoc, updateDoc, deleteDoc,
    doc, serverTimestamp, query, where, orderBy
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { db, state } from '../core/firebaseConfig.js';
import { doctorTemplateEngine } from '../services/DoctorTemplateEngine.js';
import { Toast } from './toast.js';

// ── Variáveis disponíveis como tags ──────────────────────────────────────────
const ALL_VARS = [
    { key: 'nome',          label: 'Nome do paciente' },
    { key: 'anos',          label: 'Idade (anos)' },
    { key: 'peso',          label: 'Peso (kg)' },
    { key: 'sexo',          label: 'Sexo (M/F)' },
    { key: 'sexo_extenso',  label: 'Sexo extenso' },
    { key: 'pa',            label: 'PA (mmHg)' },
    { key: 'fc',            label: 'FC (bpm)' },
    { key: 'fr',            label: 'FR (irpm)' },
    { key: 'temp',          label: 'Temperatura' },
    { key: 'spo2',          label: 'SpO2 (%)' },
    { key: 'hgt',           label: 'HGT (mg/dL)' },
    { key: 'glasgow',       label: 'Glasgow (total)' },
    { key: 'cns',           label: 'CNS' },
    { key: 'cpf',           label: 'CPF' },
    { key: 'data',          label: 'Data atual' },
    { key: 'queixa',        label: 'Queixa principal' },
    { key: 'alergias',      label: 'Alergias' },
    { key: 'comorbidades',  label: 'Comorbidades' },
];

const SECTION_LABELS = {
    subjective: 'Subjetivo (S)',
    objective:  'Objetivo (O)',
    urgency:    'Urgência',
    any:        'Qualquer seção',
};

const SCOPE_BADGE = {
    system:   'bg-purple-100 text-purple-700 border-purple-200',
    clinic:   'bg-blue-100   text-blue-700   border-blue-200',
    personal: 'bg-green-100  text-green-700  border-green-200',
};
const SCOPE_EMOJI = { system: '🟣', clinic: '🔵', personal: '🟢' };

export class TemplatesAdminModal {
    constructor(userId) {
        this.userId     = userId;
        this.container  = null;
        this._quill     = null;
        this._isDirty   = false;

        // Data
        this._templates = { section: [], bundle: [], snippet: [] };
        this._audit     = [];

        // UI state
        this._activeTab   = 'section';   // 'section' | 'bundle' | 'snippet'
        this._activeScope = 'all';       // 'all' | 'system' | 'clinic' | 'personal'
        this._searchTerm  = '';
        this._editingId   = null;        // Firestore doc id being edited
        this._editingScope = null;

        // Formula preview test weight
        this._testPeso = 70;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Public API
    // ─────────────────────────────────────────────────────────────────────────

    async open(opts = {}) {
        if (this.container) this.close();
        this._activeTab   = opts.tab   || 'section';
        this._activeScope = opts.scope || 'all';

        this._render();
        this._bindEvents();
        await this._loadAll();
        this._renderList();
        this._showEmptyEditor();
    }

    close() {
        if (this._quill) { this._quill = null; }
        this.container?.remove();
        this.container = null;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Permission
    // ─────────────────────────────────────────────────────────────────────────

    _canEditScope(scope) {
        if (scope === 'system') return !!state.permissions?.is_sys_admin;
        if (scope === 'clinic') {
            if (state.permissions?.is_sys_admin) return true;
            const role = (window._ctxSelectedRole?.name || '').toLowerCase();
            const adminRoles = ['admin', 'diretor', 'gestor', 'gerente',
                                'clinical_director', 'unit_admin'];
            return adminRoles.some(r => role.includes(r));
        }
        return true; // personal — always editable by owner
    }

    _isAdmin() {
        return this._canEditScope('clinic');
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Firestore — Load
    // ─────────────────────────────────────────────────────────────────────────

    async _loadAll() {
        const estId = state.establishmentId;
        if (!estId) return;

        const safe = (p) => p.catch(e => { console.warn('[TemplatesAdmin] load warn:', e); return { docs: [] }; });

        const [sysSection, instSection, sysBundle, instBundle, instSnippet] = await Promise.all([
            safe(getDocs(query(collection(db, 'system_doctor_section_templates'), orderBy('usageCount', 'desc')))),
            safe(getDocs(query(collection(db, `institutions/${estId}/doctor_section_templates`), orderBy('usageCount', 'desc')))),
            safe(getDocs(query(collection(db, 'system_doctor_consultation_templates'), orderBy('usageCount', 'desc')))),
            safe(getDocs(query(collection(db, `institutions/${estId}/doctor_consultation_templates`), orderBy('usageCount', 'desc')))),
            safe(getDocs(query(collection(db, `institutions/${estId}/doctor_snippets`), orderBy('trigger')))),
        ]);

        const toObj = (snap, scope) => snap.docs.map(d => ({ id: d.id, ...d.data(), scope: d.data().scope || scope }));

        this._templates.section = [
            ...toObj(sysSection,  'system'),
            ...toObj(instSection, 'clinic'),
        ].filter(t => t.scope !== 'personal' || t.createdBy === state.user?.uid);

        this._templates.bundle = [
            ...toObj(sysBundle,  'system'),
            ...toObj(instBundle, 'clinic'),
        ].filter(t => t.scope !== 'personal' || t.createdBy === state.user?.uid);

        this._templates.snippet = toObj(instSnippet, 'clinic')
            .filter(t => t.scope !== 'personal' || t.createdBy === state.user?.uid);

        // Expose snippets globally for DoctorSOAPEditor live update
        window._doctorSnippets = this._templates.snippet;
        window._soapEditors?.subjective?._updateSnippets?.(window._doctorSnippets);
        window._soapEditors?.objective?._updateSnippets?.(window._doctorSnippets);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Render — Shell
    // ─────────────────────────────────────────────────────────────────────────

    _render() {
        this.container = document.createElement('div');
        this.container.id = 'templates-admin-overlay';
        this.container.className = 'fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4';

        this.container.innerHTML = `
        <div class="bg-white rounded-2xl shadow-2xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden">

            <!-- HEADER -->
            <div class="flex items-center justify-between px-6 py-4 border-b bg-gradient-to-r from-indigo-600 to-indigo-700 rounded-t-2xl">
                <div class="flex items-center gap-3">
                    <svg class="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/></svg>
                    <h2 class="text-lg font-bold text-white">Gerenciar Modelos e Snippets</h2>
                </div>
                <button id="tpl-admin-close" class="text-white/70 hover:text-white transition p-1 rounded-lg hover:bg-white/10">
                    <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
                </button>
            </div>

            <!-- TABS + SCOPE FILTERS -->
            <div class="flex items-center justify-between px-6 py-3 bg-gray-50 border-b flex-wrap gap-2">
                <!-- Type tabs -->
                <div class="flex gap-1 bg-white border rounded-lg p-1">
                    ${['section','bundle','snippet'].map(t => `
                    <button data-tab="${t}" class="tpl-tab-btn px-3 py-1.5 rounded text-xs font-bold transition
                        ${this._activeTab === t ? 'bg-indigo-600 text-white shadow' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-100'}">
                        ${t === 'section' ? '📝 Seção' : t === 'bundle' ? '📋 Bundle' : '⚡ Snippet'}
                    </button>`).join('')}
                </div>
                <!-- Scope filters -->
                <div class="flex gap-1">
                    ${['all','system','clinic','personal'].map(s => `
                    <button data-scope="${s}" class="tpl-scope-btn px-3 py-1.5 rounded-lg text-xs font-bold border transition
                        ${this._activeScope === s ? 'bg-indigo-50 border-indigo-300 text-indigo-700' : 'border-gray-200 text-gray-500 hover:border-gray-300'}">
                        ${s === 'all' ? '🔍 Todos' : s === 'system' ? '🟣 Sistema' : s === 'clinic' ? '🔵 Unidade' : '🟢 Pessoal'}
                    </button>`).join('')}
                </div>
            </div>

            <!-- BODY: two panels -->
            <div class="flex flex-1 overflow-hidden min-h-0">

                <!-- LEFT: List panel -->
                <div class="w-72 flex-shrink-0 border-r flex flex-col bg-gray-50 min-h-0">
                    <div class="px-3 pt-3 pb-2 border-b bg-white space-y-2">
                        <input id="tpl-search" type="text" placeholder="Buscar modelos..."
                            class="w-full text-sm px-3 py-1.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400">
                        <button id="tpl-new-btn"
                            class="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-2 rounded-lg transition flex items-center justify-center gap-1.5">
                            <svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
                            Novo Modelo
                        </button>
                    </div>
                    <div id="tpl-list" class="flex-1 overflow-y-auto p-2 space-y-1">
                        <div class="text-center text-gray-400 text-sm py-8">Carregando...</div>
                    </div>
                </div>

                <!-- RIGHT: Editor panel -->
                <div id="tpl-editor-panel" class="flex-1 flex overflow-hidden min-h-0">
                    <!-- Editor area -->
                    <div class="flex-1 flex flex-col overflow-y-auto p-5 space-y-4">
                        <!-- Empty state -->
                        <div id="tpl-empty-state" class="flex-1 flex flex-col items-center justify-center text-gray-400 py-16">
                            <svg class="h-14 w-14 mb-3 opacity-30" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                            <p class="font-medium">Selecione um modelo ou crie um novo</p>
                        </div>

                        <!-- Editor form (hidden initially) -->
                        <div id="tpl-form" class="hidden space-y-4">
                            <!-- Row 1: Name + Section/Trigger + Scope -->
                            <div class="flex flex-wrap gap-3">
                                <div class="flex-1 min-w-[200px]">
                                    <label class="block text-xs font-bold text-gray-600 mb-1">Nome</label>
                                    <input id="tpl-name" type="text" placeholder="Ex: Exame Físico Normal"
                                        class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none">
                                </div>
                                <div id="tpl-section-wrap" class="w-44">
                                    <label class="block text-xs font-bold text-gray-600 mb-1">Seção</label>
                                    <select id="tpl-section"
                                        class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none bg-white">
                                        ${Object.entries(SECTION_LABELS).map(([v,l]) => `<option value="${v}">${l}</option>`).join('')}
                                    </select>
                                </div>
                                <div id="tpl-trigger-wrap" class="w-36 hidden">
                                    <label class="block text-xs font-bold text-gray-600 mb-1">Gatilho /</label>
                                    <input id="tpl-trigger" type="text" placeholder="cardio"
                                        class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none">
                                </div>
                                <div class="w-36">
                                    <label class="block text-xs font-bold text-gray-600 mb-1">Escopo</label>
                                    <select id="tpl-scope"
                                        class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none bg-white">
                                        <option value="personal">🟢 Pessoal</option>
                                        <option value="clinic" ${this._isAdmin() ? '' : 'disabled'}>🔵 Unidade</option>
                                        <option value="system" ${state.permissions?.is_sys_admin ? '' : 'disabled'}>🟣 Sistema</option>
                                    </select>
                                </div>
                            </div>

                            <!-- Bundle: separate S/O fields; Section/Snippet: single Quill -->
                            <div id="tpl-single-editor-wrap">
                                <label class="block text-xs font-bold text-gray-600 mb-1">Conteúdo</label>
                                <div id="tpl-admin-editor" class="bg-white border border-gray-300 rounded-lg" style="min-height:200px; max-height:38vh; overflow-y:auto;"></div>
                            </div>

                            <!-- Bundle extra fields -->
                            <div id="tpl-bundle-wrap" class="hidden space-y-3">
                                <div>
                                    <label class="block text-xs font-bold text-blue-600 mb-1">📝 Subjetivo (S)</label>
                                    <div id="tpl-bundle-subj" class="bg-white border border-gray-300 rounded-lg" style="min-height:130px; max-height:22vh; overflow-y:auto;"></div>
                                </div>
                                <div>
                                    <label class="block text-xs font-bold text-teal-600 mb-1">🔍 Objetivo (O)</label>
                                    <div id="tpl-bundle-obj" class="bg-white border border-gray-300 rounded-lg" style="min-height:130px; max-height:22vh; overflow-y:auto;"></div>
                                </div>
                            </div>

                            <!-- Formula preview (urgency only) -->
                            <div id="tpl-formula-section" class="hidden border border-orange-200 bg-orange-50/50 rounded-xl p-4 space-y-3">
                                <div class="flex items-center gap-2">
                                    <svg class="h-4 w-4 text-orange-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 11h.01M12 11h.01M15 11h.01M3 5a2 2 0 012-2h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5z"/></svg>
                                    <label class="text-xs font-bold text-orange-700">Fórmula de Dosagem (opcional)</label>
                                </div>
                                <div class="flex gap-2 items-end flex-wrap">
                                    <div class="flex-1 min-w-[200px]">
                                        <label class="block text-xs text-gray-500 mb-1">Expressão (usa @{peso})</label>
                                        <input id="tpl-formula-input" type="text" placeholder="@{peso*15}mg de Midazolam"
                                            class="w-full px-3 py-2 border border-orange-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-400 focus:outline-none bg-white">
                                    </div>
                                    <div class="w-28">
                                        <label class="block text-xs text-gray-500 mb-1">Peso teste (kg)</label>
                                        <input id="tpl-peso-test" type="number" value="70" min="1" max="300"
                                            class="w-full px-3 py-2 border border-orange-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-400 focus:outline-none bg-white">
                                    </div>
                                    <button id="tpl-formula-preview-btn"
                                        class="px-3 py-2 bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold rounded-lg transition">
                                        ► Preview
                                    </button>
                                </div>
                                <div id="tpl-formula-preview" class="min-h-[2rem] px-3 py-2 bg-white border border-orange-200 rounded-lg text-sm text-blue-700"></div>
                            </div>

                            <!-- Governance (admin only) -->
                            <div id="tpl-governance" class="hidden border border-gray-200 rounded-xl p-4 space-y-3">
                                <p class="text-xs font-bold text-gray-700 flex items-center gap-2">
                                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
                                    Governança (Unidade / Sistema)
                                </p>
                                <label class="flex items-center gap-3 cursor-pointer group">
                                    <input type="checkbox" id="tpl-locked" class="rounded text-indigo-600 focus:ring-indigo-400 h-4 w-4">
                                    <span class="text-sm text-gray-700 group-hover:text-gray-900">🔒 Bloquear edição por médicos</span>
                                </label>
                                <label class="flex items-center gap-3 cursor-pointer group">
                                    <input type="checkbox" id="tpl-suggestions" class="rounded text-indigo-600 focus:ring-indigo-400 h-4 w-4">
                                    <span class="text-sm text-gray-700 group-hover:text-gray-900">💡 Permitir sugestões de melhoria</span>
                                </label>
                                <label class="flex items-center gap-3 cursor-pointer group">
                                    <input type="checkbox" id="tpl-highlighted" class="rounded text-indigo-600 focus:ring-indigo-400 h-4 w-4">
                                    <span class="text-sm text-gray-700 group-hover:text-gray-900">⭐ Destacar no prontuário</span>
                                </label>
                            </div>

                            <!-- Audit trail -->
                            <div id="tpl-audit-section" class="hidden border border-gray-100 rounded-xl p-4">
                                <p class="text-xs font-bold text-gray-500 mb-2">📋 Histórico</p>
                                <div id="tpl-audit-log" class="space-y-1 text-xs text-gray-500 max-h-28 overflow-y-auto"></div>
                            </div>

                            <!-- Action buttons -->
                            <div class="flex items-center gap-3 pt-2 border-t">
                                <button id="tpl-save-btn"
                                    class="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-lg transition shadow-sm">
                                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                                    Salvar
                                </button>
                                <button id="tpl-delete-btn"
                                    class="hidden flex items-center gap-2 px-4 py-2 bg-red-50 hover:bg-red-100 text-red-600 text-sm font-bold rounded-lg border border-red-200 transition">
                                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                                    Excluir
                                </button>
                                <button id="tpl-cancel-btn"
                                    class="px-4 py-2 text-gray-500 hover:text-gray-700 text-sm rounded-lg hover:bg-gray-100 transition">
                                    Cancelar
                                </button>
                                <span id="tpl-readonly-badge" class="hidden text-xs text-gray-400 italic">🔒 Somente leitura</span>
                            </div>
                        </div>
                    </div>

                    <!-- Variables sidebar -->
                    <div class="w-48 flex-shrink-0 border-l bg-gray-50 flex flex-col overflow-hidden">
                        <div class="px-3 py-2.5 border-b bg-white">
                            <p class="text-xs font-bold text-gray-600">Tags @{}</p>
                            <p class="text-[10px] text-gray-400 mt-0.5">Clique para inserir</p>
                        </div>
                        <div class="flex-1 overflow-y-auto p-2 space-y-1">
                            ${ALL_VARS.map(v => `
                            <button data-var="${v.key}" class="tpl-var-btn w-full text-left px-2.5 py-1.5 rounded-lg text-xs
                                bg-white border border-gray-200 hover:bg-blue-50 hover:border-blue-300
                                text-blue-700 font-mono transition group">
                                <span class="font-bold">@{${v.key}}</span>
                                <span class="block text-[10px] text-gray-400 group-hover:text-blue-500 font-sans">${v.label}</span>
                            </button>`).join('')}
                            <div class="pt-2 border-t border-gray-200">
                                <p class="text-[10px] text-gray-400 px-1 mb-1">Fórmulas</p>
                                ${[['peso*15','Peso × 15'],['teto(peso/3)','Teto(Peso÷3)'],['peso*0.5','Peso × 0.5']].map(([f,l]) => `
                                <button data-var="${f}" class="tpl-var-btn w-full text-left px-2.5 py-1.5 rounded-lg text-xs
                                    bg-white border border-orange-200 hover:bg-orange-50 hover:border-orange-300
                                    text-orange-700 font-mono transition group">
                                    <span class="font-bold">@{${f}}</span>
                                    <span class="block text-[10px] text-gray-400 font-sans">${l}</span>
                                </button>`).join('')}
                            </div>
                        </div>
                    </div>
                </div>

            </div>
        </div>`;

        document.body.appendChild(this.container);
        this._initQuill();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Quill — init all editors
    // ─────────────────────────────────────────────────────────────────────────

    _toolbar() {
        return [
            ['bold','italic','underline','strike'],
            [{ header: [1,2,3,false] }],
            [{ list: 'ordered' }, { list: 'bullet' }],
            [{ align: [] }],
            ['clean']
        ];
    }

    _initQuill() {
        const el = this.container.querySelector('#tpl-admin-editor');
        if (!el || typeof Quill === 'undefined') return;
        this._quill = new Quill(el, {
            theme: 'snow',
            placeholder: 'Conteúdo do modelo...',
            modules: { toolbar: this._toolbar() }
        });
        this._quill.on('text-change', () => { this._isDirty = true; });
    }

    _initBundleQuills() {
        const subjEl = this.container.querySelector('#tpl-bundle-subj');
        const objEl  = this.container.querySelector('#tpl-bundle-obj');
        if (!subjEl || !objEl || typeof Quill === 'undefined') return;
        if (!this._quillSubj) {
            this._quillSubj = new Quill(subjEl, {
                theme: 'snow', placeholder: 'Subjetivo (Anamnese)...',
                modules: { toolbar: this._toolbar() }
            });
        }
        if (!this._quillObj) {
            this._quillObj = new Quill(objEl, {
                theme: 'snow', placeholder: 'Objetivo (Exame Físico)...',
                modules: { toolbar: this._toolbar() }
            });
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Events
    // ─────────────────────────────────────────────────────────────────────────

    _bindEvents() {
        const c = this.container;

        // Close
        c.querySelector('#tpl-admin-close').onclick = () => this.close();
        c.addEventListener('click', e => {
            if (e.target === c) this.close();
        });

        // Tab buttons
        c.querySelectorAll('.tpl-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this._activeTab = btn.dataset.tab;
                this._editingId = null;
                this._updateTabs();
                this._renderList();
                this._showEmptyEditor();
            });
        });

        // Scope filters
        c.querySelectorAll('.tpl-scope-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this._activeScope = btn.dataset.scope;
                this._updateScopeFilters();
                this._renderList();
            });
        });

        // Search
        c.querySelector('#tpl-search').addEventListener('input', e => {
            this._searchTerm = e.target.value.toLowerCase();
            this._renderList();
        });

        // New
        c.querySelector('#tpl-new-btn').onclick = () => this._openEditor(null);

        // Save / Delete / Cancel (delegated — buttons may be re-rendered)
        c.addEventListener('click', e => {
            if (e.target.closest('#tpl-save-btn'))   this._save();
            if (e.target.closest('#tpl-delete-btn')) this._confirmDelete();
            if (e.target.closest('#tpl-cancel-btn')) this._showEmptyEditor();
            if (e.target.closest('#tpl-formula-preview-btn')) this._renderFormulaPreview();
        });

        // Variable tag insert
        c.addEventListener('click', e => {
            const btn = e.target.closest('.tpl-var-btn');
            if (!btn) return;
            this._insertVarAtCursor(btn.dataset.var);
        });

        // Section change → show/hide formula section
        c.addEventListener('change', e => {
            if (e.target.id === 'tpl-section') this._onSectionChange();
            if (e.target.id === 'tpl-scope')   this._onScopeChange();
        });

        // Formula preview on input
        c.querySelector('#tpl-formula-input')?.addEventListener('input', () => this._renderFormulaPreview());
        c.querySelector('#tpl-peso-test')?.addEventListener('input', () => this._renderFormulaPreview());
    }

    // ─────────────────────────────────────────────────────────────────────────
    // List rendering
    // ─────────────────────────────────────────────────────────────────────────

    _renderList() {
        const list = this.container.querySelector('#tpl-list');
        if (!list) return;

        let items = this._templates[this._activeTab] || [];

        // Scope filter
        if (this._activeScope !== 'all') {
            items = items.filter(t => t.scope === this._activeScope);
        }

        // Search
        if (this._searchTerm) {
            items = items.filter(t =>
                (t.name || t.trigger || '').toLowerCase().includes(this._searchTerm)
            );
        }

        if (!items.length) {
            list.innerHTML = `<div class="text-center text-gray-400 text-xs py-8">Nenhum modelo encontrado.</div>`;
            return;
        }

        list.innerHTML = items.map(t => {
            const scopeClass = SCOPE_BADGE[t.scope] || SCOPE_BADGE.personal;
            const emoji = SCOPE_EMOJI[t.scope] || '⚪';
            const isActive = this._editingId === t.id;
            const locked = t.locked ? ' 🔒' : '';
            const highlighted = t.highlighted ? ' ⭐' : '';
            const secondary = this._activeTab === 'section'
                ? SECTION_LABELS[t.section] || ''
                : this._activeTab === 'snippet'
                    ? `/${t.trigger || '?'}`
                    : `S+O+Urgência`;

            return `
            <button data-id="${t.id}" data-scope="${t.scope}" class="tpl-list-item w-full text-left px-3 py-2.5 rounded-xl border transition text-sm
                ${isActive
                    ? 'bg-indigo-50 border-indigo-300 shadow-sm'
                    : 'bg-white border-gray-200 hover:border-indigo-200 hover:bg-indigo-50/30'}">
                <div class="flex items-start justify-between gap-1.5">
                    <span class="font-semibold text-gray-800 leading-tight line-clamp-2">${t.name || t.trigger || '—'}${locked}${highlighted}</span>
                    <span class="shrink-0 text-[10px] px-1.5 py-0.5 rounded border font-bold ${scopeClass}">${emoji}</span>
                </div>
                <div class="text-[11px] text-gray-400 mt-0.5">${secondary}${t.usageCount ? ` · usado ${t.usageCount}×` : ''}</div>
            </button>`;
        }).join('');

        // Click on list item → open editor
        list.querySelectorAll('.tpl-list-item').forEach(btn => {
            btn.addEventListener('click', () => {
                const tmpl = items.find(t => t.id === btn.dataset.id);
                if (tmpl) this._openEditor(tmpl);
            });
        });
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Editor — open / populate
    // ─────────────────────────────────────────────────────────────────────────

    _showEmptyEditor() {
        this._editingId = null;
        this._editingScope = null;
        this.container.querySelector('#tpl-empty-state').classList.remove('hidden');
        this.container.querySelector('#tpl-form').classList.add('hidden');
    }

    _openEditor(tmpl) {
        this._editingId    = tmpl?.id    || null;
        this._editingScope = tmpl?.scope || null;
        this._isDirty = false;

        const isNew   = !tmpl;
        const scope   = tmpl?.scope || 'personal';
        const canEdit = this._canEditScope(scope);

        // Show form
        this.container.querySelector('#tpl-empty-state').classList.add('hidden');
        const form = this.container.querySelector('#tpl-form');
        form.classList.remove('hidden');

        // Populate fields
        this.container.querySelector('#tpl-name').value    = tmpl?.name    || '';
        this.container.querySelector('#tpl-section').value = tmpl?.section || 'subjective';
        this.container.querySelector('#tpl-trigger').value = tmpl?.trigger || '';
        this.container.querySelector('#tpl-scope').value   = scope;

        // Readonly controls
        this.container.querySelector('#tpl-save-btn').classList.toggle('hidden', !canEdit);
        this.container.querySelector('#tpl-readonly-badge').classList.toggle('hidden', canEdit);
        this.container.querySelector('#tpl-delete-btn').classList.toggle('hidden', isNew || !canEdit);
        this.container.querySelectorAll('#tpl-form input:not([type=checkbox]), #tpl-form select, #tpl-form textarea')
            .forEach(el => { el.disabled = !canEdit; });

        // Tab-specific layout
        const isSingle = this._activeTab !== 'bundle';
        this.container.querySelector('#tpl-single-editor-wrap').classList.toggle('hidden', !isSingle);
        this.container.querySelector('#tpl-bundle-wrap').classList.toggle('hidden', isSingle);
        this.container.querySelector('#tpl-trigger-wrap').classList.toggle('hidden', this._activeTab !== 'snippet');
        this.container.querySelector('#tpl-section-wrap').classList.toggle('hidden', this._activeTab === 'bundle');

        // Quill content
        if (isSingle && this._quill) {
            this._quill.root.innerHTML = tmpl?.content || '';
            this._quill.enable(canEdit);
        }
        if (!isSingle) {
            this._initBundleQuills();
            if (this._quillSubj) {
                this._quillSubj.root.innerHTML = tmpl?.subjective || '';
                this._quillSubj.enable(canEdit);
            }
            if (this._quillObj) {
                this._quillObj.root.innerHTML = tmpl?.objective || '';
                this._quillObj.enable(canEdit);
            }
        }

        // Governance
        const showGov = this._isAdmin() && (scope === 'clinic' || scope === 'system');
        this.container.querySelector('#tpl-governance').classList.toggle('hidden', !showGov);
        if (showGov) {
            this.container.querySelector('#tpl-locked').checked      = !!tmpl?.locked;
            this.container.querySelector('#tpl-suggestions').checked = !!tmpl?.allowSuggestions;
            this.container.querySelector('#tpl-highlighted').checked = !!tmpl?.highlighted;
        }

        // Formula section (urgency or snippet)
        const showFormula = (this._activeTab === 'section' && this.container.querySelector('#tpl-section')?.value === 'urgency')
            || this._activeTab === 'snippet';
        this.container.querySelector('#tpl-formula-section').classList.toggle('hidden', !showFormula);
        if (showFormula && tmpl?.formula) {
            this.container.querySelector('#tpl-formula-input').value = tmpl.formula;
            this._renderFormulaPreview();
        }

        // Audit log
        this._loadAuditLog(tmpl?.id);

        // Highlight in list
        this._renderList();
    }

    _onSectionChange() {
        const section = this.container.querySelector('#tpl-section')?.value;
        const showFormula = section === 'urgency' || this._activeTab === 'snippet';
        this.container.querySelector('#tpl-formula-section').classList.toggle('hidden', !showFormula);
    }

    _onScopeChange() {
        const scope = this.container.querySelector('#tpl-scope')?.value;
        const showGov = this._isAdmin() && (scope === 'clinic' || scope === 'system');
        this.container.querySelector('#tpl-governance').classList.toggle('hidden', !showGov);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Save
    // ─────────────────────────────────────────────────────────────────────────

    async _save() {
        const name  = this.container.querySelector('#tpl-name').value.trim();
        const scope = this.container.querySelector('#tpl-scope').value;

        if (!name) { Toast.info('Digite um nome para o modelo.'); return; }
        if (!this._canEditScope(scope)) { Toast.error('Sem permissão para editar este escopo.'); return; }

        const tab = this._activeTab;

        let data = {
            name, scope,
            createdBy:  state.user?.uid,
            updatedAt:  serverTimestamp(),
            usageCount: 0,
        };

        if (!this._editingId) data.createdAt = serverTimestamp();

        if (tab === 'section') {
            data.section = this.container.querySelector('#tpl-section').value;
            data.content = this._quill ? this._quill.root.innerHTML : '';
            if (data.section === 'urgency') data.formula = this.container.querySelector('#tpl-formula-input').value.trim();
        } else if (tab === 'bundle') {
            data.subjective = this._quillSubj ? this._quillSubj.root.innerHTML : '';
            data.objective  = this._quillObj  ? this._quillObj.root.innerHTML  : '';
        } else if (tab === 'snippet') {
            const trigger = this.container.querySelector('#tpl-trigger').value.trim().replace(/^\//, '');
            if (!trigger) { Toast.info('Digite o gatilho do snippet (ex: cardio).'); return; }
            data.trigger  = trigger;
            data.section  = this.container.querySelector('#tpl-section').value;
            data.content  = this._quill ? this._quill.root.innerHTML : '';
            data.formula  = this.container.querySelector('#tpl-formula-input').value.trim();
        }

        // Governance
        if (this._isAdmin() && (scope === 'clinic' || scope === 'system')) {
            data.locked          = this.container.querySelector('#tpl-locked').checked;
            data.allowSuggestions= this.container.querySelector('#tpl-suggestions').checked;
            data.highlighted     = this.container.querySelector('#tpl-highlighted').checked;
        }

        const estId = state.establishmentId;
        const col   = this._collectionPath(tab, scope);

        const before = this._editingId ? this._templates[tab].find(t => t.id === this._editingId) : null;
        const changes = before ? this._diffChanges(before, data) : {};

        try {
            if (this._editingId && col) {
                await updateDoc(doc(db, col, this._editingId), data);
                Toast.success('Modelo atualizado!');
                await this._writeAuditLog('update', { id: this._editingId, ...data }, changes);
            } else {
                const ref = await addDoc(collection(db, col), data);
                this._editingId = ref.id;
                Toast.success('Modelo salvo!');
                await this._writeAuditLog('create', { id: ref.id, ...data }, {});
            }
            this._isDirty = false;
            await this._loadAll();
            this._renderList();

            // Live-update snippets in SOAP editors
            if (tab === 'snippet') {
                window._soapEditors?.subjective?._updateSnippets?.(window._doctorSnippets);
                window._soapEditors?.objective?._updateSnippets?.(window._doctorSnippets);
            }
        } catch (e) {
            console.error('[TemplatesAdmin] save error:', e);
            Toast.error('Erro ao salvar: ' + e.message);
        }
    }

    _collectionPath(tab, scope) {
        const estId = state.establishmentId;
        if (tab === 'section') {
            return scope === 'system'
                ? 'system_doctor_section_templates'
                : `institutions/${estId}/doctor_section_templates`;
        }
        if (tab === 'bundle') {
            return scope === 'system'
                ? 'system_doctor_consultation_templates'
                : `institutions/${estId}/doctor_consultation_templates`;
        }
        if (tab === 'snippet') {
            return `institutions/${estId}/doctor_snippets`;
        }
        return null;
    }

    _diffChanges(before, after) {
        const changes = {};
        for (const key of Object.keys(after)) {
            if (key === 'updatedAt') continue;
            if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
                changes[key] = { before: before[key] ?? null, after: after[key] ?? null };
            }
        }
        return changes;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Delete
    // ─────────────────────────────────────────────────────────────────────────

    async _confirmDelete() {
        if (!this._editingId) return;
        const tmpl = this._templates[this._activeTab].find(t => t.id === this._editingId);
        if (!tmpl) return;

        if (!confirm(`Excluir "${tmpl.name}"? Esta ação não pode ser desfeita.`)) return;

        const col = this._collectionPath(this._activeTab, tmpl.scope);
        if (!col) return;

        try {
            await deleteDoc(doc(db, col, this._editingId));
            await this._writeAuditLog('delete', tmpl, {});
            Toast.success('Modelo excluído.');
            await this._loadAll();
            this._renderList();
            this._showEmptyEditor();
        } catch (e) {
            console.error('[TemplatesAdmin] delete error:', e);
            Toast.error('Erro ao excluir.');
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Formula preview
    // ─────────────────────────────────────────────────────────────────────────

    _renderFormulaPreview() {
        const formulaInput = this.container.querySelector('#tpl-formula-input');
        const pesoInput    = this.container.querySelector('#tpl-peso-test');
        const previewEl    = this.container.querySelector('#tpl-formula-preview');
        if (!formulaInput || !previewEl) return;

        const formula  = formulaInput.value.trim();
        const testPeso = parseFloat(pesoInput?.value) || 70;
        if (!formula) { previewEl.textContent = '—'; return; }

        const ctx  = { peso: testPeso, peso_kg: testPeso, anos: 30, fc: 80 };
        const result = doctorTemplateEngine.resolveUrgencyItem(formula, ctx);

        previewEl.innerHTML = '';
        if (result.calcLatex && typeof katex !== 'undefined') {
            try {
                katex.render(result.calcLatex, previewEl, { throwOnError: false, displayMode: false });
            } catch(_) {
                previewEl.textContent = result.calcMemory || result.text;
            }
        } else {
            previewEl.textContent = result.calcMemory || result.text || '—';
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Audit log
    // ─────────────────────────────────────────────────────────────────────────

    async _writeAuditLog(action, tmpl, changes = {}) {
        if (!state.establishmentId || !state.user?.uid) return;
        const doctorSettings = (() => { try { return JSON.parse(localStorage.getItem('doctorSettings') || '{}'); } catch(_) { return {}; } })();
        try {
            await addDoc(collection(db, `institutions/${state.establishmentId}/template_audit_log`), {
                action,
                templateId:   tmpl.id   || 'new',
                templateName: tmpl.name || '',
                templateType: this._activeTab,
                scope:        tmpl.scope || 'personal',
                userId:       state.user.uid,
                userName:     doctorSettings.name || state.user.email || '',
                roleName:     window._ctxSelectedRole?.name || '',
                timestamp:    serverTimestamp(),
                changes
            });
        } catch(e) {
            console.warn('[TemplatesAdmin] audit log error:', e);
        }
    }

    async _loadAuditLog(templateId) {
        const section = this.container.querySelector('#tpl-audit-section');
        const logEl   = this.container.querySelector('#tpl-audit-log');
        if (!section || !logEl || !templateId || !state.establishmentId) {
            section?.classList.add('hidden');
            return;
        }
        try {
            const snap = await getDocs(query(
                collection(db, `institutions/${state.establishmentId}/template_audit_log`),
                where('templateId', '==', templateId),
                orderBy('timestamp', 'desc'),
            ));
            if (snap.empty) { section.classList.add('hidden'); return; }
            section.classList.remove('hidden');
            logEl.innerHTML = snap.docs.slice(0, 10).map(d => {
                const data = d.data();
                const ts   = data.timestamp?.toDate?.()?.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) || '—';
                const verb = data.action === 'create' ? '✎ Criado' : data.action === 'update' ? '✎ Editado' : '🗑 Excluído';
                return `<div>${verb} por <b>${data.userName || data.userId}</b> em ${ts}</div>`;
            }).join('');
        } catch(e) {
            section.classList.add('hidden');
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Helpers
    // ─────────────────────────────────────────────────────────────────────────

    _insertVarAtCursor(varKey) {
        // Active quill: detect which one has focus, fallback to main
        let q = this._quill;
        if (this._activeTab === 'bundle') {
            if (this._quillSubj && document.activeElement &&
                this.container.querySelector('#tpl-bundle-subj')?.contains(document.activeElement)) {
                q = this._quillSubj;
            } else if (this._quillObj) {
                q = this._quillObj;
            }
        }
        if (!q) return;
        const sel  = q.getSelection(true);
        const text = `@{${varKey}}`;
        q.insertText(sel.index, text, 'user');
        q.setSelection(sel.index + text.length, 0);
        q.focus();
        this._isDirty = true;
    }

    _updateTabs() {
        this.container.querySelectorAll('.tpl-tab-btn').forEach(btn => {
            const active = btn.dataset.tab === this._activeTab;
            btn.className = btn.className
                .replace(/bg-indigo-600 text-white shadow|text-gray-500 hover:text-gray-700 hover:bg-gray-100/g, '')
                .trim();
            btn.classList.add(...(active
                ? ['bg-indigo-600','text-white','shadow']
                : ['text-gray-500','hover:text-gray-700','hover:bg-gray-100']));
        });
    }

    _updateScopeFilters() {
        this.container.querySelectorAll('.tpl-scope-btn').forEach(btn => {
            const active = btn.dataset.scope === this._activeScope;
            btn.classList.toggle('bg-indigo-50',         active);
            btn.classList.toggle('border-indigo-300',    active);
            btn.classList.toggle('text-indigo-700',      active);
            btn.classList.toggle('border-gray-200',     !active);
            btn.classList.toggle('text-gray-500',       !active);
        });
    }
}
