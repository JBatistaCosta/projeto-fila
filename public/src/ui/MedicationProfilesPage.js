// src/ui/MedicationProfilesPage.js
// Tabela paginada de medication_profiles + ações de sync e abertura de detalhes.
// Usado dentro de super_admin.html (aba "Medicamentos").

import { listProfiles, syncProfilesStart, reparseCmedStart, watchBatchRun, cancelBatchRun } from '../services/medicationProfileService.js';
import { HelpPanel } from './HelpPanel.js';

// ── Helper PT-BR ─────────────────────────────────────────────────────────────
/** Converte "0.5mg/mL" → "0,5mg/mL" (decimal anglo → PT-BR). */
function toPtBrDecimal(s) {
    if (s == null) return s;
    return String(s).replace(/(\d)\.(\d)/g, '$1,$2');
}

const ENRICHMENT_LABELS = {
    pending:        { label: 'Pendente',     cls: 'bg-slate-700 text-slate-300' },
    partial:        { label: 'Parcial',      cls: 'bg-amber-700 text-amber-100' },
    complete:       { label: 'Completo',     cls: 'bg-emerald-700 text-emerald-100' },
    needs_review:   { label: 'Revisar',      cls: 'bg-rose-700 text-rose-100' },
};

export class MedicationProfilesPage {
    constructor(container, opts = {}) {
        this.container = container;
        this.opts = opts;
        this.cursor = null;
        this.cursors = [null]; // pilha para "voltar"
        this.items = [];
        this.filters = {};
        this.loading = false;
        this.lastSyncResult = null;
    }

    render() {
        this.container.innerHTML = `
            <div class="flex items-center justify-between mb-6">
                <div>
                    <h2 class="text-2xl font-bold text-white">Catálogo Enriquecido</h2>
                    <p class="text-sm text-slate-400 mt-1">
                        Espelho do CMED com enriquecimento clínico. Edição apenas Super Admin.
                    </p>
                </div>
                <div class="flex gap-2 items-center">
                    <button id="mp-help-btn"
                            title="Ajuda sobre importação CMED"
                            class="w-9 h-9 flex items-center justify-center rounded-full border border-slate-600
                                   text-slate-400 hover:text-white hover:border-indigo-500 hover:bg-indigo-950
                                   transition-colors text-base font-bold shrink-0">?</button>
                    <button id="mp-btn-reparse"
                            title="Re-processa cmed.presentation em todos os profiles (popula cmed.parsed)"
                            class="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-2 transition-colors border border-slate-700">
                        <i data-lucide="zap" class="w-3.5 h-3.5"></i>
                        Reparse apresentações
                    </button>
                    <button id="mp-btn-sync"
                            class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium flex items-center gap-2 transition-colors">
                        <i data-lucide="refresh-cw" class="w-4 h-4"></i>
                        Sincronizar com versão ativa
                    </button>
                </div>
            </div>

            <div id="mp-sync-result" class="hidden mb-4 p-3 rounded-lg bg-slate-800 border border-slate-700 text-sm"></div>
            <div id="mp-reparse-result" class="hidden mb-4 p-3 rounded-lg bg-slate-800 border border-slate-700 text-sm"></div>

            <div class="flex flex-wrap gap-3 mb-4">
                <input id="mp-filter-substance" type="text" placeholder="Buscar por princípio ativo..."
                       class="flex-1 min-w-[240px] px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm placeholder:text-slate-500" />
                <select id="mp-filter-status"
                        class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm">
                    <option value="">Todos os status</option>
                    <option value="pending">Pendente</option>
                    <option value="partial">Parcial</option>
                    <option value="complete">Completo</option>
                    <option value="needs_review">Revisar</option>
                </select>
                <select id="mp-filter-control"
                        class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm">
                    <option value="">Todos os tipos</option>
                    <option value="A1">A1</option>
                    <option value="A2">A2</option>
                    <option value="A3">A3</option>
                    <option value="B1">B1</option>
                    <option value="B2">B2</option>
                    <option value="C1">C1</option>
                    <option value="C2">C2</option>
                    <option value="C5">C5</option>
                </select>
                <button id="mp-btn-apply" class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm">
                    Aplicar
                </button>
            </div>

            <div class="bg-slate-800/40 border border-slate-700 rounded-lg overflow-hidden">
                <table class="w-full text-sm">
                    <thead class="bg-slate-800 border-b border-slate-700">
                        <tr class="text-left text-slate-300">
                            <th class="px-4 py-3 font-medium">Code</th>
                            <th class="px-4 py-3 font-medium">Nome</th>
                            <th class="px-4 py-3 font-medium">Apresentação</th>
                            <th class="px-4 py-3 font-medium">Tarja</th>
                            <th class="px-4 py-3 font-medium">Status</th>
                            <th class="px-4 py-3 font-medium text-right">Ações</th>
                        </tr>
                    </thead>
                    <tbody id="mp-tbody" class="divide-y divide-slate-700/60">
                        <tr><td colspan="6" class="px-4 py-12 text-center text-slate-500">Carregando…</td></tr>
                    </tbody>
                </table>
            </div>

            <div class="flex items-center justify-between mt-4 text-sm text-slate-400">
                <span id="mp-page-info"></span>
                <div class="flex gap-2">
                    <button id="mp-btn-prev" class="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700 disabled:opacity-50">
                        ← Anterior
                    </button>
                    <button id="mp-btn-next" class="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700 disabled:opacity-50">
                        Próxima →
                    </button>
                </div>
            </div>
        `;

        this._bindEvents();
        this._loadPage();
        if (window.lucide) window.lucide.createIcons();
    }

    _bindEvents() {
        this.container.querySelector('#mp-help-btn')?.addEventListener('click', () => HelpPanel.open('cmed_import'));
        this.container.querySelector('#mp-btn-sync').addEventListener('click', () => this._handleSync());
        this.container.querySelector('#mp-btn-reparse').addEventListener('click', () => this._handleReparse());

        // Listener global — modal de medicamento dispara para filtrar a tabela
        // pela classe terapêutica clicada
        if (!this._classListener) {
            this._classListener = (ev) => {
                const tc = ev.detail;
                if (!tc) return;
                const input = this.container.querySelector('#mp-filter-substance');
                if (input) input.value = '';
                this.filters.therapeuticClass = tc;
                this.cursors = [null];
                this.cursor = null;
                this._loadPage();
                this._showFilterBanner(`Filtrando por classe: ${tc}`);
            };
            window.addEventListener('sa:filter-class', this._classListener);
        }

        this.container.querySelector('#mp-btn-apply').addEventListener('click', () => {
            const substanceVal = this.container.querySelector('#mp-filter-substance').value.trim();
            this.filters.substancePrefix  = substanceVal || undefined;
            this.filters.enrichmentStatus = this.container.querySelector('#mp-filter-status').value || undefined;
            this.filters.controlType      = this.container.querySelector('#mp-filter-control').value || undefined;
            this.cursors = [null];
            this.cursor = null;
            this._loadPage();
        });
        // Enter no campo de busca dispara o Apply
        this.container.querySelector('#mp-filter-substance').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') this.container.querySelector('#mp-btn-apply').click();
        });
        this.container.querySelector('#mp-btn-next').addEventListener('click', () => {
            if (!this.lastResult?.hasMore) return;
            this.cursors.push(this.lastResult.cursor);
            this.cursor = this.lastResult.cursor;
            this._loadPage();
        });
        this.container.querySelector('#mp-btn-prev').addEventListener('click', () => {
            if (this.cursors.length <= 1) return;
            this.cursors.pop();
            this.cursor = this.cursors[this.cursors.length - 1];
            this._loadPage();
        });
    }

    async _loadPage() {
        if (this.loading) return;
        this.loading = true;
        const tbody = this.container.querySelector('#mp-tbody');
        tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-12 text-center text-slate-500">Carregando…</td></tr>`;
        try {
            const result = await listProfiles({ filters: this.filters, cursor: this.cursor });
            this.lastResult = result;
            this._renderRows(result.items);
            const pageInfo = this.container.querySelector('#mp-page-info');
            if (pageInfo) pageInfo.textContent = `Página ${this.cursors.length} — ${result.items.length} itens nesta página`;
            this.container.querySelector('#mp-btn-prev').disabled = this.cursors.length <= 1;
            this.container.querySelector('#mp-btn-next').disabled = !result.hasMore;
        } catch (err) {
            console.error('[MedProfilesPage] erro ao listar:', err);
            tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-12 text-center text-rose-400">
                Erro: ${err.message}. Verifique se já houve sync inicial.
            </td></tr>`;
        } finally {
            this.loading = false;
        }
    }

    _renderRows(items) {
        const tbody = this.container.querySelector('#mp-tbody');
        if (!items.length) {
            tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-12 text-center text-slate-500">
                Nenhum medicamento encontrado. Rode "Sincronizar com versão ativa" para popular.
            </td></tr>`;
            return;
        }
        tbody.innerHTML = items.map(item => {
            const status = ENRICHMENT_LABELS[item.enrichment_status] || ENRICHMENT_LABELS.pending;
            const cmed = item.cmed || {};
            const tarja = cmed.control_type || '—';
            const tarjaCls = cmed.control_type ? 'bg-rose-800/40 text-rose-200' : 'bg-slate-700 text-slate-400';
            const name = cmed.trade_name || cmed.name || item.med_id;
            const presentation = toPtBrDecimal(
                [cmed.concentration, cmed.form, cmed.presentation].filter(Boolean).join(' · ')
            );
            return `
                <tr class="hover:bg-slate-800/40">
                    <td class="px-4 py-3 text-slate-400 font-mono text-xs">${item.short_code || item.id.slice(0, 8)}</td>
                    <td class="px-4 py-3 text-white font-medium">${escape(name)}</td>
                    <td class="px-4 py-3 text-slate-300 text-xs">${escape(presentation)}</td>
                    <td class="px-4 py-3"><span class="text-[10px] px-2 py-0.5 rounded-full font-bold ${tarjaCls}">${escape(tarja)}</span></td>
                    <td class="px-4 py-3"><span class="text-[10px] px-2 py-0.5 rounded-full font-medium ${status.cls}">${status.label}</span></td>
                    <td class="px-4 py-3 text-right">
                        <button class="mp-btn-open text-emerald-400 hover:text-emerald-300 text-xs font-medium" data-id="${item.id}">
                            Abrir →
                        </button>
                    </td>
                </tr>
            `;
        }).join('');

        tbody.querySelectorAll('.mp-btn-open').forEach(btn => {
            btn.addEventListener('click', () => {
                const medId = btn.dataset.id;
                if (this.opts.onOpenMedication) this.opts.onOpenMedication(medId);
            });
        });
    }

    async _handleSync() {
        const btn    = this.container.querySelector('#mp-btn-sync');
        const result = this.container.querySelector('#mp-sync-result');

        btn.disabled = true;
        btn.innerHTML = '<i data-lucide="loader" class="w-4 h-4 animate-spin"></i> Iniciando…';
        if (window.lucide) window.lucide.createIcons();

        result.classList.remove('hidden', 'border-rose-700', 'border-emerald-700');
        result.classList.add('border-slate-700');
        result.innerHTML = '<span class="text-slate-300">⏳ Iniciando sincronização…</span>';

        try {
            const { runId } = await syncProfilesStart();
            result.innerHTML = `<span class="text-slate-300">⏳ Sync em andamento… <code class="text-xs opacity-60">${runId}</code></span>`;

            // Monitoramento real-time via etl_runs (mesmo padrão do _handleReparse)
            const unsub = await watchBatchRun(runId, (run) => {
                if (!run) return;
                const status    = run.status || 'running';
                const processed = run.processed || 0;
                const errors    = run.errors    || 0;
                const groups    = run.groups_seen ?? run.groups ?? 0;

                if (status === 'running') {
                    result.innerHTML = `
                        <div class="flex items-center justify-between">
                            <span class="text-slate-300">
                                ⏳ <strong>${processed.toLocaleString('pt-BR')}</strong> profiles sincronizados…
                            </span>
                            <button id="mp-sync-cancel"
                                    class="text-xs px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white">
                                Cancelar
                            </button>
                        </div>`;
                    result.querySelector('#mp-sync-cancel')?.addEventListener('click', () => cancelBatchRun(runId));

                } else if (status === 'completed' || status === 'cancelled') {
                    result.classList.remove('border-slate-700');
                    result.classList.add(status === 'completed' ? 'border-emerald-700' : 'border-rose-700');
                    result.innerHTML = `
                        <span class="${status === 'completed' ? 'text-emerald-300' : 'text-rose-300'} font-medium">
                            ${status === 'completed' ? '✓ Sync concluído.' : '⛔ Sync cancelado.'}
                        </span>
                        Processados: <strong>${processed.toLocaleString('pt-BR')}</strong> ·
                        Grupos: <strong>${groups.toLocaleString('pt-BR')}</strong> ·
                        Erros: <strong>${errors}</strong>`;
                    btn.disabled = false;
                    btn.innerHTML = '<i data-lucide="refresh-cw" class="w-4 h-4"></i> Sincronizar com versão ativa';
                    if (window.lucide) window.lucide.createIcons();
                    if (typeof unsub === 'function') unsub();
                    if (status === 'completed') this._loadPage();
                }
            });

        } catch (err) {
            result.classList.remove('border-slate-700');
            result.classList.add('border-rose-700');
            result.innerHTML = `<span class="text-rose-300">✗ Erro:</span> ${escape(err.message)}`;
            btn.disabled = false;
            btn.innerHTML = '<i data-lucide="refresh-cw" class="w-4 h-4"></i> Sincronizar com versão ativa';
            if (window.lucide) window.lucide.createIcons();
        }
    }

    async _handleReparse() {
        const filter = window.confirm(
            'Re-processar Apresentação CMED em medication_profiles?\n\n' +
            'OK: só profiles sem cmed.parsed (mais rápido)\n' +
            'Cancelar: cancela operação'
        );
        if (!filter) return;

        const btn = this.container.querySelector('#mp-btn-reparse');
        const result = this.container.querySelector('#mp-reparse-result');
        btn.disabled = true;
        btn.innerHTML = '<i data-lucide="loader" class="w-3.5 h-3.5 animate-spin"></i> Iniciando…';
        if (window.lucide) window.lucide.createIcons();

        result.classList.remove('hidden');
        result.classList.remove('border-rose-700', 'border-emerald-700');
        result.classList.add('border-slate-700');
        result.innerHTML = '<span class="text-slate-300">⏳ Iniciando reparse…</span>';

        try {
            const { runId } = await reparseCmedStart({ filter: 'missing' });
            result.innerHTML = `<span class="text-slate-300">⏳ Reparse em andamento (run: <code class="text-xs">${runId}</code>)</span>`;

            // Watch progresso real-time
            const unsub = watchBatchRun(runId, (run) => {
                if (!run) return;
                const status = run.status || 'running';
                const processed = run.processed || 0;
                const updated = run.updated || 0;
                const lowConf = run.low_confidence || 0;
                const errors = run.errors || 0;

                if (status === 'running') {
                    result.innerHTML = `
                        <div class="flex items-center justify-between">
                            <span class="text-slate-300">⏳ <strong>${processed}</strong> processados · <strong>${updated}</strong> atualizados · ${lowConf} confidence baixa</span>
                            <button id="mp-reparse-cancel" class="text-xs px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white">Cancelar</button>
                        </div>
                    `;
                    result.querySelector('#mp-reparse-cancel')?.addEventListener('click', () => {
                        cancelBatchRun(runId);
                    });
                } else if (status === 'success' || status === 'cancelled') {
                    result.classList.remove('border-slate-700');
                    result.classList.add(status === 'success' ? 'border-emerald-700' : 'border-rose-700');
                    result.innerHTML = `
                        <span class="${status === 'success' ? 'text-emerald-300' : 'text-rose-300'} font-medium">
                            ${status === 'success' ? '✓' : '⛔'} Reparse ${status === 'success' ? 'concluído' : 'cancelado'}.
                        </span>
                        Processados: <strong>${processed}</strong> ·
                        Atualizados: <strong>${updated}</strong> ·
                        Confidence baixa: <strong>${lowConf}</strong> ·
                        Erros: <strong>${errors}</strong>
                    `;
                    btn.disabled = false;
                    btn.innerHTML = '<i data-lucide="zap" class="w-3.5 h-3.5"></i> Reparse apresentações';
                    if (window.lucide) window.lucide.createIcons();
                    if (typeof unsub === 'function') unsub();
                    // Recarrega a lista para mostrar os novos dados
                    this._loadPage();
                }
            });
        } catch (err) {
            result.classList.remove('border-slate-700');
            result.classList.add('border-rose-700');
            result.innerHTML = `<span class="text-rose-300">✗ Erro:</span> ${escape(err.message)}`;
            btn.disabled = false;
            btn.innerHTML = '<i data-lucide="zap" class="w-3.5 h-3.5"></i> Reparse apresentações';
            if (window.lucide) window.lucide.createIcons();
        }
    }

    _showFilterBanner(msg) {
        const result = this.container.querySelector('#mp-sync-result');
        if (!result) return;
        result.classList.remove('hidden', 'border-rose-700', 'border-emerald-700');
        result.classList.add('border-sky-700');
        result.innerHTML = `<span class="text-sky-300">🔎 ${escape(msg)}</span>
            <button id="mp-clear-filter" class="ml-2 text-xs underline text-slate-400 hover:text-white">limpar</button>`;
        result.querySelector('#mp-clear-filter')?.addEventListener('click', () => {
            delete this.filters.therapeuticClass;
            this.cursors = [null];
            this.cursor = null;
            result.classList.add('hidden');
            this._loadPage();
        });
    }
}

function escape(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[m]);
}
