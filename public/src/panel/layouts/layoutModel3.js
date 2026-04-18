// src/panel/layouts/layoutModel3.js
// Modelo 3 — três áreas:
//   • Topo: anúncios institucionais (espaço grande)
//   • Lateral direita: histórico (2 primeiros nomes + sala destino)
//   • Faixa inferior: chamada atual ativa em destaque

import { buildCallDest } from '../roomResolver.js';

export const id = 'model3';
export const name = 'Modelo 3 — Anúncios + Histórico + Faixa';

function _firstTwoNames(name) {
    return (name || '').trim().split(/\s+/).slice(0, 2).join(' ');
}

/**
 * @param {{currentCall:object|null, history:Array, announcement:object|null, waitingCount:number, clock:string}} state
 * @param {{instName?:string, locationName?:string, logo1?:string, preview?:boolean, historyLimit?:number}} opts
 */
export function render(state, opts = {}) {
    const instName = opts.instName || 'Instituição';
    const locName  = opts.locationName || '';
    const limit    = opts.historyLimit || 8;
    const announcement = state.announcement?.text || '';

    const c = state.currentCall;
    const ticket = c
        ? (c.queueTicket || c.ticket || (c.id || '').slice(-4).toUpperCase() || '—')
        : '—';
    const cName = c ? _firstTwoNames(c.name).toUpperCase() : '—';
    const cDest = c ? buildCallDest(c) : '—';

    const histItems = (state.history || []).slice(0, limit).map((h, i) => `
        <li class="px-4 py-3 border-b border-slate-700/40 ${i === 0 ? 'bg-indigo-600/20' : ''}">
            <p class="text-base font-bold text-white truncate leading-tight">${_firstTwoNames(h.name).toUpperCase() || '—'}</p>
            <p class="text-xs text-indigo-300 font-semibold uppercase truncate">${h.destination || ''}</p>
            <p class="text-[10px] text-slate-500 mt-0.5">${h.time || ''}</p>
        </li>`).join('');

    return `
        <div class="${opts.preview ? 'h-full' : 'h-screen'} grid bg-slate-950 text-white"
             style="grid-template-columns: 1fr 320px; grid-template-rows: 1fr auto; font-family:'Inter',sans-serif;">

            <!-- TOPO ESQUERDO: anúncios institucionais -->
            <section class="row-start-1 col-start-1 flex flex-col items-center justify-center p-10 bg-gradient-to-br from-slate-900 to-slate-950 border-r border-slate-800">
                <div class="text-[10px] font-black uppercase tracking-[0.3em] text-slate-500 mb-4">${instName}${locName ? ' · ' + locName : ''}</div>
                ${announcement
                    ? `<div class="text-center max-w-4xl">
                            <div class="text-amber-400 text-2xl font-black uppercase tracking-widest mb-6">⚠ Aviso</div>
                            <p class="text-3xl md:text-5xl font-extrabold leading-tight text-white break-words">${announcement}</p>
                        </div>`
                    : `<div class="text-center max-w-4xl">
                            <p class="text-2xl md:text-4xl font-bold text-slate-400 leading-snug">Bem-vindo(a) ao nosso atendimento</p>
                            <p class="text-base text-slate-600 mt-4">Aguarde ser chamado(a) — sua senha aparecerá na faixa inferior.</p>
                        </div>`}
            </section>

            <!-- LATERAL DIREITA: histórico -->
            <aside class="row-start-1 col-start-2 row-span-2 bg-slate-900 border-l border-slate-800 flex flex-col">
                <div class="px-4 py-3 border-b border-slate-800 bg-slate-950 flex items-center justify-between gap-2">
                    <p class="text-[10px] font-black uppercase tracking-[0.3em] text-indigo-400">Histórico</p>
                    ${state.clock ? `<div class="text-right shrink-0">
                        <p class="text-sm font-mono font-black text-white leading-none">${state.clock}</p>
                        ${state.dateStr ? `<p class="text-[10px] text-slate-500 mt-0.5">${state.dateStr}</p>` : ''}
                    </div>` : ''}
                </div>
                <ul class="flex-1 overflow-hidden">
                    ${histItems || '<li class="px-4 py-6 text-center text-slate-600 text-xs">Nenhuma chamada ainda.</li>'}
                </ul>
            </aside>

            <!-- FAIXA INFERIOR: chamada atual -->
            <footer class="row-start-2 col-start-1 bg-indigo-700 text-white px-10 py-6 flex items-center gap-8 border-t-4 border-indigo-400 shadow-2xl">
                <div class="text-[10px] font-black uppercase tracking-[0.3em] text-indigo-200">Chamando agora</div>
                <div class="text-5xl md:text-7xl font-black text-white" style="line-height:1;">${ticket}</div>
                <div class="flex-1 min-w-0">
                    <p class="text-2xl md:text-4xl font-extrabold text-white truncate">${cName}</p>
                    <p class="text-base md:text-xl font-semibold text-indigo-200 truncate uppercase tracking-wider">→ ${cDest}</p>
                </div>
            </footer>
        </div>`;
}

export function patch(host, state, opts) {
    if (!host) return;
    host.innerHTML = render(state, opts);
}
