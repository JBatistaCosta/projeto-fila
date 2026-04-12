// src/panel/layouts/layoutModel1.js
// Modelo 1 — visual idêntico ao modal Panel SPA original.
// Cabeçalho colorido com logos, current call grande, histórico de até 8 cards.

import { buildCallDest } from '../roomResolver.js';

export const id = 'model1';
export const name = 'Modelo 1 — Modal SPA';

function _destColor(status) {
    if (!status) return 'text-gray-700';
    if (status.includes('triagem')) return 'text-orange-600';
    if (status.includes('medico') || status.includes('retorno')) return 'text-blue-600';
    if (status.includes('rx')) return 'text-purple-600';
    return 'text-gray-700';
}

/**
 * Renderiza HTML completo do layout.
 * @param {{currentCall:object|null, history:Array, announcement:object|null, waitingCount:number}} state
 * @param {{instName?:string, locationName?:string, logo1?:string, logo2?:string, preview?:boolean}} opts
 */
export function render(state, opts = {}) {
    const instName = opts.instName || 'Instituição';
    const logo1 = opts.logo1 || '';
    const logo2 = opts.logo2 || '';

    const headerHtml = `
        <div style="background-color: white; padding: 10px; border-radius: 8px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); display:flex; justify-content:space-between; align-items:center; margin-bottom:20px;">
            <div style="flex:1; text-align:left;">
                ${logo2
                    ? `<img src="${logo2}" alt="Logo 2" style="height:80px; width:auto; object-fit:contain;">`
                    : '<div style="height:80px; width:80px; background:#f0f0f0; display:flex; align-items:center; justify-content:center; color:#999; font-size:10px;">Sem Logo 2</div>'}
            </div>
            <div style="flex:2; text-align:center; padding:0 10px;">
                <h1 style="font-size:24px; font-weight:bold; color:#1f2937; line-height:1.2;">${instName}</h1>
            </div>
            <div style="flex:1; text-align:right;">
                ${logo1
                    ? `<img src="${logo1}" alt="Logo 1" style="height:80px; width:auto; object-fit:contain; margin-left:auto;">`
                    : '<div style="height:80px; width:80px; background:#f0f0f0; display:flex; align-items:center; justify-content:center; color:#999; font-size:10px; margin-left:auto;">Sem Logo 1</div>'}
            </div>
        </div>`;

    let mainContent;
    if (state.announcement && state.announcement.text) {
        mainContent = `
            <div class="text-center">
                <p class="text-3xl sm:text-4xl font-extrabold text-red-600 break-words mb-4">AVISO</p>
                <p class="text-2xl sm:text-3xl font-semibold">${state.announcement.text}</p>
            </div>`;
    } else if (state.currentCall) {
        const c = state.currentCall;
        const dest = buildCallDest(c);
        const color = _destColor(c.status);
        mainContent = `
            <div class="p-6 rounded-lg bg-blue-50 border border-blue-200 patient-called h-full flex flex-col justify-center">
                <p class="text-4xl sm:text-6xl font-extrabold text-blue-700 break-words mb-4">${c.name || '—'}</p>
                <p class="text-3xl sm:text-5xl font-bold ${color}">${dest}</p>
            </div>`;
    } else {
        mainContent = '<div class="flex flex-col items-center justify-center h-full"><p class="text-3xl text-gray-400 animate-pulse font-light">Aguardando chamada...</p></div>';
    }

    const historyHtml = (state.history && state.history.length > 0)
        ? state.history.map((h, i) => `
            <div class="flex items-center gap-3 px-3 py-2 rounded-lg ${i === 0 ? 'bg-blue-50 border border-blue-200' : 'bg-gray-50 border border-gray-100'}">
                <span class="text-xs text-gray-400 w-10 shrink-0">${h.time || ''}</span>
                <span class="font-semibold ${i === 0 ? 'text-blue-800' : 'text-gray-700'} flex-1 truncate">${h.name || '—'}</span>
                <span class="text-xs font-medium ${i === 0 ? 'text-blue-600' : 'text-gray-500'} shrink-0">→ ${h.destination || ''}</span>
            </div>`).join('')
        : '<p class="text-sm text-gray-400 text-center py-2">Nenhuma chamada registrada nesta sessão.</p>';

    return `
        <div class="anti-burn-in p-2 ${opts.preview ? '' : 'min-h-screen'} flex flex-col">
            ${headerHtml}
            <h2 class="text-2xl font-bold mt-4 mb-2 text-center text-gray-700">Painel de Chamados</h2>
            <div class="bg-white p-4 rounded-lg shadow-xl flex-grow flex flex-col">
                <div id="panel-current-call" class="text-center py-4 flex items-center justify-center" style="min-height:55%;">
                    ${mainContent}
                </div>
                <div class="border-t border-gray-100 pt-3 mt-2">
                    <p class="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-2 px-1">Últimos chamados</p>
                    <div class="space-y-1.5">${historyHtml}</div>
                </div>
            </div>
            <div class="fixed bottom-4 left-6 z-10 opacity-80 hover:opacity-100 transition-opacity">
                <div class="backdrop-blur-md bg-white/30 border border-white/40 shadow-lg rounded-lg px-3 py-1.5 flex items-center gap-2">
                    <div class="h-6 w-6 bg-gradient-to-tr from-blue-500 to-purple-600 rounded-md flex items-center justify-center text-white text-[10px] font-bold">
                        drJB
                    </div>
                    <div class="flex flex-col text-left">
                        <span class="text-[9px] text-gray-600 leading-none">Solução tecnológica</span>
                        <span class="text-[10px] font-bold text-gray-800 leading-none">João Batista Costa</span>
                    </div>
                </div>
            </div>
        </div>`;
}

/** Re-renderiza completo dentro do host (não há diff fino neste layout). */
export function patch(host, state, opts) {
    if (!host) return;
    host.innerHTML = render(state, opts);
}
