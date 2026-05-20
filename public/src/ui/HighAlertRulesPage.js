// src/ui/HighAlertRulesPage.js
// Gestão das regras de alto risco (ISMP-Brasil) no Super Admin.
// Lista, cria, edita e ativa/desativa regras em `high_alert_rules`.

import { listHighAlertRules, saveHighAlertRule, toggleHighAlertRule } from '../services/medicationProfileService.js';
import { HelpPanel } from './HelpPanel.js';

function esc(s) { return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

const RULE_TYPE_LABELS = {
    substance:  'Substância',
    atc_prefix: 'Prefixo ATC',
};

export class HighAlertRulesPage {
    constructor(container) {
        this.container = container;
        this.rules     = [];
        this.loading   = false;
        this.filterType   = '';
        this.filterActive = 'all'; // 'all' | 'active' | 'inactive'
        this.filterQuery  = '';
    }

    render() {
        this.container.innerHTML = `
            <div class="flex items-center justify-between mb-6">
                <div>
                    <h2 class="text-2xl font-bold text-white flex items-center gap-2">
                        <span>⚠️</span> Regras de Alto Risco
                    </h2>
                    <p class="text-sm text-slate-400 mt-1">
                        Gerencia as regras ISMP-Brasil. Alterações entram em vigor no próximo
                        enriquecimento de medicamentos (backfill não automático).
                    </p>
                </div>
                <div class="flex items-center gap-2">
                    <button id="ha-help-btn"
                            title="Ajuda sobre regras de alto risco"
                            class="w-9 h-9 flex items-center justify-center rounded-full border border-slate-600
                                   text-slate-400 hover:text-white hover:border-indigo-500 hover:bg-indigo-950
                                   transition-colors text-base font-bold shrink-0">?</button>
                    <button id="ha-btn-new" class="flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-sm font-medium">
                        <i data-lucide="plus" class="w-4 h-4"></i> Nova regra
                    </button>
                </div>
            </div>

            <!-- Filtros -->
            <div class="flex flex-wrap gap-3 mb-4">
                <input id="ha-filter-q" type="text" placeholder="Buscar padrão…"
                       class="flex-1 min-w-[200px] px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm placeholder:text-slate-500" />
                <select id="ha-filter-type" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm">
                    <option value="">Todos os tipos</option>
                    <option value="substance">Substância</option>
                    <option value="atc_prefix">Prefixo ATC</option>
                </select>
                <select id="ha-filter-active" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm">
                    <option value="all">Todas</option>
                    <option value="active" selected>Ativas</option>
                    <option value="inactive">Inativas</option>
                </select>
                <button id="ha-btn-apply" class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm">
                    Aplicar
                </button>
            </div>

            <div id="ha-stats" class="text-xs text-slate-500 mb-3"></div>

            <!-- Tabela -->
            <div class="bg-slate-800/40 border border-slate-700 rounded-lg overflow-hidden">
                <table class="w-full text-sm">
                    <thead class="bg-slate-800 border-b border-slate-700">
                        <tr class="text-left text-slate-300">
                            <th class="px-4 py-3 font-medium w-40">Tipo</th>
                            <th class="px-4 py-3 font-medium">Padrão / Substância</th>
                            <th class="px-4 py-3 font-medium">Justificativa</th>
                            <th class="px-4 py-3 font-medium">Fonte</th>
                            <th class="px-4 py-3 font-medium text-center w-24">Status</th>
                            <th class="px-4 py-3 font-medium text-right w-36">Ações</th>
                        </tr>
                    </thead>
                    <tbody id="ha-tbody" class="divide-y divide-slate-700/60">
                        <tr><td colspan="6" class="px-4 py-12 text-center text-slate-500">Carregando…</td></tr>
                    </tbody>
                </table>
            </div>

            <!-- Modal de criação/edição -->
            <div id="ha-modal" class="hidden fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                <div class="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl w-full max-w-lg mx-4 p-6">
                    <h3 id="ha-modal-title" class="text-lg font-bold text-white mb-5">Nova Regra</h3>
                    <form id="ha-form" class="space-y-4">
                        <div>
                            <label class="block text-xs text-slate-400 mb-1">Tipo *</label>
                            <select id="ha-f-type" required class="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm">
                                <option value="substance">Substância</option>
                                <option value="atc_prefix">Prefixo ATC</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs text-slate-400 mb-1">Padrão (lowercase, sem acentos) *</label>
                            <input id="ha-f-pattern" type="text" required placeholder="ex: ketamina ou B01A"
                                   class="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm placeholder:text-slate-500" />
                            <p class="text-[10px] text-slate-500 mt-1">Para substância: lowercase sem acentos. Para ATC: maiúsculas (ex: N02A).</p>
                        </div>
                        <div>
                            <label class="block text-xs text-slate-400 mb-1">Justificativa</label>
                            <textarea id="ha-f-rationale" rows="2" placeholder="Motivo clínico…"
                                      class="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm placeholder:text-slate-500 resize-none"></textarea>
                        </div>
                        <div>
                            <label class="block text-xs text-slate-400 mb-1">Fonte</label>
                            <input id="ha-f-source" type="text" value="ISMP-Brasil 2024"
                                   class="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm" />
                        </div>
                        <div class="flex items-center gap-2">
                            <input id="ha-f-active" type="checkbox" checked class="w-4 h-4 rounded border-slate-700 bg-slate-800 text-rose-600" />
                            <label for="ha-f-active" class="text-sm text-slate-300">Ativa</label>
                        </div>
                        <div class="flex justify-end gap-3 pt-2">
                            <button type="button" id="ha-modal-cancel" class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm">Cancelar</button>
                            <button type="submit" id="ha-modal-save" class="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-sm font-medium">Salvar</button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        this._bindEvents();
        this._loadRules();
        if (window.lucide) window.lucide.createIcons();
    }

    _bindEvents() {
        this.container.querySelector('#ha-help-btn')?.addEventListener('click', () => HelpPanel.open('high_alert_rules'));
        this.container.querySelector('#ha-btn-apply')?.addEventListener('click', () => this._loadRules());
        this.container.querySelector('#ha-filter-q')?.addEventListener('keydown', e => { if (e.key === 'Enter') this._loadRules(); });
        this.container.querySelector('#ha-btn-new')?.addEventListener('click', () => this._openModal(null));
        this.container.querySelector('#ha-modal-cancel')?.addEventListener('click', () => this._closeModal());
        this.container.querySelector('#ha-form')?.addEventListener('submit', e => { e.preventDefault(); this._saveRule(); });
    }

    async _loadRules() {
        const q     = this.container.querySelector('#ha-filter-q')?.value.trim().toLowerCase() || '';
        const type  = this.container.querySelector('#ha-filter-type')?.value || '';
        const active = this.container.querySelector('#ha-filter-active')?.value || 'all';

        const tbody = this.container.querySelector('#ha-tbody');
        tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-12 text-center text-slate-500">Carregando…</td></tr>`;

        try {
            const all = await listHighAlertRules();
            this.rules = all;

            let filtered = all;
            if (type)   filtered = filtered.filter(r => r.rule_type === type);
            if (active === 'active')   filtered = filtered.filter(r => r.active !== false);
            if (active === 'inactive') filtered = filtered.filter(r => r.active === false);
            if (q) filtered = filtered.filter(r =>
                String(r.pattern || '').toLowerCase().includes(q) ||
                String(r.rationale || '').toLowerCase().includes(q)
            );

            const statsEl = this.container.querySelector('#ha-stats');
            if (statsEl) {
                const activeCount = all.filter(r => r.active !== false).length;
                statsEl.textContent = `${all.length} regras total • ${activeCount} ativas • exibindo ${filtered.length}`;
            }

            tbody.innerHTML = filtered.length === 0
                ? `<tr><td colspan="6" class="px-4 py-12 text-center text-slate-500">Nenhuma regra encontrada.</td></tr>`
                : filtered.map(r => this._rowHtml(r)).join('');

            // Bind row actions
            tbody.querySelectorAll('[data-action="edit"]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const rule = this.rules.find(r => r.id === btn.dataset.id);
                    if (rule) this._openModal(rule);
                });
            });
            tbody.querySelectorAll('[data-action="toggle"]').forEach(btn => {
                btn.addEventListener('click', () => this._toggleRule(btn.dataset.id, btn.dataset.active !== 'true'));
            });
        } catch (err) {
            tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-8 text-center text-rose-400">Erro: ${esc(err.message)}</td></tr>`;
        }

        if (window.lucide) window.lucide.createIcons();
    }

    _rowHtml(r) {
        const typeBadge = r.rule_type === 'atc_prefix'
            ? `<span class="text-[10px] bg-purple-500/15 text-purple-300 border border-purple-500/25 px-1.5 py-0.5 rounded font-bold">ATC</span>`
            : `<span class="text-[10px] bg-blue-500/15 text-blue-300 border border-blue-500/25 px-1.5 py-0.5 rounded font-bold">SUB</span>`;

        const statusBadge = r.active !== false
            ? `<span class="text-[10px] bg-rose-500/15 text-rose-400 border border-rose-500/25 px-2 py-0.5 rounded font-bold">Ativa</span>`
            : `<span class="text-[10px] bg-slate-600/40 text-slate-400 border border-slate-600 px-2 py-0.5 rounded">Inativa</span>`;

        const toggleLabel = r.active !== false ? 'Desativar' : 'Ativar';

        return `
            <tr class="hover:bg-slate-800/50 group ${r.active === false ? 'opacity-60' : ''}">
                <td class="px-4 py-3">${typeBadge}</td>
                <td class="px-4 py-3 font-mono text-sm text-slate-200">${esc(r.pattern)}</td>
                <td class="px-4 py-3 text-slate-400 text-xs max-w-[260px] truncate" title="${esc(r.rationale)}">${esc(r.rationale) || '—'}</td>
                <td class="px-4 py-3 text-slate-500 text-xs">${esc(r.source) || '—'}</td>
                <td class="px-4 py-3 text-center">${statusBadge}</td>
                <td class="px-4 py-3 text-right">
                    <div class="flex items-center justify-end gap-2">
                        <button data-action="edit" data-id="${esc(r.id)}"
                            class="text-[11px] px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-300 hover:text-white transition-colors">
                            Editar
                        </button>
                        <button data-action="toggle" data-id="${esc(r.id)}" data-active="${r.active !== false}"
                            class="text-[11px] px-2 py-1 rounded ${r.active !== false ? 'bg-rose-900/40 hover:bg-rose-800/60 text-rose-400' : 'bg-emerald-900/40 hover:bg-emerald-800/60 text-emerald-400'} transition-colors">
                            ${toggleLabel}
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }

    _openModal(rule) {
        const modal = this.container.querySelector('#ha-modal');
        const title = this.container.querySelector('#ha-modal-title');
        if (!modal) return;

        title.textContent = rule ? 'Editar Regra' : 'Nova Regra';
        this.container.querySelector('#ha-f-type').value     = rule?.rule_type || 'substance';
        this.container.querySelector('#ha-f-pattern').value  = rule?.pattern   || '';
        this.container.querySelector('#ha-f-rationale').value = rule?.rationale || '';
        this.container.querySelector('#ha-f-source').value   = rule?.source    || 'ISMP-Brasil 2024';
        this.container.querySelector('#ha-f-active').checked  = rule ? (rule.active !== false) : true;
        this._editingId = rule?.id || null;

        modal.classList.remove('hidden');
    }

    _closeModal() {
        this.container.querySelector('#ha-modal')?.classList.add('hidden');
        this._editingId = null;
    }

    async _saveRule() {
        const btn = this.container.querySelector('#ha-modal-save');
        btn.disabled = true;
        btn.textContent = 'Salvando…';

        try {
            const data = {
                rule_type: this.container.querySelector('#ha-f-type').value,
                pattern:   this.container.querySelector('#ha-f-pattern').value.trim(),
                rationale: this.container.querySelector('#ha-f-rationale').value.trim(),
                source:    this.container.querySelector('#ha-f-source').value.trim(),
                active:    this.container.querySelector('#ha-f-active').checked,
            };
            if (!data.pattern) { alert('Padrão obrigatório.'); return; }

            await saveHighAlertRule(this._editingId, data);
            this._closeModal();
            await this._loadRules();
        } catch (err) {
            alert('Erro: ' + err.message);
        } finally {
            btn.disabled = false;
            btn.textContent = 'Salvar';
        }
    }

    async _toggleRule(ruleId, newActive) {
        try {
            await toggleHighAlertRule(ruleId, newActive);
            await this._loadRules();
        } catch (err) {
            alert('Erro: ' + err.message);
        }
    }
}
