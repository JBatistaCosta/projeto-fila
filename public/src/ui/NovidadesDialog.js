// src/ui/NovidadesDialog.js
// Botão "🆕 Novidades" (com bolinha dos não lidos) + janela com o histórico de atualizações do sistema.
// Só aparece com o usuário logado. A janela NUNCA abre sozinha. O "já li" fica só neste navegador. Ver docs/novidades-do-sistema.md.
import { visiveis, contarNaoLidas, marcarLidas, lerLidas, gravarLidas, dataBr } from '../utils/novidades.js';
import { paginar } from '../utils/paginacao.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ID_BOTAO = 'btn-novidades', ID_JANELA = 'janela-novidades';

/** HTML da janela (pura, testável). `naoLidas` = ids ainda não lidos antes de abrir; `abertas` = ids expandidos. */
export function htmlNovidades(lista, { naoLidas = [], abertas = [], pagina = 1 } = {}) {
    const itens = visiveis(lista), p = paginar(itens, pagina, 5), nl = new Set(naoLidas), ab = new Set(abertas);
    const cartoes = p.itens.map((n) => {
        const aberto = ab.has(n.id), muda = (n.mudancas || []);
        return `<article class="nv-item" data-nv-id="${esc(n.id)}">
            <header><span class="nv-data">${esc(dataBr(n.data))}${n.versao ? ' · v' + esc(n.versao) : ''}</span>${nl.has(n.id) ? '<span class="nv-novo">Novo</span>' : ''}</header>
            <h3>${esc(n.titulo)}</h3><p>${esc(n.resumo)}</p>
            ${muda.length ? `<button type="button" class="nv-ver" data-nv-ver="${esc(n.id)}" aria-expanded="${aberto}">${aberto ? 'Esconder as mudanças' : `Ver as mudanças (${muda.length})`}</button>` : ''}
            ${aberto ? `<ul>${muda.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}</article>`;
    }).join('') || '<p class="nv-vazio">Ainda não há novidades publicadas.</p>';
    const nav = p.paginas > 1 ? `<nav class="nv-nav"><button type="button" data-nv-pg="${p.pagina - 1}" ${p.pagina <= 1 ? 'disabled' : ''}>‹ Anteriores</button><span>${p.de}–${p.ate} de ${p.total}</span><button type="button" data-nv-pg="${p.pagina + 1}" ${p.pagina >= p.paginas ? 'disabled' : ''}>Mais antigas ›</button></nav>` : '';
    return `<div class="nv-corpo"><div class="nv-topo"><h2>🆕 Novidades do sistema</h2><button type="button" class="nv-x" data-nv-fechar aria-label="Fechar">✕</button></div>${cartoes}${nav}</div>`;
}

const CSS = `@media print{#${ID_BOTAO},#${ID_JANELA}{display:none!important}}
#${ID_BOTAO}{position:fixed;left:12px;bottom:12px;z-index:9990;background:#fff;color:#0f172a;border:1px solid #cbd5e1;border-radius:999px;padding:7px 12px;font:600 13px system-ui,Arial,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(15,23,42,.25)}
#${ID_BOTAO} .nv-bol{display:inline-block;min-width:18px;height:18px;line-height:18px;margin-left:6px;border-radius:9px;background:#dc2626;color:#fff;font-size:11px;text-align:center;padding:0 5px}
#${ID_JANELA}{position:fixed;inset:0;z-index:99995;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:12px}
#${ID_JANELA} .nv-corpo{background:#fff;color:#0f172a;border-radius:12px;width:100%;max-width:560px;max-height:88vh;overflow:auto;padding:16px;font:14px/1.45 system-ui,Arial,sans-serif;box-sizing:border-box}
#${ID_JANELA} .nv-topo{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}#${ID_JANELA} h2{margin:0;font-size:18px}
#${ID_JANELA} .nv-x{border:0;background:#f1f5f9;border-radius:8px;padding:6px 10px;cursor:pointer;font-size:14px}
#${ID_JANELA} .nv-item{border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;margin-top:10px}
#${ID_JANELA} .nv-item header{display:flex;gap:8px;align-items:center;font-size:12px;color:#64748b}
#${ID_JANELA} .nv-novo{background:#dc2626;color:#fff;border-radius:6px;padding:1px 6px;font-weight:700}
#${ID_JANELA} h3{margin:4px 0;font-size:15px}#${ID_JANELA} p{margin:0 0 6px;color:#334155}#${ID_JANELA} ul{margin:6px 0 0;padding-left:20px;color:#334155}
#${ID_JANELA} .nv-ver{border:0;background:none;color:#2563eb;cursor:pointer;padding:2px 0;font-size:13px}
#${ID_JANELA} .nv-nav{display:flex;justify-content:space-between;align-items:center;margin-top:12px;font-size:13px}
#${ID_JANELA} .nv-nav button{border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;padding:6px 10px;cursor:pointer}#${ID_JANELA} .nv-nav button:disabled{opacity:.4;cursor:default}`;

let _lista = [], _aberta = false;

function atualizarBolinha() {
    const b = document.getElementById(ID_BOTAO); if (!b) return;
    const n = contarNaoLidas(_lista, lerLidas());
    b.querySelector('.nv-bol')?.remove();
    if (n) { const s = document.createElement('span'); s.className = 'nv-bol'; s.textContent = n > 9 ? '9+' : String(n); b.appendChild(s); }
    b.setAttribute('aria-label', n ? `Novidades, ${n} não lidas` : 'Novidades');
}

/** Abre a janela. Ao abrir, tudo o que está na lista passa a "lido" (a marca "Novo" some só na próxima abertura). */
export function abrirNovidades() {
    if (document.getElementById(ID_JANELA)) return;
    const naoLidas = [...(_lista.length ? visiveis(_lista).filter((n) => !lerLidas().includes(n.id)).map((n) => n.id) : [])];
    const est = { pagina: 1, abertas: [] };
    const j = document.createElement('div'); j.id = ID_JANELA; j.setAttribute('role', 'dialog'); j.setAttribute('aria-modal', 'true');
    const desenhar = () => { j.innerHTML = htmlNovidades(_lista, { naoLidas, abertas: est.abertas, pagina: est.pagina }); };
    const fechar = () => { j.remove(); document.removeEventListener('keydown', tecla); };
    const tecla = (e) => { if (e.key === 'Escape') fechar(); };
    j.addEventListener('click', (e) => {
        if (e.target === j || e.target.closest('[data-nv-fechar]')) return fechar();
        const ver = e.target.closest('[data-nv-ver]'), pg = e.target.closest('[data-nv-pg]');
        if (ver) { const id = ver.dataset.nvVer; est.abertas = est.abertas.includes(id) ? est.abertas.filter((x) => x !== id) : [...est.abertas, id]; desenhar(); }
        if (pg && !pg.disabled) { est.pagina = Number(pg.dataset.nvPg); desenhar(); }
    });
    document.addEventListener('keydown', tecla);
    desenhar(); document.body.appendChild(j);
    gravarLidas(marcarLidas(_lista, lerLidas())); atualizarBolinha();
}

/** Guarda a lista e desenha o botão (só se houver algo publicado). Também usada pelo teste de navegador. */
export function mostrarBotao(lista) {
    _lista = lista || [];
    document.getElementById(ID_BOTAO)?.remove();
    if (!visiveis(_lista).length) return;   // nada publicado: não polui a tela
    if (!document.getElementById('estilo-novidades')) { const s = document.createElement('style'); s.id = 'estilo-novidades'; s.textContent = CSS; document.head.appendChild(s); }
    const b = document.createElement('button'); b.type = 'button'; b.id = ID_BOTAO; b.textContent = '🆕 Novidades';
    b.addEventListener('click', abrirNovidades); document.body.appendChild(b); atualizarBolinha();
}

/** Liga o botão na página. `carregar` devolve as entradas publicadas; sem login ou com erro, não mostra nada. */
export async function ligarNovidades({ carregar } = {}) {
    if (_aberta || document.getElementById(ID_BOTAO)) return; _aberta = true;
    try {
        const { auth } = await import('../config/firebase.js');
        const { onAuthStateChanged } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js');
        const { carregarNovidades } = await import('../services/novidadesService.js');
        const buscar = carregar || (() => carregarNovidades());
        onAuthStateChanged(auth, async (u) => {
            document.getElementById(ID_BOTAO)?.remove();
            if (!u) return;
            try { mostrarBotao(await buscar()); } catch (e) { console.warn('[novidades]', e?.message || e); }
        });
    } catch (e) { console.warn('[novidades] não ligou:', e?.message || e); }
}

if (typeof window !== 'undefined') window.abrirNovidades = abrirNovidades;
