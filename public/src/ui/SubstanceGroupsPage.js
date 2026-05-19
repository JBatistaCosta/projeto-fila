// src/ui/SubstanceGroupsPage.js
// Tabela paginada de substance_groups — permite buscar grupos por princípio ativo
// e abrir o SubstanceGroupModal para edição clínica em lote.

import { listSubstanceGroups } from '../services/medicationProfileService.js';
import { SubstanceGroupModal } from './SubstanceGroupModal.js';

// ── Helpers de formatação PT-BR ──────────────────────────────────────────────
/** Converte "0.5mg/mL" → "0,5mg/mL" (decimal anglo → PT-BR). */
function toPtBrDecimal(s) {
    if (s == null) return s;
    return String(s).replace(/(\d)\.(\d)/g, '$1,$2');
}
/** Formata inteiros com separador de milhar PT-BR: 12345 → "12.345" */
function fmtInt(n) {
    const v = Number(n);
    return Number.isFinite(v) ? v.toLocaleString('pt-BR') : String(n ?? '');
}

const ENRICHMENT_LABELS = {
    pending:      { label: 'Pendente',  cls: 'bg-slate-700 text-slate-300' },
    partial:      { label: 'Parcial',   cls: 'bg-amber-700 text-amber-100' },
    complete:     { label: 'Completo',  cls: 'bg-emerald-700 text-emerald-100' },
    needs_review: { label: 'Revisar',   cls: 'bg-rose-700 text-rose-100' },
};

export class SubstanceGroupsPage {
    constructor(container) {
        this.container = container;
        this.cursor    = null;
        this.cursors   = [null];
        this.filters   = {};
        this.loading   = false;
        this.lastResult = null;
    }

    render() {
        this.container.innerHTML = `
            <div class="flex items-center justify-between mb-6">
                <div>
                    <h2 class="text-2xl font-bold text-white">Grupos de Princípio Ativo</h2>
                    <p class="text-sm text-slate-400 mt-1">
                        Cada grupo agrupa todos os medicamentos do mesmo princípio ativo + concentração + forma.
                        Editar aqui afeta todos os membros do grupo.
                    </p>
                </div>
            </div>

            <div class="flex flex-wrap gap-3 mb-4">
                <input id="sg-filter-substance" type="text" placeholder="Buscar por princípio ativo…"
                       class="flex-1 min-w-[240px] px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm placeholder:text-slate-500" />
                <select id="sg-filter-status"
                        class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm">
                    <option value="">Todos os status</option>
                    <option value="pending">Pendente</option>
                    <option value="partial">Parcial</option>
                    <option value="complete">Completo</option>
                    <option value="needs_review">Revisar</option>
                </select>
                <button id="sg-btn-apply" class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm">
                    Aplicar
                </button>
            </div>

            <div class="bg-slate-800/40 border border-slate-700 rounded-lg overflow-hidden">
                <table class="w-full text-sm">
                    <thead class="bg-slate-800 border-b border-slate-700">
                        <tr class="text-left text-slate-300">
                            <th class="px-4 py-3 font-medium">Grupo</th>
                            <th class="px-4 py-3 font-medium">Concentração / Forma</th>
                            <th class="px-4 py-3 font-medium text-center">Membros</th>
                            <th class="px-4 py-3 font-medium">Status</th>
                            <th class="px-4 py-3 font-medium text-center">Pendentes IA</th>
                            <th class="px-4 py-3 font-medium text-right">Ações</th>
                        </tr>
                    </thead>
                    <tbody id="sg-tbody" class="divide-y divide-slate-700/60">
                        <tr><td colspan="6" class="px-4 py-12 text-center text-slate-500">Carregando…</td></tr>
                    </tbody>
                </table>
            </div>

            <div class="flex items-center justify-between mt-4 text-sm text-slate-400">
                <span id="sg-page-info"></span>
                <div class="flex gap-2">
                    <button id="sg-btn-prev" class="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700 disabled:opacity-50">
                        ← Anterior
                    </button>
                    <button id="sg-btn-next" class="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700 disabled:opacity-50">
                        Próxima →
                    </button>
                </div>
            </div>
        `;

        this._bindEvents();
        this._loadPage();
    }

    _bindEvents() {
        this.container.querySelector('#sg-btn-apply').addEventListener('click', () => {
            const substanceVal = this.container.querySelector('#sg-filter-substance').value.trim();
            this.filters.enrichmentStatus  = this.container.querySelector('#sg-filter-status').value || undefined;
            this.filters.substancePrefix   = substanceVal || undefined;
            this.cursors = [null];
            this.cursor  = null;
            this._loadPage();
        });
        this.container.querySelector('#sg-filter-substance').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') this.container.querySelector('#sg-btn-apply').click();
        });
        this.container.querySelector('#sg-btn-next').addEventListener('click', () => {
            if (!this.lastResult?.hasMore) return;
            this.cursors.push(this.lastResult.cursor);
            this.cursor = this.lastResult.cursor;
            this._loadPage();
        });
        this.container.querySelector('#sg-btn-prev').addEventListener('click', () => {
            if (this.cursors.length <= 1) return;
            this.cursors.pop();
            this.cursor = this.cursors[this.cursors.length - 1];
            this._loadPage();
        });
    }

    async _loadPage() {
        if (this.loading) return;
        this.loading = true;
        const tbody = this.container.querySelector('#sg-tbody');
        tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-12 text-center text-slate-500">Carregando…</td></tr>`;
        try {
            const result = await listSubstanceGroups({ filters: this.filters, cursor: this.cursor });
            this.lastResult = result;
            this._renderRows(result.items);
            const pageInfo = this.container.querySelector('#sg-page-info');
            if (pageInfo) pageInfo.textContent = `Página ${this.cursors.length} — ${result.items.length} grupos nesta página`;
            this.container.querySelector('#sg-btn-prev').disabled = this.cursors.length <= 1;
            this.container.querySelector('#sg-btn-next').disabled = !result.hasMore;
        } catch (err) {
            console.error('[SubstanceGroupsPage] erro:', err);
            tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-12 text-center text-rose-400">
                Erro: ${escape(err.message)}<br>
                <span class="text-xs text-slate-500">Verifique índices do Firestore ou rode sync.</span>
            </td></tr>`;
        } finally {
            this.loading = false;
        }
    }

    _renderRows(items) {
        const tbody = this.container.querySelector('#sg-tbody');
        if (!items.length) {
            tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-12 text-center text-slate-500">
                Nenhum grupo encontrado. Rode "Sincronizar" na aba Medicamentos para popular.
            </td></tr>`;
            return;
        }
        tbody.innerHTML = items.map(item => {
            const status = ENRICHMENT_LABELS[item.enrichment_status] || ENRICHMENT_LABELS.pending;
            const pending = item.pending_ai_review_count || 0;
            const pendingCls = pending > 0
                ? 'text-xs font-bold px-2 py-0.5 rounded-full bg-amber-700/40 text-amber-200'
                : 'text-xs text-slate-500';
            return `
                <tr class="hover:bg-slate-800/40 cursor-pointer sg-row" data-id="${escape(item.id)}">
                    <td class="px-4 py-3">
                        <div class="text-white font-medium">${escape(toPtBrDecimal(item.display_name) || item.id)}</div>
                        <div class="text-xs text-slate-500 mt-0.5">${escape(item.substance || '?')}</div>
                    </td>
                    <td class="px-4 py-3 text-slate-300 text-xs">
                        ${escape(toPtBrDecimal(item.concentration) || '?')} · ${escape(item.form || '?')}
                    </td>
                    <td class="px-4 py-3 text-center">
                        <span class="text-slate-300 font-mono text-sm">${fmtInt(item.member_count || 0)}</span>
                    </td>
                    <td class="px-4 py-3">
                        <span class="text-[10px] px-2 py-0.5 rounded-full font-medium ${status.cls}">${status.label}</span>
                    </td>
                    <td class="px-4 py-3 text-center">
                        <span class="${pendingCls}">${pending > 0 ? pending : '—'}</span>
                    </td>
                    <td class="px-4 py-3 text-right">
                        <button class="sg-btn-open text-emerald-400 hover:text-emerald-300 text-xs font-medium" data-id="${escape(item.id)}">
                            Editar →
                        </button>
                    </td>
                </tr>
            `;
        }).join('');

        tbody.querySelectorAll('.sg-btn-open').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                new SubstanceGroupModal(btn.dataset.id).open();
            });
        });
        tbody.querySelectorAll('.sg-row').forEach(row => {
            row.addEventListener('click', () => new SubstanceGroupModal(row.dataset.id).open());
        });
    }
}

function escape(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[m]);
}
