// src/ui/BulaLinksPage.js
// Super Admin > Catálogo > Bulas em lote.
// Lote devagar do BulasMed: para cada princípio ativo ainda sem extração, lê UMA bula, a IA extrai
// os campos clínicos e o resultado vai para revisão humana. Roda enquanto esta aba estiver aberta.

import { listProfiles, extractBulaFromBulasMed } from '../services/medicationProfileService.js';
import { pickCandidates, runBatch } from '../utils/bulasmedBatch.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const MAX_VARRIDOS = 1500;   // perfis lidos do Firestore para montar a fila

export class BulaLinksPage {
    constructor(container) {
        this.el = container;
        this.stop = false;
    }

    render() {
        this.el.innerHTML = `
            <div class="p-6 max-w-3xl space-y-4">
                <h1 class="text-xl font-bold text-white">Bulas em lote (BulasMed)</h1>
                <p class="text-sm text-slate-400">
                    Lê as bulas uma a uma (pausa de 5 segundos entre elas), a IA extrai os campos clínicos e
                    <strong>tudo vai para revisão</strong>; nada é publicado sozinho. Uma bula por princípio ativo.
                    Deixe esta aba aberta enquanto roda. Custo médio de R$ 0,01 por bula.
                </p>
                <div class="flex flex-wrap items-end gap-3 text-sm text-slate-300">
                    <label>Quantas bulas
                        <input id="bl-limit" type="number" min="1" max="200" value="10"
                               class="block w-24 mt-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white"></label>
                    <label>Parar se passar de R$
                        <input id="bl-cap" type="number" min="0.1" step="0.1" value="1"
                               class="block w-24 mt-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white"></label>
                    <button id="bl-start" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white">Iniciar</button>
                    <button id="bl-stop" class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white" disabled>Parar</button>
                </div>
                <div id="bl-out" class="text-sm text-slate-200 space-y-1" aria-live="polite"></div>
            </div>`;
        this.el.querySelector('#bl-start').addEventListener('click', () => this._start());
        this.el.querySelector('#bl-stop').addEventListener('click', () => { this.stop = true; });
    }

    async _start() {
        const out = this.el.querySelector('#bl-out');
        const start = this.el.querySelector('#bl-start');
        const stopBtn = this.el.querySelector('#bl-stop');
        const limit = Math.max(1, Math.min(200, Number(this.el.querySelector('#bl-limit').value) || 10));
        const cap = Math.max(0.1, Number(this.el.querySelector('#bl-cap').value) || 1);
        this.stop = false;
        start.disabled = true; stopBtn.disabled = false;
        try {
            out.textContent = 'Montando a fila de medicamentos...';
            const [{ BULASMED_INDEX, BULASMED_PREFIXO }, { BULASMED_VARIANTES }] = await Promise.all([import('../data/bulasmedIndex.js'), import('../data/bulasmedVariantes.js')]);
            const perfis = [];
            let cursor = null;
            while (perfis.length < MAX_VARRIDOS) {
                const page = await listProfiles({ cursor, pageSize: 300 });
                perfis.push(...page.items);
                cursor = page.cursor;
                if (!page.hasMore || !cursor) break;
            }
            const fila = pickCandidates(perfis, BULASMED_INDEX, BULASMED_PREFIXO, BULASMED_VARIANTES);
            if (!fila.length) { out.textContent = 'Nada a fazer: nenhum medicamento sem extração com bula no BulasMed.'; return; }
            const sum = await runBatch({
                candidates: fila, limit, maxCostBrl: cap,
                extract: extractBulaFromBulasMed,
                shouldStop: () => this.stop,
                onProgress: (s, c) => {
                    out.innerHTML = `<p>Processadas: ${s.done} · Erros: ${s.errors} · Custo: R$ ${s.costBrl.toFixed(4)}</p>
                        <p class="text-slate-400">Último: ${esc(c.nome)}</p>`;
                },
            });
            out.innerHTML = `<p><strong>Terminou (${esc(sum.stoppedBecause)}).</strong>
                ${sum.done} extraídas, ${sum.errors} com erro, R$ ${sum.costBrl.toFixed(4)}. Fila total: ${fila.length}.</p>
                <p class="text-slate-400">Revise na ficha de cada medicamento (banner "Sugestões da bula").</p>
                ${sum.items.filter((i) => !i.ok).map((i) => `<p class="text-red-400">✗ ${esc(i.nome)}: ${esc(i.error)}</p>`).join('')}`;
        } catch (err) {
            out.innerHTML = `<p class="text-red-400">Não funcionou: ${esc(err?.message || err)}</p>`;
        } finally {
            start.disabled = false; stopBtn.disabled = true;
        }
    }
}
