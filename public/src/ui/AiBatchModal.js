// src/ui/AiBatchModal.js
// Modal de configuração e acompanhamento de enriquecimento em lote escalonado.
// Substitui os prompt() no SubstanceGroupModal.

import { enrichBatchStart, watchBatchRun, cancelBatchRun } from '../services/medicationProfileService.js';

export class AiBatchModal {
    constructor({ targets, onComplete } = {}) {
        this.targets    = targets || [];
        this.onComplete = onComplete || null;
        this.element    = null;
        this._unsub     = null;
        this._runId     = null;
    }

    open() {
        this._render();
        document.body.appendChild(this.element);
        if (window.lucide) window.lucide.createIcons();
    }

    close() {
        if (this._unsub) {
            Promise.resolve(this._unsub).then(fn => { if (typeof fn === 'function') fn(); });
            this._unsub = null;
        }
        if (this.element) this.element.remove();
        this.element = null;
    }

    _render() {
        const totalTargets = this.targets.length;
        const totalFields  = this.targets.reduce((n, t) => n + (t.fields?.length || 0), 0);

        const overlay = document.createElement('div');
        overlay.className = 'fixed inset-0 bg-black/70 z-[60] flex items-center justify-center p-4';
        overlay.addEventListener('click', (e) => { if (e.target === overlay) this.close(); });

        const modal = document.createElement('div');
        modal.className = 'bg-slate-950 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden';
        overlay.appendChild(modal);

        modal.innerHTML = `
            <!-- ── Painel de configuração ── -->
            <div id="abm-config">
                <div class="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
                    <h2 class="text-lg font-bold text-white">Enriquecimento em lote</h2>
                    <button class="abm-close text-slate-500 hover:text-white text-2xl leading-none">×</button>
                </div>

                <div class="px-6 py-5 space-y-5">
                    <div class="bg-amber-900/20 border border-amber-700/40 rounded-lg p-3 text-sm text-amber-200">
                        <strong>${totalTargets}</strong> alvo${totalTargets === 1 ? '' : 's'} ·
                        <strong>${totalFields}</strong> campo${totalFields === 1 ? '' : 's'} selecionado${totalFields === 1 ? '' : 's'}
                    </div>

                    <div>
                        <label class="block text-xs font-medium text-slate-300 mb-1.5">Provedor de IA</label>
                        <select id="abm-provider" class="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500">
                            <option value="auto">Auto (roteamento por complexidade)</option>
                            <option value="gemini">Gemini Flash</option>
                            <option value="anthropic">Anthropic (Claude)</option>
                        </select>
                    </div>

                    <div>
                        <div class="flex items-center justify-between mb-1">
                            <label class="text-xs font-medium text-slate-300">Tamanho da etapa (itens)</label>
                            <span id="abm-batchsize-val" class="text-xs text-amber-400 font-mono w-8 text-right">5</span>
                        </div>
                        <input type="range" id="abm-batchsize" min="1" max="20" value="5" class="w-full accent-amber-500 h-1.5">
                        <p class="text-[10px] text-slate-500 mt-1">Quantos alvos processar por etapa antes da pausa.</p>
                    </div>

                    <div>
                        <div class="flex items-center justify-between mb-1">
                            <label class="text-xs font-medium text-slate-300">Delay entre etapas (s)</label>
                            <span id="abm-delay-val" class="text-xs text-amber-400 font-mono w-8 text-right">30</span>
                        </div>
                        <input type="range" id="abm-delay" min="0" max="120" value="30" class="w-full accent-amber-500 h-1.5">
                        <p class="text-[10px] text-slate-500 mt-1">Pausa entre etapas para não exceder rate limits.</p>
                    </div>

                    <div>
                        <div class="flex items-center justify-between mb-1">
                            <label class="text-xs font-medium text-slate-300">Paralelismo por etapa</label>
                            <span id="abm-parallel-val" class="text-xs text-amber-400 font-mono w-8 text-right">3</span>
                        </div>
                        <input type="range" id="abm-parallel" min="1" max="10" value="3" class="w-full accent-amber-500 h-1.5">
                        <p class="text-[10px] text-slate-500 mt-1">Chamadas simultâneas dentro de cada etapa.</p>
                    </div>

                    <div id="abm-time-est" class="text-xs text-slate-500"></div>
                </div>

                <div class="px-6 py-4 border-t border-slate-800 flex justify-end gap-2">
                    <button class="abm-close px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm">Cancelar</button>
                    <button id="abm-start" class="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-sm font-medium">
                        Iniciar lote
                    </button>
                </div>
            </div>

            <!-- ── Painel de progresso ── -->
            <div id="abm-progress" class="hidden">
                <div class="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
                    <h2 class="text-lg font-bold text-white">Progresso do lote</h2>
                </div>
                <div class="px-6 py-6 space-y-4">
                    <div id="abm-prog-status" class="text-sm text-slate-300">Iniciando…</div>
                    <div class="bg-slate-800 rounded-full h-2 overflow-hidden">
                        <div id="abm-prog-bar" class="h-full bg-amber-500 transition-all duration-500" style="width:0%"></div>
                    </div>
                    <div class="flex justify-between text-xs text-slate-400">
                        <span id="abm-prog-count">0 / ?</span>
                        <span id="abm-prog-cost">R$ 0.0000</span>
                    </div>
                    <div id="abm-prog-errors" class="hidden text-xs text-rose-400 bg-rose-900/20 px-2 py-1 rounded"></div>
                    <p class="text-[10px] text-slate-500">
                        Sugestões ficarão em fila de revisão — nenhum campo é alterado automaticamente.
                    </p>
                </div>
                <div class="px-6 py-4 border-t border-slate-800 flex justify-end gap-2">
                    <button id="abm-cancel" class="px-4 py-2 rounded-lg bg-rose-800 hover:bg-rose-700 text-white text-sm">
                        Cancelar job
                    </button>
                    <button id="abm-done" class="hidden px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium">
                        Fechar
                    </button>
                </div>
            </div>
        `;

        this.element = overlay;

        // Fechar
        modal.querySelectorAll('.abm-close').forEach(btn => btn.addEventListener('click', () => this.close()));

        // Sliders — atualização ao vivo do display + estimativa
        const batchEl    = modal.querySelector('#abm-batchsize');
        const delayEl    = modal.querySelector('#abm-delay');
        const parallelEl = modal.querySelector('#abm-parallel');
        const batchVal   = modal.querySelector('#abm-batchsize-val');
        const delayVal   = modal.querySelector('#abm-delay-val');
        const parallelVal = modal.querySelector('#abm-parallel-val');
        const timeEst    = modal.querySelector('#abm-time-est');

        const updateEst = () => {
            const bs = parseInt(batchEl.value, 10);
            const dl = parseInt(delayEl.value, 10);
            const stages = Math.ceil(totalTargets / bs);
            const totalSec = (stages - 1) * dl;
            const mins = Math.floor(totalSec / 60);
            const secs = totalSec % 60;
            const timeStr = mins > 0 ? `${mins}min ${secs}s` : `${secs}s`;
            timeEst.textContent = `Estimativa: ${stages} etapa${stages === 1 ? '' : 's'} · pausa total ≈ ${timeStr}`;
        };
        batchEl.addEventListener('input',    () => { batchVal.textContent = batchEl.value;       updateEst(); });
        delayEl.addEventListener('input',    () => { delayVal.textContent = delayEl.value;       updateEst(); });
        parallelEl.addEventListener('input', () => { parallelVal.textContent = parallelEl.value; });
        updateEst();

        // Iniciar
        modal.querySelector('#abm-start').addEventListener('click', () => this._handleStart(modal));
    }

    async _handleStart(modal) {
        const provider = modal.querySelector('#abm-provider').value;
        const stages = {
            batch_size:    parseInt(modal.querySelector('#abm-batchsize').value, 10),
            delay_seconds: parseInt(modal.querySelector('#abm-delay').value, 10),
            max_parallel:  parseInt(modal.querySelector('#abm-parallel').value, 10),
        };

        modal.querySelector('#abm-config').classList.add('hidden');
        modal.querySelector('#abm-progress').classList.remove('hidden');

        const statusEl  = modal.querySelector('#abm-prog-status');
        const barEl     = modal.querySelector('#abm-prog-bar');
        const countEl   = modal.querySelector('#abm-prog-count');
        const costEl    = modal.querySelector('#abm-prog-cost');
        const errorsEl  = modal.querySelector('#abm-prog-errors');
        const cancelBtn = modal.querySelector('#abm-cancel');
        const doneBtn   = modal.querySelector('#abm-done');

        const finish = (message) => {
            statusEl.textContent = message;
            cancelBtn.classList.add('hidden');
            doneBtn.classList.remove('hidden');
        };

        try {
            const { runId } = await enrichBatchStart(this.targets, stages, { provider });
            this._runId = runId;
            statusEl.textContent = `Job ${runId} — aguardando…`;

            this._unsub = watchBatchRun(runId, (run) => {
                if (!run) return;
                const pct = run.total ? Math.round((run.processed / run.total) * 100) : 0;
                barEl.style.width = `${pct}%`;
                countEl.textContent = `${run.processed || 0} / ${run.total || '?'}`;
                costEl.textContent   = `R$ ${(run.total_cost_brl || 0).toFixed(4)}`;
                statusEl.textContent = `[${run.status}] ${run.processed || 0}/${run.total || '?'}`;
                if ((run.errors || 0) > 0) {
                    errorsEl.textContent = `${run.errors} erro(s) durante o processamento`;
                    errorsEl.classList.remove('hidden');
                }
                if (run.status === 'completed') {
                    barEl.style.width = '100%';
                    finish('✓ Lote concluído — revise as sugestões na fila de revisão.');
                    if (this.onComplete) this.onComplete({ runId, status: 'completed' });
                } else if (run.status === 'cancelled') {
                    finish('✗ Job cancelado.');
                    if (this.onComplete) this.onComplete({ runId, status: 'cancelled' });
                }
            });

            cancelBtn.addEventListener('click', async () => {
                cancelBtn.disabled = true;
                statusEl.textContent = 'Cancelando…';
                try {
                    await cancelBatchRun(this._runId);
                } catch (e) {
                    statusEl.textContent = `Erro ao cancelar: ${e.message}`;
                    cancelBtn.disabled = false;
                }
            });

        } catch (err) {
            finish(`✗ ${err.message}`);
        }

        doneBtn.addEventListener('click', () => this.close());
    }
}
