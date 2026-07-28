// src/panel/layouts/layoutModel2.js
// Modelo 2 — visual idêntico à TV standalone original.
// Tema escuro, current-call gigante centralizado, 5 cards horizontais de histórico,
// ticker inferior animado.

import { buildCallDest } from '../roomResolver.js';

export const id = 'model2';
export const name = 'Modelo 2 — TV Standalone';

function _firstTwoNames(name) {
    return (name || '').trim().split(/\s+/).slice(0, 2).join(' ').toUpperCase();
}

/**
 * @param {{currentCall:object|null, history:Array, announcement:object|null, waitingCount:number, clock:string}} state
 * @param {{instName?:string, locationName?:string, showTicker?:boolean, showClock?:boolean, preview?:boolean}} opts
 */
export function render(state, opts = {}) {
    const instName = opts.instName || 'Clínica';
    const locName  = opts.locationName || '';
    const waiting  = state.waitingCount ?? '—';
    const clock    = state.clock || '00:00';
    const dateStr  = state.dateStr || '';
    const showTicker = opts.showTicker !== false;
    const showClock  = opts.showClock !== false;

    const c = state.currentCall;
    const ticket = c
        ? (c.queueTicket || c.ticket || (c.id || '').slice(-4).toUpperCase() || '—')
        : '—';
    const cName = c ? _firstTwoNames(c.name || '—') : 'Aguardando chamada…';
    const cRoom = c ? `→ ${buildCallDest(c)}` : '—';

    const histHtml = (state.history && state.history.length > 0)
        ? state.history.slice(0, 5).map((h, i) => `
            <div class="bg-slate-950/80 border-l-4 ${i === 0 ? 'border-indigo-500' : 'border-slate-700/50'} pl-3 pr-2 py-2 rounded-r-xl shadow-md min-w-0 overflow-hidden">
                <p class="text-xs font-mono font-black ${i === 0 ? 'text-indigo-400' : 'text-slate-500'} truncate leading-tight">${h.ticket || '—'}</p>
                <p class="text-sm font-bold text-white truncate leading-tight">${_firstTwoNames(h.name)}</p>
                <p class="text-[11px] ${i === 0 ? 'text-indigo-400' : 'text-slate-500'} font-semibold uppercase tracking-tight truncate">${h.destination || ''}</p>
                <p class="text-[10px] text-slate-600 mt-0.5">${h.time || ''}</p>
            </div>`).join('')
        : '<div class="col-span-5 text-center text-slate-700 text-xs py-1">Nenhuma chamada ainda.</div>';

    const tickerText = (state.announcement && state.announcement.text)
        ? state.announcement.text
        : 'Sistema RegexMed — Atendimento Humanizado · Bem-vindo · Aguarde ser chamado ·';

    return `
        <div class="${opts.preview ? '' : 'h-screen'} flex flex-col bg-slate-950 text-white" style="font-family:'Inter',sans-serif;">
            <header class="flex items-center justify-between px-8 py-4 bg-slate-900 border-b border-slate-800 flex-shrink-0">
                <div class="flex items-center gap-3">
                    <div class="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center shadow-md">
                        <svg class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M9 17.25v1.007a3 3 0 0 1-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0 1 15 18.257V17.25m6-12V15a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 15V5.25m18 0A2.25 2.25 0 0 0 18.75 3H5.25A2.25 2.25 0 0 0 3 5.25m18 0H3"/></svg>
                    </div>
                    <div>
                        <div class="text-sm font-black text-white">${instName}</div>
                        <div class="text-xs text-slate-500">${locName}</div>
                    </div>
                </div>
                <div class="flex items-center gap-6 text-right">
                    <div>
                        <div class="text-[10px] text-slate-500 uppercase tracking-wider">Em espera</div>
                        <div id="pv-waiting" class="text-2xl font-black text-white">${waiting}</div>
                    </div>
                    ${showClock ? `<div class="text-right">
                        <div class="text-[10px] text-slate-500 uppercase tracking-wider">Data / Hora</div>
                        <div id="pv-clock" class="text-xl font-black text-white font-mono">${clock}</div>
                        <div id="pv-datestr" class="text-[11px] text-slate-400 mt-0.5 font-medium">${dateStr}</div>
                    </div>` : ''}
                </div>
            </header>

            <div class="flex-1 flex flex-col items-center justify-center px-8 bg-slate-950">
                <div class="text-[10px] font-black uppercase tracking-[0.3em] text-slate-500 mb-4">Chamando Agora</div>
                <div id="pv-ticket" class="text-indigo-400 mb-2" style="font-size:clamp(4rem,10vw,9rem); font-weight:900; line-height:1;">${ticket}</div>
                <div id="pv-name" class="text-2xl font-bold text-white text-center max-w-lg mt-2 truncate">${cName}</div>
                <div id="pv-dest" class="text-base text-slate-500 mt-2 font-semibold">${cRoom}</div>
            </div>

            <div class="flex-shrink-0 px-6 py-3 border-t border-slate-800 bg-slate-900/50">
                <p class="text-[9px] font-black uppercase tracking-[0.3em] text-slate-600 mb-2">Últimas Chamadas</p>
                <div id="pv-history" class="grid grid-cols-5 gap-3">${histHtml}</div>
            </div>

            ${showTicker ? `<div class="bg-indigo-600/20 border-t border-indigo-600/30 overflow-hidden flex-shrink-0 h-9 flex items-center">
                <div id="pv-ticker" class="text-indigo-300 text-sm font-medium px-4" style="white-space:nowrap; animation:marquee 25s linear infinite;">${tickerText}</div>
            </div>` : ''}
        </div>`;
}

export function patch(host, state, opts) {
    if (!host) return;
    // Se a estrutura ainda não existe (primeiro render), faz render completo
    if (!host.querySelector('#pv-ticket')) {
        host.innerHTML = render(state, opts);
        return;
    }
    // Atualização cirúrgica.
    const $ = (id) => host.querySelector('#' + id);
    const set = (id, val) => { const el = $(id); if (el && el.textContent !== val) el.textContent = val; };

    // Ticker: antes nunca era atualizado após o primeiro render ("para não reiniciar
    // a animação"), então um aviso institucional enviado depois do boot da TV nunca
    // aparecia. `set()` só escreve quando o texto muda, então isso só reinicia a
    // animação CSS quando o conteúdo realmente muda — exatamente quando queremos
    // que o marquee reinicie do começo (novo aviso chegando ou aviso expirando).
    const tickerText = (state.announcement && state.announcement.text)
        ? state.announcement.text
        : 'Sistema RegexMed — Atendimento Humanizado · Bem-vindo · Aguarde ser chamado ·';
    set('pv-ticker', tickerText);

    const c = state.currentCall;
    const ticket = c ? (c.queueTicket || c.ticket || (c.id || '').slice(-4).toUpperCase() || '—') : '—';
    const cName  = c ? _firstTwoNames(c.name || '—') : 'Aguardando chamada…';
    const cRoom  = c ? `→ ${buildCallDest(c)}` : '—';
    const waiting = state.waitingCount ?? '—';
    const clock   = state.clock || '00:00';
    const dateStr = state.dateStr || '';

    set('pv-waiting', String(waiting));
    set('pv-clock',   clock);
    set('pv-datestr', dateStr);
    set('pv-ticket',  ticket);
    set('pv-name',    cName);
    set('pv-dest',    cRoom);

    // Histórico — atualiza só se o conteúdo mudou
    const histEl = $('pv-history');
    if (histEl) {
        const showTicker = opts.showTicker !== false;
        const histHtml = (state.history && state.history.length > 0)
            ? state.history.slice(0, 5).map((h, i) => `
                <div class="bg-slate-950/80 border-l-4 ${i === 0 ? 'border-indigo-500' : 'border-slate-700/50'} pl-3 pr-2 py-2 rounded-r-xl shadow-md min-w-0 overflow-hidden">
                    <p class="text-xs font-mono font-black ${i === 0 ? 'text-indigo-400' : 'text-slate-500'} truncate leading-tight">${h.ticket || '—'}</p>
                    <p class="text-sm font-bold text-white truncate leading-tight">${_firstTwoNames(h.name)}</p>
                    <p class="text-[11px] ${i === 0 ? 'text-indigo-400' : 'text-slate-500'} font-semibold uppercase tracking-tight truncate">${h.destination || ''}</p>
                    <p class="text-[10px] text-slate-600 mt-0.5">${h.time || ''}</p>
                </div>`).join('')
            : '<div class="col-span-5 text-center text-slate-700 text-xs py-1">Nenhuma chamada ainda.</div>';
        histEl.innerHTML = histHtml;
    }
}
