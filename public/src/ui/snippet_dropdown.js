// src/ui/snippet_dropdown.js
// ═══════════════════════════════════════════════════════════════════════════════
// MENU FLUTUANTE DE SNIPPETS / MODELOS
// Ativado por '/' ou ';' nos campos SOAP do prontuário médico.
// ═══════════════════════════════════════════════════════════════════════════════

import { searchTemplates } from '../modules/templates_manager.js';
import {
    resolveKnownTags,
    getUnknownTags,
    buildDynamicForm,
    collectDynamicFormValues,
    applyAllTags
} from '../services/template_engine.js';

const TRIGGER_CHARS = ['/', ';'];
const MIN_SEARCH_LENGTH = 0; // Show all on trigger
const DEBOUNCE_MS = 250;
const MAX_RESULTS = 12;

let _dropdown = null;
let _activeField = null;
let _searchBuffer = '';
let _debounceTimer = null;
let _triggerIndex = -1;
let _results = [];
let _selectedIdx = 0;
let _isOpen = false;
let _initialized = false;

// Scope badge colors
const SCOPE_BADGES = {
    pessoal: { label: 'Pessoal', class: 'bg-violet-100 text-violet-700 border-violet-200' },
    unidade: { label: 'Unidade', class: 'bg-indigo-100 text-indigo-700 border-indigo-200' },
    sistema: { label: 'Sistema', class: 'bg-slate-100 text-slate-600 border-slate-200' },
};

// ═══════════════════════════════════════════════════════════════════════════════
// PUBLIC: Initialize snippet dropdown on SOAP textareas
// ═══════════════════════════════════════════════════════════════════════════════

export function initSnippetDropdown() {
    if (_initialized) return;

    // Create dropdown DOM element once
    _createDropdown();

    // Attach to all textarea/input with data-snippet-enabled
    const fields = document.querySelectorAll('[data-snippet-enabled="true"]');
    fields.forEach(field => {
        field.addEventListener('keydown', _handleKeydown);
        field.addEventListener('input', _handleInput);
        field.addEventListener('blur', () => setTimeout(_close, 200));
    });

    // Global click to close
    document.addEventListener('click', (e) => {
        if (_isOpen && !_dropdown?.contains(e.target) && e.target !== _activeField) {
            _close();
        }
    });

    _initialized = true;
}

/**
 * Cleanup when navigating away from doctor view.
 */
export function destroySnippetDropdown() {
    _close();
    const fields = document.querySelectorAll('[data-snippet-enabled="true"]');
    fields.forEach(field => {
        field.removeEventListener('keydown', _handleKeydown);
        field.removeEventListener('input', _handleInput);
    });
    _dropdown?.remove();
    _dropdown = null;
    _initialized = false;
}

// ═══════════════════════════════════════════════════════════════════════════════
// DOM
// ═══════════════════════════════════════════════════════════════════════════════

function _createDropdown() {
    if (_dropdown) return;

    _dropdown = document.createElement('div');
    _dropdown.id = 'snippet-dropdown';
    _dropdown.className = `
        fixed z-[60] bg-white border border-slate-200 rounded-xl shadow-2xl
        max-h-80 w-96 overflow-hidden flex flex-col
        transition-all origin-top-left
        hidden
    `.trim();

    _dropdown.innerHTML = `
        <div class="flex items-center gap-2 px-3 py-2 border-b bg-slate-50 rounded-t-xl">
            <span class="text-slate-400 text-xs">🔍</span>
            <input type="text" id="snippet-search-input"
                class="flex-1 bg-transparent border-none outline-none text-sm text-slate-700 placeholder-slate-400"
                placeholder="Buscar modelo ou snippet...">
            <span class="text-[10px] text-slate-400 bg-slate-200 px-1.5 py-0.5 rounded font-mono">ESC</span>
        </div>
        <div id="snippet-results" class="flex-1 overflow-y-auto"></div>
        <div class="px-3 py-1.5 border-t bg-slate-50 rounded-b-xl text-[10px] text-slate-400 flex justify-between">
            <span>↑↓ navegar</span>
            <span>↵ inserir</span>
        </div>
    `;

    document.body.appendChild(_dropdown);

    // Search input handling
    const searchInput = _dropdown.querySelector('#snippet-search-input');
    searchInput?.addEventListener('input', (e) => {
        _searchBuffer = e.target.value;
        _debouncedSearch();
    });

    searchInput?.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            _selectedIdx = Math.min(_selectedIdx + 1, _results.length - 1);
            _renderResults();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            _selectedIdx = Math.max(_selectedIdx - 1, 0);
            _renderResults();
        } else if (e.key === 'Enter') {
            e.preventDefault();
            _selectResult(_selectedIdx);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            _close();
            _activeField?.focus();
        }
    });
}

// ═══════════════════════════════════════════════════════════════════════════════
// EVENT HANDLERS
// ═══════════════════════════════════════════════════════════════════════════════

function _handleKeydown(e) {
    if (_isOpen) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
            // Redirect to dropdown search input
            e.preventDefault();
            const searchInput = _dropdown?.querySelector('#snippet-search-input');
            searchInput?.focus();
            searchInput?.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, bubbles: true }));
            return;
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            _close();
            return;
        }
    }
}

function _handleInput(e) {
    const field = e.target;
    const value = field.value;
    const cursorPos = field.selectionStart;

    // Check if last typed char is a trigger
    if (cursorPos > 0) {
        const lastChar = value[cursorPos - 1];
        if (TRIGGER_CHARS.includes(lastChar)) {
            // Check it's at start of line or after whitespace
            const charBefore = cursorPos > 1 ? value[cursorPos - 2] : '\n';
            if (charBefore === '\n' || charBefore === ' ' || charBefore === '\t' || cursorPos === 1) {
                _activeField = field;
                _triggerIndex = cursorPos - 1;
                _searchBuffer = '';
                _open(field, cursorPos);
                return;
            }
        }
    }

    // If dropdown is open, update search from text after trigger
    if (_isOpen && _activeField === field) {
        const afterTrigger = value.substring(_triggerIndex + 1, cursorPos);
        if (afterTrigger.includes('\n') || afterTrigger.includes(' ')) {
            _close();
            return;
        }
        _searchBuffer = afterTrigger;
        const searchInput = _dropdown?.querySelector('#snippet-search-input');
        if (searchInput) searchInput.value = _searchBuffer;
        _debouncedSearch();
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// OPEN / CLOSE / POSITION
// ═══════════════════════════════════════════════════════════════════════════════

function _open(field, cursorPos) {
    if (!_dropdown) return;
    _isOpen = true;
    _selectedIdx = 0;

    // Position dropdown near the field
    const rect = field.getBoundingClientRect();
    // Approximate line height and cursor position
    const lineHeight = parseInt(getComputedStyle(field).lineHeight) || 20;
    const lines = field.value.substring(0, cursorPos).split('\n');
    const currentLine = lines.length - 1;
    const top = Math.min(rect.top + (currentLine + 1) * lineHeight + 4, window.innerHeight - 340);
    const left = Math.min(rect.left + 16, window.innerWidth - 400);

    _dropdown.style.top = `${top}px`;
    _dropdown.style.left = `${left}px`;
    _dropdown.classList.remove('hidden');

    // Focus search
    const searchInput = _dropdown.querySelector('#snippet-search-input');
    if (searchInput) {
        searchInput.value = '';
        // Don't steal focus immediately so user can continue typing
    }

    // Load all templates
    _debouncedSearch();
}

function _close() {
    if (!_dropdown) return;
    _isOpen = false;
    _dropdown.classList.add('hidden');
    _results = [];
    _searchBuffer = '';
    _triggerIndex = -1;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SEARCH & RESULTS
// ═══════════════════════════════════════════════════════════════════════════════

function _debouncedSearch() {
    clearTimeout(_debounceTimer);
    _debounceTimer = setTimeout(_doSearch, DEBOUNCE_MS);
}

async function _doSearch() {
    const container = _dropdown?.querySelector('#snippet-results');
    if (!container) return;

    container.innerHTML = '<div class="flex justify-center py-6"><span class="text-slate-400 text-xs animate-pulse">Buscando...</span></div>';

    try {
        const all = await searchTemplates(_searchBuffer);
        _results = all.slice(0, MAX_RESULTS);
        _selectedIdx = 0;
        _renderResults();
    } catch (e) {
        container.innerHTML = '<div class="px-3 py-4 text-xs text-red-500">Erro ao buscar modelos.</div>';
    }
}

function _renderResults() {
    const container = _dropdown?.querySelector('#snippet-results');
    if (!container) return;

    if (_results.length === 0) {
        container.innerHTML = `
            <div class="flex flex-col items-center py-6 text-slate-400">
                <span class="text-2xl mb-1">📄</span>
                <span class="text-xs">Nenhum modelo encontrado.</span>
            </div>`;
        return;
    }

    container.innerHTML = _results.map((t, idx) => {
        const active = idx === _selectedIdx;
        const scopeBadge = SCOPE_BADGES[t._scope] || SCOPE_BADGES.pessoal;
        const highlighted = t.governance?.highlightInRecord;

        // Strip HTML for preview
        const plainPreview = _stripHtml(t.body || '').substring(0, 80);

        return `
            <div class="snippet-result-item px-3 py-2.5 cursor-pointer border-b border-slate-100 transition-all
                        ${active ? 'bg-indigo-50' : 'hover:bg-slate-50'}
                        ${highlighted ? 'border-l-2 border-l-amber-400' : ''}"
                 data-idx="${idx}">
                <div class="flex items-center gap-2">
                    <span class="font-bold text-sm text-slate-800 flex-1 truncate">
                        ${highlighted ? '⭐ ' : ''}${_escHtml(t.name)}
                    </span>
                    <span class="px-1.5 py-0.5 rounded text-[9px] font-bold border ${scopeBadge.class}">
                        ${scopeBadge.label}
                    </span>
                </div>
                <p class="text-[11px] text-slate-400 mt-0.5 truncate">${_escHtml(plainPreview)}</p>
            </div>`;
    }).join('');

    // Bind clicks
    container.querySelectorAll('.snippet-result-item').forEach(el => {
        el.addEventListener('click', () => {
            const idx = parseInt(el.dataset.idx);
            _selectResult(idx);
        });
        el.addEventListener('mouseenter', () => {
            _selectedIdx = parseInt(el.dataset.idx);
            _renderResults();
        });
    });

    // Scroll active into view
    const activeEl = container.querySelector('.bg-indigo-50');
    activeEl?.scrollIntoView({ block: 'nearest' });
}

// ═══════════════════════════════════════════════════════════════════════════════
// INSERT TEMPLATE
// ═══════════════════════════════════════════════════════════════════════════════

async function _selectResult(idx) {
    const template = _results[idx];
    if (!template || !_activeField) return;

    _close();

    const body = template.body || '';
    const plainText = _stripHtml(body);

    // Get current patient from window state
    const patient = _getActivePatient();

    // Check for unknown tags
    const unknownTags = getUnknownTags(plainText, patient);

    if (unknownTags.length > 0) {
        // Show dynamic form modal
        await _showDynamicFormModal(plainText, patient, unknownTags, template);
    } else {
        // Direct insertion
        const { finalText, varsSnapshot } = applyAllTags(plainText, patient);
        _insertIntoField(finalText);
        _storeVarsSnapshot(varsSnapshot);
    }
}

function _insertIntoField(text) {
    if (!_activeField) return;

    const field = _activeField;
    const value = field.value;

    // Remove the trigger character and any search text
    const before = value.substring(0, _triggerIndex);
    const after = value.substring(field.selectionStart);

    field.value = before + text + after;

    // Set cursor after inserted text
    const newPos = before.length + text.length;
    field.selectionStart = newPos;
    field.selectionEnd = newPos;
    field.focus();

    // Trigger input event for any listeners
    field.dispatchEvent(new Event('input', { bubbles: true }));
}

async function _showDynamicFormModal(text, patient, unknownTags, template) {
    const formHtml = buildDynamicForm(unknownTags);
    const overlay = document.createElement('div');
    overlay.id = 'snippet-dynamic-overlay';
    overlay.className = 'fixed inset-0 bg-black/50 z-[65] flex items-center justify-center backdrop-blur-sm p-4 animate-fade-in';
    overlay.innerHTML = `
        <div class="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
            <h3 class="text-lg font-bold text-slate-800 mb-1 flex items-center gap-2">
                📝 ${_escHtml(template.name)}
            </h3>
            <p class="text-xs text-slate-500 mb-4">Preencha as variáveis abaixo para completar o modelo.</p>
            ${formHtml}
        </div>
    `;
    document.body.appendChild(overlay);

    return new Promise((resolve) => {
        // Confirm
        overlay.querySelector('#tpl-dynamic-confirm')?.addEventListener('click', () => {
            const manualValues = collectDynamicFormValues();
            const { finalText, varsSnapshot } = applyAllTags(text, patient, manualValues);
            _insertIntoField(finalText);
            _storeVarsSnapshot(varsSnapshot);
            overlay.remove();
            resolve();
        });

        // Cancel
        overlay.querySelector('#tpl-dynamic-cancel')?.addEventListener('click', () => {
            overlay.remove();
            _activeField?.focus();
            resolve();
        });

        // Click backdrop
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                overlay.remove();
                _activeField?.focus();
                resolve();
            }
        });

        // Focus first input
        setTimeout(() => {
            overlay.querySelector('.tpl-dynamic-input')?.focus();
        }, 100);
    });
}

function _storeVarsSnapshot(snapshot) {
    if (!snapshot || Object.keys(snapshot).length === 0) return;
    // Store in window for later use when saving consultation
    if (!window._templateVarsSnapshots) window._templateVarsSnapshots = [];
    window._templateVarsSnapshots.push({
        timestamp: new Date().toISOString(),
        vars: snapshot,
    });
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

function _getActivePatient() {
    try {
        const s = window.state;
        if (!s?.patients || !s?.user) return null;
        return s.patients.find(p =>
            (p.status === 'em-atendimento' || p.status === 'em-retorno') &&
            p.attendedBy === s.user.uid
        ) || null;
    } catch (e) { return null; }
}

function _stripHtml(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || '';
}

function _escHtml(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
}
