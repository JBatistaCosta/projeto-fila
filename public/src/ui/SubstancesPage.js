// src/ui/SubstancesPage.js
// Gestão da coleção canônica de substâncias (substances/).
// Lista, filtra, edita e gerencia aliases.

import {
    listSubstances,
    getSubstance,
    updateSubstance,
    addSubstanceAlias,
    removeSubstanceAlias,
    approveSubstanceAsCanonical,
} from '../services/medicationProfileService.js';
import { HelpPanel } from './HelpPanel.js';

function esc(s) { return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

const SOURCE_LABELS = {
    dcb:          'DCB',
    derived_cmed: 'Derivada',
    manual:       'Manual',
};

const SOURCE_BADGE = {
    dcb:          'bg-emerald-900 text-emerald-300',
    derived_cmed: 'bg-amber-900 text-amber-300',
    manual:       'bg-blue-900 text-blue-300',
};

export class SubstancesPage {
    constructor(container) {
        this.container   = container;
        this.items       = [];
        this.cursor      = null;
        this.hasMore     = false;
        this.loading     = false;
        this.filterSource    = '';
        this.filterHighAlert = 'all'; // 'all' | 'yes' | 'no'
        this.filterQuery     = '';
        this._modalSubstance = null;
    }

    render() {
        this.container.innerHTML = `
            <div class="flex items-center justify-between mb-6">
                <div>
                    <h2 class="text-2xl font-bold text-white flex items-center gap-2">
                        <span>🧪</span> Substâncias Canônicas
                    </h2>
                    <p class="text-sm text-slate-400 mt-1">
                        Coleção de substâncias canônicas com DCB/ANVISA como autoridade.
                        Derivadas do CMED podem ser aprovadas como canônicas após revisão.
                    </p>
                </div>
                <button id="sub-help-btn"
                        title="Ajuda sobre substâncias canônicas"
                        class="w-9 h-9 flex items-center justify-center rounded-full border border-slate-600
                               text-slate-400 hover:text-white hover:border-indigo-500 hover:bg-indigo-950
                               transition-colors text-base font-bold shrink-0">?</button>
            </div>

            <!-- Filtros -->
            <div class="flex flex-wrap gap-3 mb-4">
                <input id="sub-filter-q" type="text" placeholder="Buscar por nome…"
                       class="flex-1 min-w-[200px] px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm placeholder:text-slate-500" />
                <select id="sub-filter-source" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm">
                    <option value="">Todas as fontes</option>
                    <option value="dcb">DCB</option>
                    <option value="derived_cmed">Derivada CMED</option>
                    <option value="manual">Manual</option>
                </select>
                <select id="sub-filter-ha" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm">
                    <option value="all">Todos</option>
                    <option value="yes">Alto risco</option>
                    <option value="no">Sem alto risco</option>
                </select>
                <button id="sub-btn-filter" class="px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white text-sm">
                    Filtrar
                </button>
            </div>

            <!-- Tabela -->
            <div class="overflow-x-auto rounded-xl border border-slate-700">
                <table class="w-full text-sm text-slate-300">
                    <thead class="bg-slate-800 text-xs text-slate-400 uppercase">
                        <tr>
                            <th class="px-4 py-3 text-left">Nome Canônico</th>
                            <th class="px-4 py-3 text-left">DCB</th>
                            <th class="px-4 py-3 text-left">Fonte</th>
                            <th class="px-4 py-3 text-left">Alto Risco</th>
                            <th class="px-4 py-3 text-left">Aliases</th>
                            <th class="px-4 py-3 text-left">Ações</th>
                        </tr>
                    </thead>
                    <tbody id="sub-tbody" class="divide-y divide-slate-700"></tbody>
                </table>
            </div>

            <!-- Paginação -->
            <div class="mt-4 flex justify-center">
                <button id="sub-btn-more" class="hidden px-5 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm">
                    Carregar mais
                </button>
                <p id="sub-empty" class="hidden text-slate-500 text-sm">Nenhuma substância encontrada.</p>
            </div>

            <!-- Modal de edição -->
            <div id="sub-modal" class="hidden fixed inset-0 z-50 flex items-center justify-center bg-black/60">
                <div class="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg mx-4 overflow-y-auto max-h-[90vh]">
                    <div class="flex items-center justify-between px-6 py-4 border-b border-slate-700">
                        <h3 class="text-lg font-semibold text-white" id="sub-modal-title">Substância</h3>
                        <button id="sub-modal-close" class="text-slate-400 hover:text-white"><i data-lucide="x" class="w-5 h-5"></i></button>
                    </div>
                    <div class="p-6 space-y-5">
                        <div>
                            <label class="block text-xs text-slate-400 mb-1">Nome canônico</label>
                            <input id="sub-modal-name" type="text"
                                class="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm" />
                        </div>
                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <label class="block text-xs text-slate-400 mb-1">Código DCB</label>
                                <input id="sub-modal-dcb" type="text" readonly
                                    class="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-600 text-slate-400 text-sm cursor-not-allowed" />
                            </div>
                            <div>
                                <label class="block text-xs text-slate-400 mb-1">Fonte</label>
                                <input id="sub-modal-source" type="text" readonly
                                    class="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-600 text-slate-400 text-sm cursor-not-allowed" />
                            </div>
                        </div>
                        <div class="flex items-center gap-3">
                            <input id="sub-modal-compound" type="checkbox" class="w-4 h-4 accent-indigo-600" />
                            <label for="sub-modal-compound" class="text-sm text-slate-300">Medicamento composto</label>
                        </div>

                        <!-- Aliases -->
                        <div>
                            <label class="block text-xs text-slate-400 mb-2">Aliases (sinônimos CMED)</label>
                            <div id="sub-modal-aliases" class="flex flex-wrap gap-2 mb-2"></div>
                            <div class="flex gap-2">
                                <input id="sub-modal-alias-input" type="text" placeholder="Novo alias…"
                                    class="flex-1 px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm" />
                                <button id="sub-modal-alias-add" class="px-3 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white text-sm">
                                    Adicionar
                                </button>
                            </div>
                        </div>

                        <!-- Botão aprovar como canônica -->
                        <div id="sub-modal-approve-wrap" class="hidden">
                            <button id="sub-modal-approve"
                                class="w-full px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-medium">
                                ✅ Aprovar como Canônica (DCB Manual)
                            </button>
                        </div>
                    </div>
                    <div class="px-6 py-4 border-t border-slate-700 flex justify-end gap-3">
                        <button id="sub-modal-cancel" class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm">Cancelar</button>
                        <button id="sub-modal-save" class="px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white text-sm font-medium">Salvar</button>
                    </div>
                </div>
            </div>
        `;

        this._bindEvents();
        this._loadSubstances(true);
    }

    _bindEvents() {
        this.container.querySelector('#sub-help-btn')?.addEventListener('click', () => HelpPanel.open('substances'));

        this.container.querySelector('#sub-btn-filter').addEventListener('click', () => {
            this.filterQuery     = this.container.querySelector('#sub-filter-q').value.trim();
            this.filterSource    = this.container.querySelector('#sub-filter-source').value;
            this.filterHighAlert = this.container.querySelector('#sub-filter-ha').value;
            this._loadSubstances(true);
        });

        this.container.querySelector('#sub-filter-q').addEventListener('keydown', e => {
            if (e.key === 'Enter') this.container.querySelector('#sub-btn-filter').click();
        });

        this.container.querySelector('#sub-btn-more').addEventListener('click', () => {
            this._loadSubstances(false);
        });

        // Modal
        const closeModal = () => this._closeModal();
        this.container.querySelector('#sub-modal-close').addEventListener('click', closeModal);
        this.container.querySelector('#sub-modal-cancel').addEventListener('click', closeModal);
        this.container.querySelector('#sub-modal').addEventListener('click', e => {
            if (e.target === e.currentTarget) closeModal();
        });

        this.container.querySelector('#sub-modal-save').addEventListener('click', () => this._saveSubstance());
        this.container.querySelector('#sub-modal-alias-add').addEventListener('click', () => this._addAlias());
        this.container.querySelector('#sub-modal-alias-input').addEventListener('keydown', e => {
            if (e.key === 'Enter') this._addAlias();
        });
        this.container.querySelector('#sub-modal-approve').addEventListener('click', () => this._approve());
    }

    async _loadSubstances(reset) {
        if (this.loading) return;
        this.loading = true;

        if (reset) {
            this.items  = [];
            this.cursor = null;
        }

        try {
            const isHighAlert = this.filterHighAlert === 'yes' ? true
                : this.filterHighAlert === 'no' ? false : null;

            const { items, cursor, hasMore } = await listSubstances({
                source:       this.filterSource || null,
                isHighAlert,
                search:       this.filterQuery || null,
                cursor:       this.cursor,
                pageSize:     50,
            });

            if (reset) this.items = items;
            else this.items.push(...items);

            this.cursor  = cursor;
            this.hasMore = hasMore;
            this._renderTable();
        } catch (err) {
            console.error('[SubstancesPage] Erro ao carregar:', err);
        } finally {
            this.loading = false;
        }
    }

    _renderTable() {
        const tbody  = this.container.querySelector('#sub-tbody');
        const btnMore = this.container.querySelector('#sub-btn-more');
        const emptyEl = this.container.querySelector('#sub-empty');

        if (this.items.length === 0) {
            tbody.innerHTML = '';
            emptyEl.classList.remove('hidden');
            btnMore.classList.add('hidden');
            return;
        }

        emptyEl.classList.add('hidden');
        btnMore.classList.toggle('hidden', !this.hasMore);

        tbody.innerHTML = this.items.map(s => this._rowHtml(s)).join('');

        // Bind edit buttons
        tbody.querySelectorAll('[data-sub-edit]').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-sub-edit');
                const sub = this.items.find(s => s.id === id);
                if (sub) this._openModal(sub);
            });
        });

        if (window.lucide) window.lucide.createIcons();
    }

    _rowHtml(s) {
        const source    = SOURCE_LABELS[s.source] || s.source;
        const badgeCls  = SOURCE_BADGE[s.source]  || 'bg-slate-700 text-slate-300';
        const haIcon    = s.is_high_alert
            ? '<span title="Alto risco ISMP" class="text-rose-400">⚠️</span>'
            : '<span class="text-slate-600">—</span>';
        const dcb = s.dcb_code ? `<span class="font-mono text-xs text-slate-400">${esc(s.dcb_code)}</span>` : '<span class="text-slate-600">—</span>';
        const aliases = Array.isArray(s.aliases) && s.aliases.length > 0
            ? `<span class="text-slate-400 text-xs">${s.aliases.length} alias${s.aliases.length > 1 ? 'es' : ''}</span>`
            : '<span class="text-slate-600 text-xs">—</span>';

        return `<tr class="hover:bg-slate-800/40 transition-colors">
            <td class="px-4 py-3 font-medium text-white">${esc(s.name_canonical)}</td>
            <td class="px-4 py-3">${dcb}</td>
            <td class="px-4 py-3">
                <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${badgeCls}">${esc(source)}</span>
            </td>
            <td class="px-4 py-3">${haIcon}</td>
            <td class="px-4 py-3">${aliases}</td>
            <td class="px-4 py-3">
                <button data-sub-edit="${esc(s.id)}"
                    class="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300">
                    <i data-lucide="pencil" class="w-3.5 h-3.5"></i> Editar
                </button>
            </td>
        </tr>`;
    }

    _openModal(substance) {
        this._modalSubstance = substance;
        const m = this.container.querySelector('#sub-modal');

        this.container.querySelector('#sub-modal-title').textContent = substance.name_canonical;
        this.container.querySelector('#sub-modal-name').value        = substance.name_canonical || '';
        this.container.querySelector('#sub-modal-dcb').value         = substance.dcb_code || '—';
        this.container.querySelector('#sub-modal-source').value      = SOURCE_LABELS[substance.source] || substance.source || '—';
        this.container.querySelector('#sub-modal-compound').checked  = !!substance.is_compound;

        this._renderAliases(substance.aliases || []);

        // Mostra botão de aprovação apenas para derived_cmed
        const approveWrap = this.container.querySelector('#sub-modal-approve-wrap');
        approveWrap.classList.toggle('hidden', substance.source !== 'derived_cmed');

        m.classList.remove('hidden');
        if (window.lucide) window.lucide.createIcons();
    }

    _renderAliases(aliases) {
        const container = this.container.querySelector('#sub-modal-aliases');
        container.innerHTML = aliases.map(a => `
            <span class="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-slate-700 text-slate-300 text-xs">
                ${esc(a)}
                <button data-alias-remove="${esc(a)}" class="text-slate-400 hover:text-rose-400 ml-1">✕</button>
            </span>
        `).join('');

        container.querySelectorAll('[data-alias-remove]').forEach(btn => {
            btn.addEventListener('click', () => this._removeAlias(btn.getAttribute('data-alias-remove')));
        });
    }

    _closeModal() {
        this.container.querySelector('#sub-modal').classList.add('hidden');
        this._modalSubstance = null;
    }

    async _saveSubstance() {
        if (!this._modalSubstance) return;
        const btn = this.container.querySelector('#sub-modal-save');
        btn.disabled = true;
        btn.textContent = 'Salvando…';

        try {
            const newName = this.container.querySelector('#sub-modal-name').value.trim();
            const fields = {
                name_canonical: newName,
                is_compound:    this.container.querySelector('#sub-modal-compound').checked,
            };
            await updateSubstance(this._modalSubstance.id, fields);
            // Atualiza item local
            const idx = this.items.findIndex(s => s.id === this._modalSubstance.id);
            if (idx !== -1) {
                this.items[idx] = { ...this.items[idx], ...fields, name_lower: newName.toLowerCase() };
                this._renderTable();
            }
            this._closeModal();
        } catch (err) {
            alert('Erro ao salvar: ' + err.message);
        } finally {
            btn.disabled = false;
            btn.textContent = 'Salvar';
        }
    }

    async _addAlias() {
        if (!this._modalSubstance) return;
        const input = this.container.querySelector('#sub-modal-alias-input');
        const alias = input.value.trim();
        if (!alias) return;

        try {
            await addSubstanceAlias(this._modalSubstance.id, alias);
            const newAliases = [...(this._modalSubstance.aliases || []), alias.toUpperCase()];
            this._modalSubstance = { ...this._modalSubstance, aliases: newAliases };
            this._renderAliases(newAliases);
            input.value = '';
        } catch (err) {
            alert('Erro ao adicionar alias: ' + err.message);
        }
    }

    async _removeAlias(alias) {
        if (!this._modalSubstance) return;
        try {
            await removeSubstanceAlias(this._modalSubstance.id, alias);
            const newAliases = (this._modalSubstance.aliases || []).filter(a => a !== alias.toUpperCase());
            this._modalSubstance = { ...this._modalSubstance, aliases: newAliases };
            this._renderAliases(newAliases);
        } catch (err) {
            alert('Erro ao remover alias: ' + err.message);
        }
    }

    async _approve() {
        if (!this._modalSubstance) return;
        if (!confirm('Aprovar esta substância como canônica (DCB Manual)? Isso muda source para "manual".')) return;
        try {
            await approveSubstanceAsCanonical(this._modalSubstance.id);
            this._modalSubstance = { ...this._modalSubstance, source: 'manual' };
            // Atualiza na lista
            const idx = this.items.findIndex(s => s.id === this._modalSubstance.id);
            if (idx !== -1) { this.items[idx] = { ...this.items[idx], source: 'manual' }; this._renderTable(); }
            this._closeModal();
        } catch (err) {
            alert('Erro ao aprovar: ' + err.message);
        }
    }
}
