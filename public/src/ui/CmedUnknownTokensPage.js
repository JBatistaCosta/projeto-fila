// src/ui/CmedUnknownTokensPage.js
// Página SA da fila de tokens desconhecidos detectados pelo parser de
// `cmed.presentation`. Lista tokens não classificados pelo dicionário v1,
// ordenados por frequência. SA pode marcar como resolvido após adicionar
// ao dicionário (próxima versão do parser).

import { listUnknownTokens, markUnknownTokenResolved } from '../services/medicationProfileService.js';

export class CmedUnknownTokensPage {
    constructor(container) {
        this.container = container;
        this.showResolved = false;
    }

    async render() {
        this.container.innerHTML = `
            <div class="mb-6 flex items-center justify-between">
                <div>
                    <h2 class="text-2xl font-bold text-white">Tokens desconhecidos do parser</h2>
                    <p class="text-sm text-slate-400 mt-1">
                        Tokens que apareceram em <code class="text-amber-400">cmed.presentation</code> mas
                        não foram classificados pelo dicionário atual. Use para iterar
                        <code class="text-emerald-400">cmedDictionaries.js</code> e re-rodar o reparse.
                    </p>
                </div>
                <div class="flex gap-2 items-center">
                    <label class="text-xs text-slate-400 flex items-center gap-1">
                        <input id="cut-show-resolved" type="checkbox" class="form-checkbox bg-slate-800 border-slate-700">
                        Mostrar resolvidos
                    </label>
                    <button id="cut-refresh" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-sm">
                        Atualizar
                    </button>
                </div>
            </div>
            <div id="cut-content"><div class="text-slate-500 py-12 text-center">Carregando…</div></div>
        `;

        this.container.querySelector('#cut-refresh').addEventListener('click', () => this._load());
        this.container.querySelector('#cut-show-resolved').addEventListener('change', (e) => {
            this.showResolved = e.target.checked;
            this._load();
        });

        await this._load();
    }

    async _load() {
        const content = this.container.querySelector('#cut-content');
        content.innerHTML = '<div class="text-slate-500 py-12 text-center">Carregando…</div>';
        try {
            const items = await listUnknownTokens({ resolved: this.showResolved, pageSize: 100 });
            if (!items.length) {
                content.innerHTML = `
                    <div class="bg-slate-800/40 border border-slate-700 rounded-lg p-12 text-center">
                        <div class="text-emerald-400 text-3xl mb-2">✓</div>
                        <p class="text-slate-300">
                            ${this.showResolved
                                ? 'Nenhum token marcado como resolvido ainda.'
                                : 'Sem tokens desconhecidos pendentes — parser cobrindo tudo. 🎯'
                            }
                        </p>
                    </div>
                `;
                return;
            }

            const totalCount = items.reduce((acc, it) => acc + (it.count || 0), 0);
            content.innerHTML = `
                <div class="mb-3 text-xs text-slate-400">
                    <strong class="text-slate-200">${items.length}</strong> tokens
                    · ${totalCount.toLocaleString('pt-BR')} ocorrências totais
                </div>
                <div class="bg-slate-800/40 border border-slate-700 rounded-lg overflow-hidden">
                    <table class="w-full text-sm">
                        <thead class="bg-slate-800 border-b border-slate-700">
                            <tr class="text-left text-slate-300">
                                <th class="px-4 py-2 font-medium">Token</th>
                                <th class="px-4 py-2 font-medium text-right">Ocorrências</th>
                                <th class="px-4 py-2 font-medium">Exemplos</th>
                                <th class="px-4 py-2 font-medium">Ação</th>
                            </tr>
                        </thead>
                        <tbody id="cut-tbody" class="divide-y divide-slate-700/60"></tbody>
                    </table>
                </div>
            `;
            const tbody = content.querySelector('#cut-tbody');
            for (const it of items) {
                const samples = (it.samples || []).slice(0, 3);
                const samplesHtml = samples
                    .map(s => `<code class="text-[10px] text-slate-400 block truncate max-w-md">${esc(s)}</code>`)
                    .join('');
                const tr = document.createElement('tr');
                tr.className = 'hover:bg-slate-800/50';
                tr.innerHTML = `
                    <td class="px-4 py-2"><code class="text-amber-300 font-mono">${esc(it.id)}</code></td>
                    <td class="px-4 py-2 text-right text-slate-300">${(it.count || 0).toLocaleString('pt-BR')}</td>
                    <td class="px-4 py-2">${samplesHtml || '<em class="text-slate-500 text-xs">—</em>'}</td>
                    <td class="px-4 py-2">
                        ${it.resolved
                            ? `<button class="cut-unresolve text-xs px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-200" data-token="${esc(it.id)}">Desmarcar</button>`
                            : `<button class="cut-resolve text-xs px-2 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white" data-token="${esc(it.id)}">Marcar resolvido</button>`
                        }
                    </td>
                `;
                tbody.appendChild(tr);
            }

            tbody.querySelectorAll('.cut-resolve').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const note = window.prompt('Nota (opcional): explique como foi resolvido (ex.: "adicionado a FORM_MODIFIER em v2")');
                    btn.disabled = true;
                    btn.textContent = '…';
                    try {
                        await markUnknownTokenResolved(btn.dataset.token, { resolved: true, note });
                        await this._load();
                    } catch (err) {
                        alert(`Erro: ${err.message}`);
                        btn.disabled = false;
                        btn.textContent = 'Marcar resolvido';
                    }
                });
            });
            tbody.querySelectorAll('.cut-unresolve').forEach(btn => {
                btn.addEventListener('click', async () => {
                    btn.disabled = true;
                    btn.textContent = '…';
                    try {
                        await markUnknownTokenResolved(btn.dataset.token, { resolved: false, note: null });
                        await this._load();
                    } catch (err) {
                        alert(`Erro: ${err.message}`);
                        btn.disabled = false;
                        btn.textContent = 'Desmarcar';
                    }
                });
            });
        } catch (err) {
            console.error('[CmedUnknownTokens] erro:', err);
            content.innerHTML = `<div class="text-rose-400 py-12 text-center">
                Erro: ${esc(err.message)}.<br>
                <span class="text-xs text-slate-500">Pode ser regra de segurança ou índice ainda construindo.</span>
            </div>`;
        }
    }
}

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[m]);
}
