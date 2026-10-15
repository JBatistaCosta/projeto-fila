// src/ui/BulaLinksPage.js
// Super Admin > Catálogo > Links de bulas.
// Dispara a função runBulaBatchLinks (lote que guarda só o link da bula da Anvisa).

import { runBulaBatchLinks } from '../services/medicationProfileService.js';
import { describeBulaReport } from '../utils/bulaReport.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export class BulaLinksPage {
    constructor(container) {
        this.el = container;
    }

    render() {
        this.el.innerHTML = `
            <div class="p-6 max-w-3xl space-y-4">
                <h1 class="text-xl font-bold text-white">Links de bulas (Anvisa)</h1>
                <p class="text-sm text-slate-400">
                    Procura a bula profissional de cada medicamento com registro Anvisa e guarda só o link
                    (sem baixar PDF e sem IA). Todo dia às 03:00 o sistema faz isso sozinho com até 50 medicamentos.
                    Aqui você testa na hora.
                </p>
                <div class="flex flex-wrap gap-3">
                    <button id="bula-dry" class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm">
                        Simular (não grava nada)
                    </button>
                    <button id="bula-run" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm">
                        Buscar 10 de verdade
                    </button>
                </div>
                <div id="bula-out" class="text-sm text-slate-200 space-y-1" aria-live="polite"></div>
            </div>`;
        this.el.querySelector('#bula-dry').addEventListener('click', () => this._run(true));
        this.el.querySelector('#bula-run').addEventListener('click', () => this._run(false));
    }

    async _run(dryRun) {
        const out = this.el.querySelector('#bula-out');
        const botoes = this.el.querySelectorAll('button');
        botoes.forEach((b) => { b.disabled = true; });
        out.textContent = dryRun ? 'Simulando...' : 'Consultando a Anvisa (pode levar cerca de 1 minuto)...';
        try {
            const report = await runBulaBatchLinks({ dryRun, limit: 10 });
            out.innerHTML = describeBulaReport(report).map((l) => `<p>${esc(l)}</p>`).join('');
        } catch (err) {
            out.innerHTML = `<p class="text-red-400">Não funcionou: ${esc(err?.message || err)}</p>`;
        } finally {
            botoes.forEach((b) => { b.disabled = false; });
        }
    }
}
