// src/modules/templates_manager.js
// ═══════════════════════════════════════════════════════════════════════════════
// MÓDULO DE GESTÃO DE MODELOS E SNIPPETS CLÍNICOS
// Dashboard com abas Sistema/Unidade/Pessoal, editor RichText (Quill),
// sidebar de tags, construtor de fórmulas, governança e audit trail.
// ═══════════════════════════════════════════════════════════════════════════════

import { db, auth } from '../core/firebaseConfig.js';
import { state } from '../core/firebaseConfig.js';
import {
    collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc,
    query, where, orderBy, serverTimestamp, Timestamp
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { getAvailableTags } from '../services/template_engine.js';
import { formulaEngine } from '../services/FormulaEngine.js';

// ─── CONSTANTS ──────────────────────────────────────────────────────────────
const SCOPES = {
    sistema: { label: 'Sistema', icon: '🏛️', color: 'slate', readonly: true },
    unidade: { label: 'Unidade', icon: '🏥', color: 'indigo', readonly: false },
    pessoal: { label: 'Pessoal', icon: '👤', color: 'violet', readonly: false },
};

const CATEGORIES = [
    { value: 'evolucao', label: 'Evolução / SOAP' },
    { value: 'prescricao', label: 'Prescrição' },
    { value: 'atestado', label: 'Atestado' },
    { value: 'laudo', label: 'Laudo' },
    { value: 'encaminhamento', label: 'Encaminhamento' },
    { value: 'outro', label: 'Outro' },
];

let _quillEditor = null;
let _currentScope = 'pessoal';
let _templates = [];
let _editingId = null;
let _managerOverlay = null;

// ═══════════════════════════════════════════════════════════════════════════════
// OPEN / CLOSE
// ═══════════════════════════════════════════════════════════════════════════════

export async function openTemplatesManager(initialScope = 'pessoal') {
    _currentScope = initialScope;
    _editingId = null;

    // Create overlay
    _managerOverlay = document.createElement('div');
    _managerOverlay.id = 'templates-manager-overlay';
    _managerOverlay.className = 'fixed inset-0 bg-black/60 z-[55] flex items-center justify-center backdrop-blur-sm p-4 animate-fade-in';
    _managerOverlay.innerHTML = _buildManagerHTML();
    document.body.appendChild(_managerOverlay);

    // Close on backdrop click
    _managerOverlay.addEventListener('click', (e) => {
        if (e.target === _managerOverlay) closeTemplatesManager();
    });

    // Load Quill if not loaded
    await _ensureQuill();

    // Init Quill editor
    _initQuillEditor();

    // Bind events
    _bindEvents();

    // Load templates for current scope
    await _loadTemplates();

    // Render tags sidebar
    _renderTagsSidebar();

    // Restore cursor from sessionStorage
    _restoreCursorPosition();
}

export function closeTemplatesManager() {
    _saveCursorPosition();
    if (_quillEditor) {
        _quillEditor = null;
    }
    _managerOverlay?.remove();
    _managerOverlay = null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// QUILL SETUP
// ═══════════════════════════════════════════════════════════════════════════════

async function _ensureQuill() {
    if (window.Quill) return;

    // Load CSS
    if (!document.querySelector('link[href*="quill"]')) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/quill.snow.css';
        document.head.appendChild(link);
    }

    // Load JS
    return new Promise((resolve, reject) => {
        if (window.Quill) { resolve(); return; }
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/quill.js';
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Failed to load Quill'));
        document.head.appendChild(script);
    });
}

function _initQuillEditor() {
    const container = document.getElementById('tpl-quill-editor');
    if (!container || !window.Quill) return;

    _quillEditor = new Quill('#tpl-quill-editor', {
        theme: 'snow',
        placeholder: 'Escreva o conteúdo do modelo aqui...\n\nUse @{tag} para variáveis dinâmicas.',
        modules: {
            toolbar: [
                [{ header: [1, 2, 3, false] }],
                ['bold', 'italic', 'underline', 'strike'],
                [{ list: 'ordered' }, { list: 'bullet' }],
                [{ align: [] }],
                ['blockquote'],
                ['clean']
            ]
        }
    });
}

// ═══════════════════════════════════════════════════════════════════════════════
// BUILD HTML
// ═══════════════════════════════════════════════════════════════════════════════

function _buildManagerHTML() {
    const canAdmin = _canAdminUnit();

    const scopeTabs = Object.entries(SCOPES).map(([key, s]) => {
        const active = key === _currentScope;
        const disabled = key === 'unidade' && !canAdmin;
        return `
            <button data-scope="${key}"
                class="tpl-scope-tab flex items-center gap-2 px-4 py-2.5 text-sm font-bold rounded-t-lg transition-all
                       ${active ? `bg-white text-${s.color}-700 border-b-2 border-${s.color}-500 shadow-sm` : 'text-slate-500 hover:text-slate-700 hover:bg-white/50'}
                       ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}"
                ${disabled ? 'disabled' : ''}>
                <span>${s.icon}</span> ${s.label}
            </button>`;
    }).join('');

    const categoryOptions = CATEGORIES.map(c =>
        `<option value="${c.value}">${c.label}</option>`
    ).join('');

    return `
    <div class="bg-white w-full max-w-6xl max-h-[95vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden" style="min-height:600px">
        <!-- HEADER -->
        <div class="flex-none flex justify-between items-center px-6 py-4 bg-gradient-to-r from-slate-50 to-indigo-50 border-b">
            <div class="flex items-center gap-3">
                <span class="text-2xl">📑</span>
                <div>
                    <h2 class="text-lg font-bold text-slate-800">Gestão de Modelos</h2>
                    <p class="text-xs text-slate-500">Crie e gerencie modelos clínicos reutilizáveis</p>
                </div>
            </div>
            <button id="tpl-close-btn" class="text-slate-400 hover:text-red-500 text-2xl font-bold transition p-1">&times;</button>
        </div>

        <!-- SCOPE TABS -->
        <div class="flex-none flex gap-1 px-6 pt-3 bg-slate-100 border-b border-slate-200">
            ${scopeTabs}
        </div>

        <!-- MAIN CONTENT: 3-column layout -->
        <div class="flex-1 flex overflow-hidden">

            <!-- COL 1: Templates List -->
            <div class="w-72 flex-shrink-0 border-r border-slate-200 bg-slate-50 flex flex-col">
                <div class="p-3 border-b border-slate-200">
                    <div class="relative">
                        <input type="text" id="tpl-search" placeholder="Buscar modelos..."
                            class="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-400 outline-none bg-white">
                        <span class="absolute left-2.5 top-2.5 text-slate-400 text-xs">🔍</span>
                    </div>
                    <select id="tpl-filter-category" class="w-full mt-2 border border-slate-300 rounded-lg p-1.5 text-xs bg-white text-slate-600">
                        <option value="">Todas as Categorias</option>
                        ${categoryOptions}
                    </select>
                </div>
                <div id="tpl-list" class="flex-1 overflow-y-auto p-2 space-y-1"></div>
                <div class="p-3 border-t border-slate-200">
                    <button id="tpl-new-btn"
                        class="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-lg text-sm transition shadow-sm flex items-center justify-center gap-2">
                        <span>+</span> Novo Modelo
                    </button>
                </div>
            </div>

            <!-- COL 2: Editor -->
            <div class="flex-1 flex flex-col overflow-hidden">
                <div class="p-4 space-y-3 overflow-y-auto flex-1">
                    <!-- Name + Category -->
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Nome do Modelo</label>
                            <input type="text" id="tpl-name" placeholder="Ex: Evolução Clínica Padrão"
                                class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-400 outline-none">
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Categoria</label>
                            <select id="tpl-category" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm bg-white">
                                ${categoryOptions}
                            </select>
                        </div>
                    </div>

                    <!-- Quill Editor -->
                    <div>
                        <label class="block text-xs font-bold text-slate-600 mb-1">Conteúdo do Modelo</label>
                        <div id="tpl-quill-editor" class="bg-white rounded-lg" style="min-height:250px"></div>
                    </div>

                    <!-- Formula Field (for prescriptions) -->
                    <div id="tpl-formula-section" class="border border-amber-200 rounded-lg p-3 bg-amber-50/50">
                        <label class="block text-xs font-bold text-amber-700 mb-1 flex items-center gap-2">
                            🧮 Fórmula de Cálculo (opcional)
                        </label>
                        <div class="flex gap-2">
                            <input type="text" id="tpl-formula" placeholder="Ex: peso * 10 / 3"
                                class="flex-1 border border-amber-300 rounded-lg p-2 text-sm font-mono focus:ring-2 focus:ring-amber-400 outline-none bg-white">
                            <button id="tpl-formula-preview-btn"
                                class="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg text-xs transition">
                                ▶ Preview
                            </button>
                        </div>
                        <div class="mt-2 flex gap-2 items-center">
                            <label class="text-xs text-amber-700">Peso fictício (kg):</label>
                            <input type="number" id="tpl-formula-test-weight" value="70" min="1" max="300"
                                class="w-20 border border-amber-300 rounded p-1 text-xs text-center bg-white">
                            <label class="text-xs text-amber-700 ml-2">Idade fictícia (anos):</label>
                            <input type="number" id="tpl-formula-test-age" value="30" min="0" max="120"
                                class="w-20 border border-amber-300 rounded p-1 text-xs text-center bg-white">
                        </div>
                        <div id="tpl-formula-preview-result" class="mt-2 hidden">
                            <div class="bg-white border border-amber-200 rounded-lg p-2.5 text-sm font-mono"></div>
                        </div>
                    </div>

                    <!-- Governance Controls (Unit scope, admin only) -->
                    <div id="tpl-governance-section" class="hidden border border-indigo-200 rounded-lg p-3 bg-indigo-50/50">
                        <label class="block text-xs font-bold text-indigo-700 mb-2 flex items-center gap-2">
                            🔒 Controles de Governança
                        </label>
                        <div class="space-y-2">
                            <label class="flex items-center justify-between cursor-pointer">
                                <span class="text-sm text-slate-700">Bloquear Edição</span>
                                <input type="checkbox" id="tpl-gov-lock" class="w-4 h-4 text-indigo-600 rounded">
                            </label>
                            <label class="flex items-center justify-between cursor-pointer">
                                <span class="text-sm text-slate-700">Permitir Sugestões</span>
                                <input type="checkbox" id="tpl-gov-suggestions" class="w-4 h-4 text-indigo-600 rounded">
                            </label>
                            <label class="flex items-center justify-between cursor-pointer">
                                <span class="text-sm text-slate-700">Destacar no Prontuário</span>
                                <input type="checkbox" id="tpl-gov-highlight" class="w-4 h-4 text-indigo-600 rounded">
                            </label>
                        </div>
                    </div>

                    <!-- Audit Trail -->
                    <div id="tpl-audit-section" class="hidden">
                        <button id="tpl-audit-toggle" class="text-xs text-slate-500 hover:text-indigo-600 font-bold flex items-center gap-1">
                            📋 Log de Alterações ▾
                        </button>
                        <div id="tpl-audit-list" class="hidden mt-2 max-h-40 overflow-y-auto space-y-1 text-xs"></div>
                    </div>
                </div>

                <!-- Editor Footer Actions -->
                <div class="flex-none flex justify-between items-center p-4 border-t bg-slate-50">
                    <button id="tpl-delete-btn" class="hidden text-red-500 hover:text-red-700 text-sm font-bold flex items-center gap-1 transition">
                        🗑️ Excluir
                    </button>
                    <div class="flex gap-2 ml-auto">
                        <button id="tpl-cancel-edit-btn" class="px-4 py-2 border border-slate-300 text-slate-600 font-bold rounded-lg text-sm hover:bg-slate-100 transition">
                            Cancelar
                        </button>
                        <button id="tpl-save-btn"
                            class="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-sm transition shadow-sm flex items-center gap-2">
                            💾 Salvar
                        </button>
                    </div>
                </div>
            </div>

            <!-- COL 3: Tags Sidebar -->
            <div class="w-56 flex-shrink-0 border-l border-slate-200 bg-slate-50 flex flex-col overflow-hidden">
                <div class="p-3 border-b border-slate-200">
                    <h4 class="text-xs font-bold text-slate-600 uppercase tracking-wide flex items-center gap-1">
                        🏷️ Tags Estruturadas
                    </h4>
                    <p class="text-[10px] text-slate-400 mt-0.5">Clique para inserir no editor</p>
                </div>
                <div id="tpl-tags-sidebar" class="flex-1 overflow-y-auto p-2 space-y-3"></div>
            </div>
        </div>
    </div>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// EVENTS
// ═══════════════════════════════════════════════════════════════════════════════

function _bindEvents() {
    const overlay = _managerOverlay;
    if (!overlay) return;

    // Close
    overlay.querySelector('#tpl-close-btn')?.addEventListener('click', closeTemplatesManager);

    // Scope tabs
    overlay.querySelectorAll('.tpl-scope-tab').forEach(tab => {
        tab.addEventListener('click', async () => {
            if (tab.disabled) return;
            _currentScope = tab.dataset.scope;
            _editingId = null;
            _clearEditor();
            _updateScopeTabsUI();
            _toggleGovernanceSection();
            await _loadTemplates();
        });
    });

    // New template
    overlay.querySelector('#tpl-new-btn')?.addEventListener('click', () => {
        _editingId = null;
        _clearEditor();
        overlay.querySelector('#tpl-name')?.focus();
    });

    // Save
    overlay.querySelector('#tpl-save-btn')?.addEventListener('click', _saveTemplate);

    // Delete
    overlay.querySelector('#tpl-delete-btn')?.addEventListener('click', _deleteTemplate);

    // Cancel edit
    overlay.querySelector('#tpl-cancel-edit-btn')?.addEventListener('click', () => {
        _editingId = null;
        _clearEditor();
    });

    // Search + filter
    overlay.querySelector('#tpl-search')?.addEventListener('input', _filterList);
    overlay.querySelector('#tpl-filter-category')?.addEventListener('change', _filterList);

    // Formula preview
    overlay.querySelector('#tpl-formula-preview-btn')?.addEventListener('click', _previewFormula);

    // Audit toggle
    overlay.querySelector('#tpl-audit-toggle')?.addEventListener('click', () => {
        overlay.querySelector('#tpl-audit-list')?.classList.toggle('hidden');
    });

    // Show/hide formula section based on category
    overlay.querySelector('#tpl-category')?.addEventListener('change', (e) => {
        const formulaSection = overlay.querySelector('#tpl-formula-section');
        if (formulaSection) {
            formulaSection.classList.toggle('hidden', e.target.value !== 'prescricao');
        }
    });
    // Initial: hide formula unless category is prescricao
    const formulaSection = overlay.querySelector('#tpl-formula-section');
    if (formulaSection) formulaSection.classList.add('hidden');

    _toggleGovernanceSection();
}

// ═══════════════════════════════════════════════════════════════════════════════
// FIRESTORE CRUD
// ═══════════════════════════════════════════════════════════════════════════════

function _getCollectionRef() {
    if (_currentScope === 'pessoal') {
        const uid = auth.currentUser?.uid;
        if (!uid) return null;
        return collection(db, `users/${uid}/personal_templates`);
    }
    const instId = state.establishmentId;
    if (!instId) return null;
    return collection(db, `institutions/${instId}/clinical_templates`);
}

async function _loadTemplates() {
    try {
        const colRef = _getCollectionRef();
        if (!colRef) return;

        let q;
        if (_currentScope === 'pessoal') {
            q = query(colRef, orderBy('updatedAt', 'desc'));
        } else {
            q = query(colRef, where('scope', '==', _currentScope), orderBy('updatedAt', 'desc'));
        }

        const snap = await getDocs(q);
        _templates = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        _renderList();
    } catch (err) {
        console.error('Erro ao carregar modelos:', err);
        _templates = [];
        _renderList();
    }
}

async function _saveTemplate() {
    const overlay = _managerOverlay;
    if (!overlay) return;

    const name = overlay.querySelector('#tpl-name')?.value?.trim();
    if (!name) {
        _showManagerToast('Preencha o nome do modelo.', 'warning');
        return;
    }

    const body = _quillEditor?.root?.innerHTML || '';
    const category = overlay.querySelector('#tpl-category')?.value || 'outro';
    const formula = overlay.querySelector('#tpl-formula')?.value?.trim() || '';

    // Governance data
    const govLock = overlay.querySelector('#tpl-gov-lock')?.checked || false;
    const govSuggestions = overlay.querySelector('#tpl-gov-suggestions')?.checked || false;
    const govHighlight = overlay.querySelector('#tpl-gov-highlight')?.checked || false;

    const data = {
        name,
        body,
        category,
        formula,
        scope: _currentScope,
        governance: {
            locked: govLock,
            allowSuggestions: govSuggestions,
            highlightInRecord: govHighlight,
        },
        updatedAt: serverTimestamp(),
        updatedBy: auth.currentUser?.uid || 'unknown',
        updatedByName: state.userDisplayName || 'Utilizador',
    };

    try {
        const colRef = _getCollectionRef();
        if (!colRef) return;

        const saveBtn = overlay.querySelector('#tpl-save-btn');
        if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Salvando...'; }

        if (_editingId) {
            // Update
            await updateDoc(doc(colRef, _editingId), data);
            await _logAudit(_editingId, 'update', name);
        } else {
            // Create
            data.createdAt = serverTimestamp();
            data.createdBy = auth.currentUser?.uid || 'unknown';
            const newDoc = await addDoc(colRef, data);
            _editingId = newDoc.id;
            await _logAudit(newDoc.id, 'create', name);
        }

        if (saveBtn) { saveBtn.disabled = false; saveBtn.innerHTML = '💾 Salvar'; }
        _showManagerToast('Modelo salvo com sucesso!', 'success');
        await _loadTemplates();

    } catch (err) {
        console.error('Erro ao salvar modelo:', err);
        _showManagerToast('Erro ao salvar modelo.', 'error');
        const saveBtn = overlay.querySelector('#tpl-save-btn');
        if (saveBtn) { saveBtn.disabled = false; saveBtn.innerHTML = '💾 Salvar'; }
    }
}

async function _deleteTemplate() {
    if (!_editingId) return;
    if (!confirm('Tem certeza que deseja excluir este modelo?')) return;

    try {
        const colRef = _getCollectionRef();
        if (!colRef) return;
        const templateName = _templates.find(t => t.id === _editingId)?.name || '';
        await deleteDoc(doc(colRef, _editingId));
        await _logAudit(_editingId, 'delete', templateName);
        _editingId = null;
        _clearEditor();
        _showManagerToast('Modelo excluído.', 'success');
        await _loadTemplates();
    } catch (err) {
        console.error('Erro ao excluir:', err);
        _showManagerToast('Erro ao excluir modelo.', 'error');
    }
}

async function _logAudit(templateId, action, templateName) {
    try {
        const instId = state.establishmentId;
        if (!instId) return;
        const auditRef = collection(db, `institutions/${instId}/template_audit_log`);
        await addDoc(auditRef, {
            templateId,
            templateName,
            action,
            userId: auth.currentUser?.uid || 'unknown',
            userName: state.userDisplayName || 'Utilizador',
            timestamp: serverTimestamp(),
            scope: _currentScope,
        });
    } catch (e) {
        console.warn('Audit log error:', e);
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// RENDER / UI
// ═══════════════════════════════════════════════════════════════════════════════

function _renderList() {
    const container = _managerOverlay?.querySelector('#tpl-list');
    if (!container) return;

    if (_templates.length === 0) {
        container.innerHTML = `
            <div class="text-center py-8 text-slate-400">
                <span class="text-3xl block mb-2">📄</span>
                <p class="text-xs">Nenhum modelo encontrado.</p>
            </div>`;
        return;
    }

    container.innerHTML = _templates.map(t => {
        const active = t.id === _editingId;
        const cat = CATEGORIES.find(c => c.value === t.category);
        const scopeInfo = SCOPES[t.scope] || SCOPES.pessoal;
        const locked = t.governance?.locked;

        return `
            <button data-template-id="${t.id}"
                class="tpl-list-item w-full text-left p-2.5 rounded-lg border transition-all
                       ${active
                           ? 'bg-indigo-50 border-indigo-300 shadow-sm'
                           : 'bg-white border-slate-200 hover:border-indigo-200 hover:bg-indigo-50/30'}">
                <div class="flex items-start justify-between gap-1">
                    <div class="flex-1 min-w-0">
                        <div class="font-bold text-sm text-slate-800 truncate">${_escHtml(t.name)}</div>
                        <div class="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1">
                            <span>${cat?.label || 'Outro'}</span>
                            ${locked ? '<span title="Bloqueado">🔒</span>' : ''}
                            ${t.governance?.highlightInRecord ? '<span title="Destacado">⭐</span>' : ''}
                        </div>
                    </div>
                </div>
            </button>`;
    }).join('');

    // Bind click
    container.querySelectorAll('.tpl-list-item').forEach(el => {
        el.addEventListener('click', () => _loadIntoEditor(el.dataset.templateId));
    });
}

function _filterList() {
    const overlay = _managerOverlay;
    if (!overlay) return;
    const search = (overlay.querySelector('#tpl-search')?.value || '').toLowerCase();
    const catFilter = overlay.querySelector('#tpl-filter-category')?.value || '';

    overlay.querySelectorAll('.tpl-list-item').forEach(el => {
        const id = el.dataset.templateId;
        const t = _templates.find(tpl => tpl.id === id);
        if (!t) return;

        const matchSearch = !search || t.name.toLowerCase().includes(search) || (t.body || '').toLowerCase().includes(search);
        const matchCat = !catFilter || t.category === catFilter;
        el.classList.toggle('hidden', !(matchSearch && matchCat));
    });
}

function _loadIntoEditor(templateId) {
    const overlay = _managerOverlay;
    const t = _templates.find(tpl => tpl.id === templateId);
    if (!t || !overlay) return;

    _editingId = templateId;

    // Populate fields
    const nameInput = overlay.querySelector('#tpl-name');
    if (nameInput) nameInput.value = t.name || '';

    const catSelect = overlay.querySelector('#tpl-category');
    if (catSelect) catSelect.value = t.category || 'outro';

    // Quill
    if (_quillEditor && t.body) {
        _quillEditor.root.innerHTML = t.body;
    }

    // Formula
    const formulaInput = overlay.querySelector('#tpl-formula');
    if (formulaInput) formulaInput.value = t.formula || '';

    // Show/hide formula section
    const formulaSection = overlay.querySelector('#tpl-formula-section');
    if (formulaSection) {
        formulaSection.classList.toggle('hidden', t.category !== 'prescricao');
    }

    // Governance
    const govLock = overlay.querySelector('#tpl-gov-lock');
    const govSugg = overlay.querySelector('#tpl-gov-suggestions');
    const govHigh = overlay.querySelector('#tpl-gov-highlight');
    if (govLock) govLock.checked = t.governance?.locked || false;
    if (govSugg) govSugg.checked = t.governance?.allowSuggestions || false;
    if (govHigh) govHigh.checked = t.governance?.highlightInRecord || false;

    // Show delete button
    const delBtn = overlay.querySelector('#tpl-delete-btn');
    if (delBtn) delBtn.classList.remove('hidden');

    // Show audit section
    const auditSection = overlay.querySelector('#tpl-audit-section');
    if (auditSection) auditSection.classList.remove('hidden');
    _loadAuditTrail(templateId);

    // Check if locked (readonly for non-admins)
    const isLocked = t.governance?.locked && _currentScope === 'unidade' && !_canAdminUnit();
    if (_quillEditor) _quillEditor.enable(!isLocked);
    if (nameInput) nameInput.readOnly = isLocked;

    // Update list highlight
    _renderList();
}

function _clearEditor() {
    const overlay = _managerOverlay;
    if (!overlay) return;

    const nameInput = overlay.querySelector('#tpl-name');
    if (nameInput) { nameInput.value = ''; nameInput.readOnly = false; }

    const catSelect = overlay.querySelector('#tpl-category');
    if (catSelect) catSelect.value = 'evolucao';

    if (_quillEditor) {
        _quillEditor.root.innerHTML = '';
        _quillEditor.enable(true);
    }

    const formulaInput = overlay.querySelector('#tpl-formula');
    if (formulaInput) formulaInput.value = '';

    const formulaSection = overlay.querySelector('#tpl-formula-section');
    if (formulaSection) formulaSection.classList.add('hidden');

    const delBtn = overlay.querySelector('#tpl-delete-btn');
    if (delBtn) delBtn.classList.add('hidden');

    const auditSection = overlay.querySelector('#tpl-audit-section');
    if (auditSection) auditSection.classList.add('hidden');

    const previewResult = overlay.querySelector('#tpl-formula-preview-result');
    if (previewResult) previewResult.classList.add('hidden');

    // Reset governance
    ['#tpl-gov-lock', '#tpl-gov-suggestions', '#tpl-gov-highlight'].forEach(sel => {
        const el = overlay.querySelector(sel);
        if (el) el.checked = false;
    });

    _editingId = null;
    _renderList();
}

function _updateScopeTabsUI() {
    const overlay = _managerOverlay;
    if (!overlay) return;
    overlay.querySelectorAll('.tpl-scope-tab').forEach(tab => {
        const scope = tab.dataset.scope;
        const s = SCOPES[scope];
        const isActive = scope === _currentScope;
        tab.className = tab.className
            .replace(/bg-white|text-\w+-700|border-b-2|border-\w+-500|shadow-sm|text-slate-500|hover:text-slate-700|hover:bg-white\/50/g, '')
            .trim();
        if (isActive) {
            tab.classList.add('bg-white', `text-${s.color}-700`, 'border-b-2', `border-${s.color}-500`, 'shadow-sm');
        } else {
            tab.classList.add('text-slate-500', 'hover:text-slate-700', 'hover:bg-white/50');
        }
    });
}

function _toggleGovernanceSection() {
    const overlay = _managerOverlay;
    if (!overlay) return;
    const section = overlay.querySelector('#tpl-governance-section');
    if (section) {
        const show = _currentScope === 'unidade' && _canAdminUnit();
        section.classList.toggle('hidden', !show);
    }
}

function _renderTagsSidebar() {
    const container = _managerOverlay?.querySelector('#tpl-tags-sidebar');
    if (!container) return;

    const tags = getAvailableTags();
    const grouped = {};
    tags.forEach(t => {
        if (!grouped[t.category]) grouped[t.category] = [];
        grouped[t.category].push(t);
    });

    container.innerHTML = Object.entries(grouped).map(([cat, items]) => `
        <div>
            <h5 class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">${cat}</h5>
            <div class="space-y-0.5">
                ${items.map(t => `
                    <button class="tpl-tag-btn w-full text-left px-2 py-1.5 rounded-md text-xs
                                   hover:bg-indigo-100 hover:text-indigo-700 text-slate-600 transition
                                   flex items-center gap-1.5 group"
                            data-tag-key="${t.key}">
                        <span class="text-indigo-400 group-hover:text-indigo-600 font-mono text-[10px]">@{}</span>
                        <span class="truncate">${t.label}</span>
                    </button>
                `).join('')}
            </div>
        </div>
    `).join('');

    // Bind tag clicks — insert into Quill
    container.querySelectorAll('.tpl-tag-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const key = btn.dataset.tagKey;
            if (!_quillEditor) return;
            const range = _quillEditor.getSelection(true);
            const tagText = `@{${key}}`;
            _quillEditor.insertText(range.index, tagText);
            _quillEditor.setSelection(range.index + tagText.length);
        });
    });
}

async function _loadAuditTrail(templateId) {
    const container = _managerOverlay?.querySelector('#tpl-audit-list');
    if (!container) return;

    try {
        const instId = state.establishmentId;
        if (!instId) return;
        const auditRef = collection(db, `institutions/${instId}/template_audit_log`);
        const q = query(auditRef, where('templateId', '==', templateId), orderBy('timestamp', 'desc'));
        const snap = await getDocs(q);

        if (snap.empty) {
            container.innerHTML = '<p class="text-slate-400 italic text-[10px] py-2">Nenhuma alteração registrada.</p>';
            return;
        }

        container.innerHTML = snap.docs.map(d => {
            const data = d.data();
            const ts = data.timestamp?.toDate?.() || new Date();
            const actionLabels = { create: '✨ Criado', update: '✏️ Editado', delete: '🗑️ Excluído' };
            return `
                <div class="flex items-center gap-2 py-1 px-2 bg-white rounded border border-slate-100">
                    <span class="text-[10px]">${actionLabels[data.action] || data.action}</span>
                    <span class="text-[10px] text-slate-400">por ${_escHtml(data.userName || 'Desconhecido')}</span>
                    <span class="text-[10px] text-slate-300 ml-auto">${ts.toLocaleDateString('pt-BR')} ${ts.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                </div>`;
        }).join('');
    } catch (e) {
        container.innerHTML = '<p class="text-red-400 text-[10px]">Erro ao carregar log.</p>';
    }
}

function _previewFormula() {
    const overlay = _managerOverlay;
    if (!overlay) return;

    const formula = overlay.querySelector('#tpl-formula')?.value?.trim();
    const weightRaw = overlay.querySelector('#tpl-formula-test-weight')?.value?.trim();
    const ageRaw = overlay.querySelector('#tpl-formula-test-age')?.value?.trim();
    const resultContainer = overlay.querySelector('#tpl-formula-preview-result');

    if (!formula || !resultContainer) return;

    // Campo vazio usa o padrão (70 kg / 30 anos); valor inválido é recusado, não substituído
    const weight = weightRaw === '' || weightRaw == null ? 70 : parseFloat(weightRaw.replace(',', '.'));
    const years = ageRaw === '' || ageRaw == null ? 30 : parseFloat(ageRaw.replace(',', '.'));

    resultContainer.classList.remove('hidden');
    const inner = resultContainer.querySelector('div');
    if (!inner) return;

    if (!(weight > 0)) {
        inner.innerHTML = `<span class="text-red-600 font-bold">❌ Informe um peso fictício maior que zero.</span>`;
        return;
    }
    if (!(years >= 0)) {
        inner.innerHTML = `<span class="text-red-600 font-bold">❌ Informe uma idade fictícia válida (0 ou mais).</span>`;
        return;
    }

    const { result, isValid, context } = formulaEngine.previewWithFictitious(formula, weight, years);
    const { memory } = formulaEngine.formatWithMemory(formula, context);

    // result/memory podem conter texto digitado na fórmula: sempre escapar antes do innerHTML
    inner.innerHTML = isValid
        ? `<span class="text-green-600 font-bold">✅ Resultado: ${_escHtml(String(result))}</span><br><span class="text-xs text-slate-500">Memória: ${_escHtml(memory)}</span>`
        : `<span class="text-red-600 font-bold">❌ Erro na fórmula</span>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CURSOR PERSISTENCE
// ═══════════════════════════════════════════════════════════════════════════════

function _saveCursorPosition() {
    if (!_quillEditor) return;
    const range = _quillEditor.getSelection();
    if (range) {
        sessionStorage.setItem('tpl_cursor_pos', JSON.stringify({ index: range.index, length: range.length }));
    }
}

function _restoreCursorPosition() {
    const saved = sessionStorage.getItem('tpl_cursor_pos');
    if (saved && _quillEditor) {
        try {
            const { index, length } = JSON.parse(saved);
            setTimeout(() => _quillEditor.setSelection(index, length), 100);
        } catch (e) { /* ignore */ }
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

function _canAdminUnit() {
    return !!(state.permissions?.is_sys_admin || state.permissions?.module_templates_admin || state.permissions?.module_admin);
}

function _escHtml(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
}

function _showManagerToast(msg, type = 'info') {
    // Try using app Toast, fallback to simple notification
    if (window.Toast) {
        window.Toast[type]?.(msg) || window.Toast.info(msg);
        return;
    }
    // Simple fallback
    const toast = document.createElement('div');
    toast.className = `fixed bottom-4 right-4 z-[100] px-4 py-2 rounded-lg shadow-lg text-white text-sm font-bold animate-fade-in
        ${type === 'success' ? 'bg-green-600' : type === 'error' ? 'bg-red-600' : type === 'warning' ? 'bg-amber-600' : 'bg-blue-600'}`;
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

// ═══════════════════════════════════════════════════════════════════════════════
// PUBLIC API — para busca de snippets (usado pelo snippet_dropdown.js)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Busca modelos disponíveis para o usuário atual, filtrados por escopo e texto.
 * @param {string} searchTerm
 * @returns {Promise<Array>}
 */
export async function searchTemplates(searchTerm = '') {
    const results = [];
    const instId = state.establishmentId;
    const uid = auth.currentUser?.uid;
    const term = searchTerm.toLowerCase();

    try {
        // 1. Pessoais
        if (uid) {
            const personalSnap = await getDocs(collection(db, `users/${uid}/personal_templates`));
            personalSnap.forEach(d => {
                const data = { id: d.id, ...d.data(), _scope: 'pessoal' };
                if (!term || data.name?.toLowerCase().includes(term) || data.body?.toLowerCase().includes(term)) {
                    results.push(data);
                }
            });
        }

        // 2. Unidade
        if (instId) {
            const unitQ = query(
                collection(db, `institutions/${instId}/clinical_templates`),
                where('scope', '==', 'unidade')
            );
            const unitSnap = await getDocs(unitQ);
            unitSnap.forEach(d => {
                const data = { id: d.id, ...d.data(), _scope: 'unidade' };
                if (!term || data.name?.toLowerCase().includes(term) || data.body?.toLowerCase().includes(term)) {
                    results.push(data);
                }
            });
        }

        // 3. Sistema
        if (instId) {
            const sysQ = query(
                collection(db, `institutions/${instId}/clinical_templates`),
                where('scope', '==', 'sistema')
            );
            const sysSnap = await getDocs(sysQ);
            sysSnap.forEach(d => {
                const data = { id: d.id, ...d.data(), _scope: 'sistema' };
                if (!term || data.name?.toLowerCase().includes(term) || data.body?.toLowerCase().includes(term)) {
                    results.push(data);
                }
            });
        }
    } catch (e) {
        console.error('Erro ao buscar modelos:', e);
    }

    return results;
}
