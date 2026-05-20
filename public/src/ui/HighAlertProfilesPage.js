// src/ui/HighAlertProfilesPage.js
// Listagem de medicamentos marcados como alto risco (cmed.is_high_alert=true).
// Permite filtrar por regra que disparou, visualizar o profile e criar exceções.

import { listHighAlertRules, listHighAlertProfiles, applySafetyOverride } from '../services/medicationProfileService.js';
import { MedicationProfileModal } from './MedicationProfileModal.js';

function esc(s) { return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function fmtDate(ts) {
    if (!ts) return '—';
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export class HighAlertProfilesPage {
    constructor(container) {
        this.container = container;
        this.rules     = [];
        this.items     = [];
        this.cursor    = null;
        this.cursors   = [null];
        this.page      = 0;
        this.hasMore   = false;
        this.loading   = false;
    }

    render() {
        this.container.innerHTML = `
            <div class="flex items-center justify-between mb-6">
                <div>
                    <h2 class="text-2xl font-bold text-white flex items-center gap-2">
                        <span>⚠️</span> Medicamentos Alto Risco
                    </h2>
                    <p class="text-sm text-slate-400 mt-1">
                        Profiles marcados como <strong class="text-rose-400">is_high_alert = true</strong>.
                        Clique no produto para ver detalhes ou criar uma exceção institucional.
                    </p>
                </div>
            </div>

            <!-- Filtros -->
            <div class="flex flex-wrap gap-3 mb-4">
                <select id="hap-filter-rule" class="flex-1 min-w-[240px] px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm">
                    <option value="">Todas as regras</option>
                </select>
                <button id="hap-btn-apply" class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm">Aplicar</button>
            </div>

            <div id="hap-stats" class="text-xs text-slate-500 mb-3"></div>

            <div class="bg-slate-800/40 border border-slate-700 rounded-lg overflow-hidden">
                <table class="w-full text-sm">
                    <thead class="bg-slate-800 border-b border-slate-700">
                        <tr class="text-left text-slate-300">
                            <th class="px-4 py-3 font-medium">Substância / Produto</th>
                            <th class="px-4 py-3 font-medium">Forma / Concentração</th>
                            <th class="px-4 py-3 font-medium">Regras disparadas</th>
                            <th class="px-4 py-3 font-medium">Avaliado em</th>
                            <th class="px-4 py-3 font-medium text-right">Ações</th>
                        </tr>
                    </thead>
                    <tbody id="hap-tbody" class="divide-y divide-slate-700/60">
                        <tr><td colspan="5" class="px-4 py-12 text-center text-slate-500">Carregando…</td></tr>
                    </tbody>
                </table>
            </div>

            <!-- Paginação -->
            <div class="flex items-center justify-between mt-4">
                <button id="hap-btn-prev" disabled
                    class="px-4 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 text-sm disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-700 transition-colors">
                    ← Anterior
                </button>
                <span id="hap-page-info" class="text-xs text-slate-500">Página 1</span>
                <button id="hap-btn-next" disabled
                    class="px-4 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 text-sm disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-700 transition-colors">
                    Próxima →
                </button>
            </div>

            <!-- Modal de override -->
            <div id="hap-override-modal" class="hidden fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                <div class="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl w-full max-w-md mx-4 p-6">
                    <h3 class="text-lg font-bold text-white mb-1">Criar Exceção de Segurança</h3>
                    <p id="hap-override-product" class="text-sm text-slate-400 mb-5"></p>
                    <div class="space-y-4">
                        <div>
                            <label class="block text-xs text-slate-400 mb-1">Tipo de exceção</label>
                            <select id="hap-override-type" class="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm">
                                <option value="false">Remover marcação alto risco (produto seguro neste contexto)</option>
                                <option value="true">Forçar marcação alto risco (mesmo sem corresponder às regras)</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs text-slate-400 mb-1">Justificativa *</label>
                            <textarea id="hap-override-reason" rows="3" required
                                placeholder="Motivo clínico ou institucional para a exceção…"
                                class="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm placeholder:text-slate-500 resize-none"></textarea>
                        </div>
                        <div class="bg-amber-900/20 border border-amber-500/20 rounded-lg px-3 py-2 text-xs text-amber-400">
                            ⚠️ Esta exceção substitui a avaliação automática de regras.
                            Registrada com auditoria completa (usuário, data, justificativa).
                        </div>
                        <div class="flex justify-end gap-3">
                            <button id="hap-override-cancel" class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm">Cancelar</button>
                            <button id="hap-override-save" class="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-sm font-medium">Aplicar exceção</button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        this._bindEvents();
        this._loadRulesForFilter().then(() => this._loadPage(0));
        if (window.lucide) window.lucide.createIcons();
    }

    async _loadRulesForFilter() {
        try {
            this.rules = await listHighAlertRules();
            const sel = this.container.querySelector('#hap-filter-rule');
            if (!sel) return;
            this.rules.forEach(r => {
                const opt = document.createElement('option');
                opt.value = r.id;
                opt.textContent = `[${r.rule_type === 'atc_prefix' ? 'ATC' : 'SUB'}] ${r.pattern}`;
                sel.appendChild(opt);
            });
        } catch (_) { /* silencioso */ }
    }

    _bindEvents() {
        this.container.querySelector('#hap-btn-apply')?.addEventListener('click', () => this._loadPage(0));
        this.container.querySelector('#hap-btn-prev')?.addEventListener('click', () => this._loadPage(this.page - 1));
        this.container.querySelector('#hap-btn-next')?.addEventListener('click', () => this._loadPage(this.page + 1));
        this.container.querySelector('#hap-override-cancel')?.addEventListener('click', () => this._closeOverride());
        this.container.querySelector('#hap-override-save')?.addEventListener('click', () => this._submitOverride());
    }

    async _loadPage(pageIdx) {
        if (this.loading) return;
        this.loading = true;

        const tbody    = this.container.querySelector('#hap-tbody');
        const prevBtn  = this.container.querySelector('#hap-btn-prev');
        const nextBtn  = this.container.querySelector('#hap-btn-next');
        const pageInfo = this.container.querySelector('#hap-page-info');
        tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-12 text-center text-slate-500">Carregando…</td></tr>`;

        try {
            const matchedRule = this.container.querySelector('#hap-filter-rule')?.value || null;
            const cursor = pageIdx > 0 ? (this.cursors[pageIdx] || null) : null;

            const { items, cursor: nextCursor, hasMore } = await listHighAlertProfiles({
                matchedRule: matchedRule || null,
                cursor,
                pageSize: 50,
            });

            this.items   = items;
            this.page    = pageIdx;
            this.hasMore = hasMore;

            // Salva cursor para a próxima página
            if (nextCursor && !this.cursors[pageIdx + 1]) {
                this.cursors[pageIdx + 1] = nextCursor;
            }

            const statsEl = this.container.querySelector('#hap-stats');
            if (statsEl) statsEl.textContent = `${items.length} medicamentos nesta página${hasMore ? ' — há mais' : ''}`;

            tbody.innerHTML = items.length === 0
                ? `<tr><td colspan="5" class="px-4 py-12 text-center text-slate-500">Nenhum medicamento de alto risco encontrado.</td></tr>`
                : items.map(item => this._rowHtml(item)).join('');

            // Bind actions
            tbody.querySelectorAll('[data-action="open"]').forEach(btn => {
                btn.addEventListener('click', () => new MedicationProfileModal(btn.dataset.id).open());
            });
            tbody.querySelectorAll('[data-action="override"]').forEach(btn => {
                const item = this.items.find(i => i.id === btn.dataset.id);
                if (item) this._openOverride(item);
                btn.addEventListener('click', () => {
                    const it = this.items.find(i => i.id === btn.dataset.id);
                    if (it) this._openOverride(it);
                });
            });

            prevBtn.disabled = pageIdx === 0;
            nextBtn.disabled = !hasMore;
            if (pageInfo) pageInfo.textContent = `Página ${pageIdx + 1}`;
        } catch (err) {
            tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-8 text-center text-rose-400">Erro: ${esc(err.message)}</td></tr>`;
        } finally {
            this.loading = false;
            if (window.lucide) window.lucide.createIcons();
        }
    }

    _rowHtml(item) {
        const cmed = item.cmed || {};
        const name = esc(cmed.name || item.id);
        const trade = esc(cmed.trade_name || '');
        const form  = esc(cmed.form || '');
        const conc  = esc(cmed.concentration || '');
        const rules = Array.isArray(cmed.high_alert_matched_rules) ? cmed.high_alert_matched_rules : [];
        const evalAt = cmed.high_alert_evaluated_at ? fmtDate(cmed.high_alert_evaluated_at) : '—';

        const rulesBadges = rules.length > 0
            ? rules.map(r => `<span class="text-[10px] bg-rose-500/10 text-rose-400 border border-rose-500/20 px-1.5 py-0.5 rounded font-mono">${esc(r)}</span>`).join(' ')
            : `<span class="text-slate-500 text-xs">heurística</span>`;

        // Badge de override ativo
        const overrideBadge = item.safety_override
            ? `<span class="text-[10px] bg-amber-500/15 text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded ml-1">exceção</span>`
            : '';

        return `
            <tr class="hover:bg-slate-800/50 group cursor-pointer">
                <td class="px-4 py-3">
                    <div class="font-semibold text-white text-sm">${name}${overrideBadge}</div>
                    <div class="text-xs text-slate-400 mt-0.5">${trade}</div>
                    <div class="text-[10px] text-slate-600 font-mono mt-0.5">${esc(item.id)}</div>
                </td>
                <td class="px-4 py-3 text-slate-300 text-xs">
                    <div>${form}</div>
                    <div class="text-slate-500">${conc}</div>
                </td>
                <td class="px-4 py-3">
                    <div class="flex flex-wrap gap-1">${rulesBadges}</div>
                </td>
                <td class="px-4 py-3 text-slate-500 text-xs">${evalAt}</td>
                <td class="px-4 py-3 text-right">
                    <div class="flex items-center justify-end gap-2">
                        <button data-action="open" data-id="${esc(item.id)}"
                            class="text-[11px] px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-300 hover:text-white transition-colors">
                            Ver
                        </button>
                        <button data-action="override" data-id="${esc(item.id)}"
                            class="text-[11px] px-2 py-1 rounded bg-amber-900/40 hover:bg-amber-800/60 text-amber-400 transition-colors">
                            Exceção
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }

    _openOverride(item) {
        const cmed = item.cmed || {};
        const modal = this.container.querySelector('#hap-override-modal');
        const productEl = this.container.querySelector('#hap-override-product');
        if (!modal) return;

        productEl.textContent = `${cmed.name || item.id} — ${cmed.trade_name || ''} ${cmed.form || ''}`.trim();
        this.container.querySelector('#hap-override-reason').value = '';
        this._overrideTarget = item.id;
        modal.classList.remove('hidden');
    }

    _closeOverride() {
        this.container.querySelector('#hap-override-modal')?.classList.add('hidden');
        this._overrideTarget = null;
    }

    async _submitOverride() {
        const reason = this.container.querySelector('#hap-override-reason')?.value.trim();
        if (!reason) { alert('Justificativa obrigatória.'); return; }

        const typeVal = this.container.querySelector('#hap-override-type')?.value;
        const is_high_alert_override = typeVal === 'true';

        const btn = this.container.querySelector('#hap-override-save');
        btn.disabled = true;
        btn.textContent = 'Aplicando…';

        try {
            await applySafetyOverride(this._overrideTarget, { is_high_alert_override, reason });
            this._closeOverride();
            await this._loadPage(this.page);
        } catch (err) {
            alert('Erro ao aplicar exceção: ' + err.message);
        } finally {
            btn.disabled = false;
            btn.textContent = 'Aplicar exceção';
        }
    }
}
