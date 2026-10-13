// src/ui/CertificateBadge.js
// Selo do cabeçalho: "Certificado ativo · VIDaaS" (verde) / "Certificado inativo" (cinza), com painel para ativar,
// escolher o certificado (quando há mais de um) e encerrar. DOM puro, CSS próprio, texto sempre via textContent.
import { badgeModel, opcoesAtivacao, formatRestante } from '../services/certificateBadgeModel.js';

const STYLE_ID = 'cb-style';
const CSS = `
.cb-wrap{position:relative;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.cb-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid #cbd5e1;background:#f1f5f9;color:#475569;border-radius:999px;padding:5px 11px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}
.cb-chip .cb-dot{width:9px;height:9px;border-radius:50%;background:#94a3b8}
.cb-chip.ativo{background:#d1fae5;border-color:#6ee7b7;color:#065f46}
.cb-chip.ativo .cb-dot{background:#10b981;box-shadow:0 0 0 0 rgba(16,185,129,.6);animation:cbp 2s infinite}
.cb-chip.indisponivel{opacity:.75}
@keyframes cbp{70%{box-shadow:0 0 0 7px rgba(16,185,129,0)}100%{box-shadow:0 0 0 0 rgba(16,185,129,0)}}
@media (prefers-reduced-motion:reduce){.cb-chip.ativo .cb-dot{animation:none}}
.cb-panel{position:absolute;right:0;top:calc(100% + 8px);width:300px;max-width:90vw;background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 12px 30px rgba(15,23,42,.18);padding:12px;z-index:140;font-size:13px;color:#1e293b}
.cb-panel h4{margin:0 0 4px;font-size:13px;font-weight:700}
.cb-panel p{margin:0 0 8px;color:#475569;line-height:1.4}
.cb-btn{display:block;width:100%;text-align:left;border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 10px;font-weight:700;font-size:12px;cursor:pointer;margin-top:6px}
.cb-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff;text-align:center}
.cb-btn.danger{color:#b91c1c;border-color:#fecaca}
.cb-btn[disabled]{opacity:.5;cursor:default}
.cb-msg{min-height:14px;font-size:12px;margin-top:6px}
.cb-msg.err{color:#b91c1c}
.cb-panel[hidden]{display:none}
.cb-test[hidden]{display:none}
.cb-test{display:inline-block;margin-left:2px;background:#f59e0b;color:#fff;border-radius:6px;padding:0 5px;font-size:10px;font-weight:800;letter-spacing:.04em}
.cb-aviso{background:#fef3c7;border-left:4px solid #d97706;color:#92400e;border-radius:6px;padding:7px 9px;margin:0 0 8px;font-size:12px;line-height:1.4}
`;
function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style'); st.id = STYLE_ID; st.textContent = CSS; document.head.appendChild(st);
}
const el = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v); }
    for (const c of kids) if (c != null) e.append(c);
    return e;
};

/**
 * @param {HTMLElement} host
 * @param {{ obterStatus:()=>Promise<object|null>, listarOpcoes:()=>Promise<{ok:boolean,data?:{provedores:Array},message?:string}>,
 *           iniciar:(opcao:object, sessao:string)=>void, encerrar:()=>Promise<{ok:boolean,message?:string}> }} actions
 * @returns {{ refresh:()=>Promise<void>, destroy:()=>void, getStatus:()=>object|null }}
 */
export function mountCertificateBadge(host, actions, { now = () => new Date(), tickMs = 30000, pollMs = 5 * 60000 } = {}) {
    ensureStyles();
    let status = null;
    const wrap = el('div', { class: 'cb-wrap' });
    const chip = el('button', { type: 'button', class: 'cb-chip', 'aria-haspopup': 'true', 'aria-expanded': 'false' }, el('span', { class: 'cb-dot', 'aria-hidden': 'true' }), el('span', { 'data-cb': 'texto' }), el('span', { class: 'cb-test', 'data-cb': 'teste', text: 'TESTE', hidden: '' }));
    const panel = el('div', { class: 'cb-panel', role: 'dialog', 'aria-label': 'Certificado digital', hidden: '' });
    wrap.append(chip, panel);
    host.replaceChildren(wrap);

    const setOpen = (open) => { panel.hidden = !open; chip.setAttribute('aria-expanded', String(open)); };

    function paint() {
        const m = badgeModel(status, now());
        wrap.hidden = m.estado === 'oculto';
        chip.className = `cb-chip ${m.estado === 'oculto' ? '' : m.estado}`;
        chip.querySelector('[data-cb="texto"]').textContent = m.texto;
        const tag = chip.querySelector('[data-cb="teste"]');
        tag.hidden = !m.teste;
        chip.title = m.titulo;
        chip.setAttribute('aria-label', `${m.texto}. ${m.titulo}`);
        return m;
    }

    function renderPanel(extra = {}) {
        const m = badgeModel(status, now());
        panel.replaceChildren();
        const msg = el('div', { class: `cb-msg ${extra.erro ? 'err' : ''}`, role: 'status', text: extra.msg || '' });
        if (m.teste) panel.append(el('div', { class: 'cb-aviso', role: 'note', 'data-cb': 'aviso', text: `⚠ ${m.avisoTeste}` }));
        if (m.estado === 'indisponivel') {
            panel.append(el('h4', { text: 'Certificado digital' }), el('p', { text: m.titulo }));
        } else if (m.estado === 'ativo') {
            const c = status.certificado;
            const restante = (new Date(c.expiraEm).getTime() - now().getTime()) / 1000;
            panel.append(el('h4', { text: `Ativo · ${m.provedor}${m.certificado ? ` — ${m.certificado}` : ''}` }),
                el('p', { text: `Restam ${formatRestante(restante)}. Você assina receitas com um clique, sem nova autorização. O sistema guarda só a sessão do provedor, nunca o certificado nem a senha.` }));
            const b = el('button', { type: 'button', class: 'cb-btn danger', text: 'Encerrar certificado agora' });
            b.addEventListener('click', async () => { b.disabled = true; const r = await actions.encerrar(); if (r.ok) { await refresh(); renderPanel({ msg: 'Certificado encerrado.' }); } else renderPanel({ msg: r.message, erro: true }); });
            panel.append(b);
        } else {
            panel.append(el('h4', { text: 'Certificado inativo' }),
                el('p', { text: 'Ative uma vez para assinar várias receitas sem pedir autorização a cada uma. A duração é definida pelo seu provedor (de minutos a algumas horas).' }));
            const b = el('button', { type: 'button', class: 'cb-btn primary', text: 'Ativar certificado' });
            b.addEventListener('click', async () => {
                b.disabled = true; msg.textContent = 'Procurando seus certificados…'; msg.className = 'cb-msg';
                const r = await actions.listarOpcoes();
                if (!r.ok) return renderPanel({ msg: r.message, erro: true });
                const ops = opcoesAtivacao(r.data.provedores);
                renderPanel({ msg: 'Escolha o certificado a ativar:' });
                for (const op of ops) {
                    const ob = el('button', { type: 'button', class: 'cb-btn', 'data-cb': 'opcao', text: op.rotulo });
                    ob.addEventListener('click', () => actions.iniciar(op, r.data.sessao));
                    panel.append(ob);
                }
            });
            panel.append(b);
        }
        panel.append(msg);
    }

    chip.addEventListener('click', () => { if (panel.hidden) { renderPanel(); setOpen(true); } else setOpen(false); });
    const onDoc = (e) => { if (!e.composedPath().includes(wrap)) setOpen(false); }; // composedPath: o alvo pode ter sido removido ao redesenhar o painel
    document.addEventListener('click', onDoc);

    async function refresh() {
        try { status = await actions.obterStatus(); } catch { /* mantém o último */ }
        paint();
    }
    // O relógio local faz o selo "apagar" sozinho no prazo; o servidor é consultado de tempos em tempos
    const t1 = setInterval(paint, tickMs);
    const t2 = setInterval(refresh, pollMs);
    paint();

    return { refresh, getStatus: () => status, destroy() { clearInterval(t1); clearInterval(t2); document.removeEventListener('click', onDoc); host.replaceChildren(); } };
}
