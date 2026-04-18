// src/panel/layouts/layoutModel1.js
// Modelo 1 — Painel claro, paleta SPA (branco / azul / slate).
// Cabeçalho branco com faixa azul, chamada atual em destaque, histórico de cards.

import { buildCallDest } from '../roomResolver.js';

export const id = 'model1';
export const name = 'Modelo 1 — Painel Claro (SPA)';

/** Retorna bg + cor do texto do destino conforme o tipo de chamado. */
function _destStyle(status) {
    if (!status) return { bg: '#eff6ff', text: '#1d4ed8' }; // azul (padrão)
    if (status.includes('triagem'))                          return { bg: '#fff7ed', text: '#c2410c' }; // laranja
    if (status.includes('medico') || status.includes('retorno')) return { bg: '#eff6ff', text: '#1d4ed8' }; // azul
    if (status.includes('rx'))                               return { bg: '#faf5ff', text: '#7c3aed' }; // roxo
    return { bg: '#f0fdf4', text: '#15803d' }; // verde (recepção / outros)
}

/**
 * Renderiza HTML completo do layout.
 * @param {{currentCall:object|null, history:Array, announcement:object|null, waitingCount:number, clock:string}} state
 * @param {{instName?:string, locationName?:string, logo1?:string, logo2?:string, preview?:boolean, showClock?:boolean}} opts
 */
export function render(state, opts = {}) {
    const instName    = opts.instName    || 'Instituição';
    const logo1       = opts.logo1       || '';
    const logo2       = opts.logo2       || '';
    const showClock   = opts.showClock   !== false;   // default ON

    /* ── Cabeçalho ───────────────────────────────────────────────────────────── */
    const headerHtml = `
        <div style="background:#fff; border-radius:12px; box-shadow:0 1px 6px rgba(30,58,138,.08); overflow:hidden; margin-bottom:14px;">
            <!-- Faixa de cor SPA -->
            <div style="height:5px; background:linear-gradient(90deg,#1d4ed8 0%,#3b82f6 60%,#818cf8 100%);"></div>
            <div style="display:flex; justify-content:space-between; align-items:center; padding:12px 20px; gap:12px;">
                <!-- Logo 1 -->
                <div style="flex:1; display:flex; align-items:center;">
                    ${logo1
                        ? `<img src="${logo1}" alt="Logo" style="height:70px; width:auto; object-fit:contain;">`
                        : `<div style="height:70px; width:70px; background:#eff6ff; border-radius:8px; display:flex; align-items:center; justify-content:center;">
                               <svg width="32" height="32" fill="none" viewBox="0 0 24 24" stroke="#3b82f6" stroke-width="1.5">
                                   <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3 21h18M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5"/>
                               </svg>
                           </div>`}
                </div>
                <!-- Nome da instituição + relógio -->
                <div style="flex:2; text-align:center; padding:0 12px;">
                    <h1 style="font-size:clamp(16px,2.2vw,26px); font-weight:800; color:#1e3a8a; line-height:1.2; margin:0;">${instName}</h1>
                    <p style="font-size:12px; color:#3b82f6; font-weight:600; margin:4px 0 0; letter-spacing:.06em; text-transform:uppercase;">Painel de Chamados</p>
                    ${showClock ? `
                    <p id="pv-clock" style="font-size:14px; color:#64748b; font-weight:600; margin:4px 0 0; font-variant-numeric:tabular-nums;">⏱ ${state.clock || ''}</p>
                    <p id="pv-datestr" style="font-size:11px; color:#94a3b8; font-weight:500; margin:2px 0 0; letter-spacing:.04em;">${state.dateStr || ''}</p>
                    ` : ''}
                </div>
                <!-- Logo 2 -->
                <div style="flex:1; display:flex; align-items:center; justify-content:flex-end;">
                    ${logo2
                        ? `<img src="${logo2}" alt="Logo 2" style="height:70px; width:auto; object-fit:contain;">`
                        : `<div style="height:70px; width:70px; background:#f5f3ff; border-radius:8px; display:flex; align-items:center; justify-content:center;">
                               <svg width="32" height="32" fill="none" viewBox="0 0 24 24" stroke="#818cf8" stroke-width="1.5">
                                   <path stroke-linecap="round" stroke-linejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z"/>
                               </svg>
                           </div>`}
                </div>
            </div>
        </div>`;

    /* ── Área de chamado atual ────────────────────────────────────────────────── */
    // Prioridade: chamado ativo > aviso > idle
    // O aviso só é exibido quando não há nenhum chamado em andamento.
    let mainContent;

    if (state.currentCall) {
        /* Chamado ativo */
        const c    = state.currentCall;
        const dest = buildCallDest(c);
        const ds   = _destStyle(c.status);
        mainContent = `
            <div style="width:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:18px; padding:16px 8px;">
                <!-- Pílula "Chamando" -->
                <div style="display:inline-flex; align-items:center; gap:8px; background:#eff6ff; border:1.5px solid #bfdbfe; border-radius:999px; padding:6px 20px;">
                    <span style="width:9px; height:9px; border-radius:50%; background:#2563eb; display:inline-block; flex-shrink:0;
                                 animation:pulse-dot 1.2s ease-in-out infinite;"></span>
                    <span style="font-size:13px; font-weight:700; color:#1d4ed8; letter-spacing:.08em; text-transform:uppercase;">Chamando</span>
                </div>
                <!-- Nome do paciente -->
                <p style="font-size:clamp(2rem,7vw,5.5rem); font-weight:900; color:#1e3a8a; line-height:1.05;
                           text-align:center; max-width:95%; word-break:break-word; letter-spacing:-.01em;">
                    ${c.name || '—'}
                </p>
                <!-- Destino colorido -->
                <div style="background:${ds.bg}; border-radius:12px; padding:12px 36px; max-width:90%; text-align:center;">
                    <p style="font-size:clamp(1.4rem,4vw,3rem); font-weight:800; color:${ds.text}; margin:0; line-height:1.2;">
                        ${dest}
                    </p>
                </div>
            </div>`;

    } else if (state.announcement && state.announcement.text) {
        /* Aviso geral — apenas quando não há chamado ativo */
        mainContent = `
            <div style="width:100%; text-align:center; padding:24px;">
                <div style="display:inline-flex; align-items:center; gap:8px; background:#fef2f2; border:1px solid #fca5a5; border-radius:999px; padding:6px 20px; margin-bottom:16px;">
                    <span style="font-size:16px;">⚠</span>
                    <span style="font-size:13px; font-weight:700; color:#dc2626; letter-spacing:.06em; text-transform:uppercase;">Aviso</span>
                </div>
                <p style="font-size:clamp(1.4rem,4vw,2.8rem); font-weight:700; color:#7f1d1d; line-height:1.3;">${state.announcement.text}</p>
            </div>`;

    } else {
        /* Idle — aguardando */
        mainContent = `
            <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; gap:14px; opacity:.45;">
                <svg width="64" height="64" fill="none" viewBox="0 0 24 24" stroke="#3b82f6" stroke-width="1.2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"/>
                </svg>
                <p style="font-size:clamp(1rem,2.5vw,1.75rem); font-weight:300; color:#3b82f6; letter-spacing:.03em;">
                    Aguardando chamada…
                </p>
            </div>`;
    }

    /* ── Histórico ───────────────────────────────────────────────────────────── */
    const historyRows = (state.history && state.history.length > 0)
        ? state.history.map((h, i) => `
            <div style="display:flex; align-items:center; gap:12px; padding:8px 12px; border-radius:8px;
                        background:${i === 0 ? '#eff6ff' : '#f8fafc'};
                        border:1px solid ${i === 0 ? '#bfdbfe' : '#e2e8f0'};">
                <span style="font-size:11px; color:#94a3b8; width:40px; flex-shrink:0; font-variant-numeric:tabular-nums;">${h.time || ''}</span>
                <span style="font-weight:${i === 0 ? 700 : 600}; color:${i === 0 ? '#1e40af' : '#475569'};
                             flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
                             font-size:clamp(12px,1.4vw,15px);">${h.name || '—'}</span>
                <span style="font-size:12px; color:${i === 0 ? '#2563eb' : '#94a3b8'}; flex-shrink:0;">→ ${h.destination || ''}</span>
            </div>`).join('')
        : `<p style="text-align:center; font-size:13px; color:#cbd5e1; padding:6px 0;">
               Nenhuma chamada registrada nesta sessão.
           </p>`;

    /* ── Wrapper principal ───────────────────────────────────────────────────── */
    return `
        <div class="anti-burn-in"
             style="min-height:${opts.preview ? 'auto' : '100vh'}; background:#f1f5f9;
                    padding:${opts.preview ? '12px' : '16px'}; display:flex; flex-direction:column;
                    font-family:'Inter',sans-serif; box-sizing:border-box; gap:14px;">

            ${headerHtml}

            <!-- Área de chamado -->
            <div style="background:#fff; border-radius:12px; box-shadow:0 1px 6px rgba(30,58,138,.08);
                        padding:24px; flex:1; display:flex; align-items:center; justify-content:center;
                        min-height:${opts.preview ? '200px' : '45vh'};">
                <div id="pv-main-content" style="width:100%;display:flex;align-items:center;justify-content:center;">${mainContent}</div>
            </div>

            <!-- Histórico -->
            <div style="background:#fff; border-radius:12px; box-shadow:0 1px 6px rgba(30,58,138,.08); padding:14px;">
                <p style="font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase;
                           letter-spacing:.1em; margin:0 0 10px 2px;">Últimos chamados</p>
                <div id="pv-history" style="display:flex; flex-direction:column; gap:6px;">${historyRows}</div>
            </div>

            <!-- Watermark discreto -->
            <div style="position:fixed; bottom:14px; left:20px; z-index:10; opacity:.75;"
                 onmouseenter="this.style.opacity='1'" onmouseleave="this.style.opacity='.75'">
                <div style="display:flex; align-items:center; gap:8px; padding:6px 12px;
                             background:rgba(255,255,255,.75); border:1px solid rgba(255,255,255,.6);
                             border-radius:10px; box-shadow:0 2px 10px rgba(30,58,138,.12);
                             backdrop-filter:blur(8px);">
                    <div style="width:22px; height:22px; border-radius:6px; flex-shrink:0;
                                 background:linear-gradient(135deg,#3b82f6,#7c3aed);
                                 display:flex; align-items:center; justify-content:center;
                                 font-size:9px; font-weight:800; color:#fff; letter-spacing:-.5px;">drJB</div>
                    <div style="display:flex; flex-direction:column; line-height:1.2;">
                        <span style="font-size:9px; color:#64748b;">Solução tecnológica</span>
                        <span style="font-size:10px; font-weight:700; color:#334155;">João Batista Costa</span>
                    </div>
                </div>
            </div>
        </div>`;
}

export function patch(host, state, opts) {
    if (!host) return;
    if (!host.querySelector('#pv-main-content')) {
        host.innerHTML = render(state, opts);
        return;
    }
    const $ = (id) => host.querySelector('#' + id);
    const set = (id, val) => { const el = $(id); if (el && el.textContent !== String(val)) el.textContent = String(val); };

    // Relógio
    const clockEl = $('pv-clock');
    if (clockEl) clockEl.textContent = `⏱ ${state.clock || ''}`;
    set('pv-datestr', state.dateStr || '');

    // Área principal — atualiza innerHTML pois o conteúdo muda de estrutura
    const mainEl = $('pv-main-content');
    if (mainEl) {
        // Gera apenas o bloco mainContent sem o wrapper externo
        let mainContent;
        if (state.currentCall) {
            const c = state.currentCall;
            const dest = buildCallDest(c);
            const ds = (function _destStyle(status) {
                if (!status) return { bg: '#eff6ff', text: '#1d4ed8' };
                if (status.includes('triagem')) return { bg: '#fff7ed', text: '#c2410c' };
                if (status.includes('medico') || status.includes('retorno')) return { bg: '#eff6ff', text: '#1d4ed8' };
                if (status.includes('rx')) return { bg: '#faf5ff', text: '#7c3aed' };
                return { bg: '#f0fdf4', text: '#15803d' };
            })(c.status);
            mainContent = `
                <div style="width:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:18px; padding:16px 8px;">
                    <div style="display:inline-flex; align-items:center; gap:8px; background:#eff6ff; border:1.5px solid #bfdbfe; border-radius:999px; padding:6px 20px;">
                        <span style="width:9px; height:9px; border-radius:50%; background:#2563eb; display:inline-block; flex-shrink:0; animation:pulse-dot 1.2s ease-in-out infinite;"></span>
                        <span style="font-size:13px; font-weight:700; color:#1d4ed8; letter-spacing:.08em; text-transform:uppercase;">Chamando</span>
                    </div>
                    <p style="font-size:clamp(2rem,7vw,5.5rem); font-weight:900; color:#1e3a8a; line-height:1.05; text-align:center; max-width:95%; word-break:break-word; letter-spacing:-.01em;">${c.name || '—'}</p>
                    <div style="background:${ds.bg}; border-radius:12px; padding:12px 36px; max-width:90%; text-align:center;">
                        <p style="font-size:clamp(1.4rem,4vw,3rem); font-weight:800; color:${ds.text}; margin:0; line-height:1.2;">${dest}</p>
                    </div>
                </div>`;
        } else if (state.announcement && state.announcement.text) {
            mainContent = `
                <div style="width:100%; text-align:center; padding:24px;">
                    <div style="display:inline-flex; align-items:center; gap:8px; background:#fef2f2; border:1px solid #fca5a5; border-radius:999px; padding:6px 20px; margin-bottom:16px;">
                        <span style="font-size:16px;">⚠</span>
                        <span style="font-size:13px; font-weight:700; color:#dc2626; letter-spacing:.06em; text-transform:uppercase;">Aviso</span>
                    </div>
                    <p style="font-size:clamp(1.4rem,4vw,2.8rem); font-weight:700; color:#7f1d1d; line-height:1.3;">${state.announcement.text}</p>
                </div>`;
        } else {
            mainContent = `
                <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; gap:14px; opacity:.45;">
                    <svg width="64" height="64" fill="none" viewBox="0 0 24 24" stroke="#3b82f6" stroke-width="1.2"><path stroke-linecap="round" stroke-linejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"/></svg>
                    <p style="font-size:clamp(1rem,2.5vw,1.75rem); font-weight:300; color:#3b82f6; letter-spacing:.03em;">Aguardando chamada…</p>
                </div>`;
        }
        mainEl.innerHTML = mainContent;
    }

    // Histórico
    const histEl = $('pv-history');
    if (histEl) {
        const historyRows = (state.history && state.history.length > 0)
            ? state.history.map((h, i) => `
                <div style="display:flex; align-items:center; gap:12px; padding:8px 12px; border-radius:8px;
                            background:${i === 0 ? '#eff6ff' : '#f8fafc'}; border:1px solid ${i === 0 ? '#bfdbfe' : '#e2e8f0'};">
                    <span style="font-size:11px; color:#94a3b8; width:40px; flex-shrink:0; font-variant-numeric:tabular-nums;">${h.time || ''}</span>
                    <span style="font-weight:${i === 0 ? 700 : 600}; color:${i === 0 ? '#1e40af' : '#475569'}; flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:clamp(12px,1.4vw,15px);">${h.name || '—'}</span>
                    <span style="font-size:12px; color:${i === 0 ? '#2563eb' : '#94a3b8'}; flex-shrink:0;">→ ${h.destination || ''}</span>
                </div>`).join('')
            : '<p style="text-align:center; font-size:13px; color:#cbd5e1; padding:6px 0;">Nenhuma chamada registrada nesta sessão.</p>';
        histEl.innerHTML = historyRows;
    }
}
