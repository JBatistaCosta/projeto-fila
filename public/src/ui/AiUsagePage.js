// src/ui/AiUsagePage.js
// Painel simples de uso/custos da IA (últimos N dias).

import { getAiUsageSummary } from '../services/medicationProfileService.js';

export class AiUsagePage {
    constructor(container) {
        this.container = container;
        this.days = 30;
    }

    async render() {
        this.container.innerHTML = `
            <div class="mb-6 flex items-end justify-between">
                <div>
                    <h2 class="text-2xl font-bold text-white">Uso & Custos da IA</h2>
                    <p class="text-sm text-slate-400 mt-1">Agregação de <code>ai_usage_logs</code> nos últimos N dias (limite 500 logs por amostra).</p>
                </div>
                <div class="flex items-center gap-2 text-xs">
                    <label class="text-slate-400">Período:</label>
                    <select id="aiu-period" class="px-2 py-1 rounded bg-slate-800 border border-slate-700 text-white">
                        <option value="1">1 dia</option>
                        <option value="7">7 dias</option>
                        <option value="30" selected>30 dias</option>
                        <option value="90">90 dias</option>
                    </select>
                    <button id="aiu-refresh" class="px-3 py-1 rounded bg-slate-700 hover:bg-slate-600 text-white">Atualizar</button>
                </div>
            </div>
            <div id="aiu-content" class="text-slate-500 py-12 text-center">Carregando…</div>
        `;
        this.container.querySelector('#aiu-period').addEventListener('change', (e) => {
            this.days = parseInt(e.target.value, 10);
            this._loadAndRender();
        });
        this.container.querySelector('#aiu-refresh').addEventListener('click', () => this._loadAndRender());
        await this._loadAndRender();
    }

    async _loadAndRender() {
        const content = this.container.querySelector('#aiu-content');
        content.innerHTML = '<div class="text-slate-500 py-12 text-center">Carregando…</div>';
        try {
            const summary = await getAiUsageSummary({ days: this.days });
            content.innerHTML = this._renderSummary(summary);
        } catch (err) {
            content.innerHTML = `<div class="text-rose-400 py-12 text-center">Erro: ${escape(err.message)}</div>`;
        }
    }

    _renderSummary(s) {
        const providers = Object.entries(s.byProvider || {});
        const since = new Date(s.sinceIso).toLocaleString('pt-BR');
        if (!providers.length) {
            return `<div class="bg-slate-800/40 border border-slate-700 rounded-lg p-6 text-center text-slate-400">
                Nenhuma chamada registrada desde ${escape(since)}.
            </div>`;
        }
        const rows = providers.map(([provider, m]) => `
            <tr class="border-t border-slate-700/60">
                <td class="px-4 py-3 text-white font-medium">${escape(provider)}</td>
                <td class="px-4 py-3 text-right text-slate-200">${m.calls}</td>
                <td class="px-4 py-3 text-right text-emerald-300 font-mono">R$ ${m.cost_brl.toFixed(4)}</td>
                <td class="px-4 py-3 text-right ${m.errors ? 'text-rose-300' : 'text-slate-500'}">${m.errors}</td>
            </tr>
        `).join('');
        return `
            <div class="grid grid-cols-3 gap-4 mb-4">
                <div class="bg-slate-800/40 border border-slate-700 rounded-lg p-4">
                    <div class="text-xs text-slate-400">Custo total no período</div>
                    <div class="text-2xl font-bold text-emerald-400 mt-1">R$ ${s.totalBrl.toFixed(4)}</div>
                </div>
                <div class="bg-slate-800/40 border border-slate-700 rounded-lg p-4">
                    <div class="text-xs text-slate-400">Chamadas amostradas</div>
                    <div class="text-2xl font-bold text-white mt-1">${s.sampleSize}</div>
                </div>
                <div class="bg-slate-800/40 border border-slate-700 rounded-lg p-4">
                    <div class="text-xs text-slate-400">Desde</div>
                    <div class="text-sm font-medium text-white mt-1">${escape(since)}</div>
                </div>
            </div>
            <div class="bg-slate-800/40 border border-slate-700 rounded-lg overflow-hidden">
                <table class="w-full text-sm">
                    <thead class="bg-slate-800">
                        <tr class="text-left text-slate-300">
                            <th class="px-4 py-3 font-medium">Provedor</th>
                            <th class="px-4 py-3 text-right font-medium">Chamadas</th>
                            <th class="px-4 py-3 text-right font-medium">Custo (BRL)</th>
                            <th class="px-4 py-3 text-right font-medium">Erros</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
            <p class="text-xs text-slate-500 mt-3">
                Limite atual: 500 logs amostrados (índice <code>at desc</code>). Para análise histórica completa, exportar via Console.
            </p>
        `;
    }
}

function escape(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[m]);
}
