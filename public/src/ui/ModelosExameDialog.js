// Janela "Modelos" dos pedidos de exames (laboratório e imagem) do médico sem unidade: salvar a seleção atual como modelo,
// usar (soma os exames ao pedido), renomear e excluir. Lista com busca e paginação (10 por página). Dados: ver utils/modelosExames.js.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { paginar } from '../utils/paginacao.js';
import { TIPOS_MODELO_EXAME, montarModelo, filtrarModelos, resumoModelo } from '../utils/modelosExames.js';
import { listarModelosExames, salvarModeloExame, excluirModeloExame } from '../services/medicoSoloService.js';
import { perguntar, pedirTexto } from './dialogos.js';
import { Toast } from './toast.js';

function ensureStyles() {
    if (document.getElementById('md-style')) return;
    const st = document.createElement('style');
    st.id = 'md-style';
    st.textContent = `.md-overlay{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:100000;display:flex;align-items:center;justify-content:center;padding:12px;font-family:inherit}
.md-card{background:#fff;border-radius:14px;max-width:560px;width:100%;max-height:92vh;overflow:auto;padding:16px 18px;box-shadow:0 20px 50px rgba(0,0,0,.3)}
.md-card h3{margin:0 0 4px;font-size:17px;color:#0f172a}.md-card .md-aj{font-size:12px;color:#475569;margin:0 0 8px}
.md-linha{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0}
.md-card input[type=text]{flex:1;min-width:160px;border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;font-size:14px}
.md-btn{border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;padding:6px 10px;font-size:13px;font-weight:600;cursor:pointer}
.md-btn.prim{background:#0f766e;border-color:#0f766e;color:#fff}.md-btn.perigo{color:#b91c1c}.md-btn:disabled{opacity:.5;cursor:default}
.md-item{border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin:6px 0}.md-item b{font-size:14px}.md-item span{display:block;font-size:12px;color:#475569;margin:2px 0 6px}
.md-sep{border-top:1px solid #e2e8f0;margin:10px 0}
.swal2-container{z-index:200000 !important}`;
    document.head.appendChild(st);
}

/**
 * @param {object} o
 * @param {string} o.uid
 * @param {'lab'|'imagem'} o.tipo
 * @param {()=>{itens:object[],cid?:string,justification?:string,obs?:string}} o.obterEstado  o que está no pedido agora
 * @param {(modelo:object)=>void} o.aplicar  soma o modelo ao pedido (a janela fecha depois)
 */
export function abrirModelosExame({ uid, tipo, obterEstado, aplicar }) {
    ensureStyles();
    const estado = { modelos: [], busca: '', pagina: 1, carregando: true };
    const root = document.createElement('div');
    root.className = 'md-overlay';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Modelos de pedido de exames');
    document.body.appendChild(root);
    const fechar = () => { root.remove(); document.removeEventListener('keydown', aoTecla, true); };
    const aoTecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
    document.addEventListener('keydown', aoTecla, true);
    root.onclick = (e) => { if (e.target === root) fechar(); };

    const carregar = async () => {
        estado.carregando = true; desenhar();
        try { estado.modelos = await listarModelosExames(uid, tipo); }
        catch (e) { console.warn('[Modelos de exames] não carregados:', e); Toast.error('Não foi possível carregar os modelos.'); }
        estado.carregando = false; desenhar();
    };

    function desenhar() {
        const lista = filtrarModelos(estado.modelos, tipo, estado.busca);
        const pg = paginar(lista, estado.pagina);
        const nav = pg.paginas > 1 ? `<div class="md-linha" style="justify-content:space-between">
            <button class="md-btn" data-md-pag="${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
            <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
            <button class="md-btn" data-md-pag="${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button></div>` : '';
        const itens = pg.itens.map((m) => `<div class="md-item"><b>${esc(m.name)}</b><span>${esc(resumoModelo(m))}${m.justification ? ' · ' + esc(String(m.justification).slice(0, 80)) : ''}</span>
            <div class="md-linha" style="margin:0"><button class="md-btn prim" data-md-usar="${esc(m.id)}">Usar</button>
            <button class="md-btn" data-md-renomear="${esc(m.id)}">Renomear</button>
            <button class="md-btn" data-md-atualizar="${esc(m.id)}" title="Troca o conteúdo do modelo pelo que está no pedido agora">Atualizar com o pedido atual</button>
            <button class="md-btn perigo" data-md-excluir="${esc(m.id)}">Excluir</button></div></div>`).join('');
        root.innerHTML = `<div class="md-card">
            <h3>📑 Modelos de pedido — ${esc(TIPOS_MODELO_EXAME[tipo])}</h3>
            <p class="md-aj">Modelos pessoais: valem só para você. "Usar" soma os exames do modelo ao pedido (sem repetir) e preenche justificativa/CID se estiverem vazios.</p>
            <div class="md-linha"><input type="text" id="md-nome" maxlength="80" placeholder="Nome do novo modelo (ex.: Check-up anual)" autocomplete="off">
                <button class="md-btn prim" id="md-salvar">Salvar o pedido atual como modelo</button></div>
            <div class="md-sep"></div>
            <div class="md-linha"><input type="text" id="md-busca" placeholder="Buscar modelo ou exame" value="${esc(estado.busca)}" autocomplete="off"><button class="md-btn" id="md-fechar">Fechar</button></div>
            ${estado.carregando ? '<p class="md-aj">Carregando…</p>' : (lista.length ? itens + nav : '<p class="md-aj">Nenhum modelo ainda. Monte o pedido, dê um nome e salve.</p>')}
        </div>`;
        const q = (s) => root.querySelector(s);
        q('#md-fechar').onclick = fechar;
        q('#md-busca').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { estado.busca = ev.target.value; estado.pagina = 1; desenhar(); } });
        root.querySelectorAll('[data-md-pag]').forEach((b) => { b.onclick = () => { estado.pagina = Number(b.dataset.mdPag); desenhar(); }; });
        const achar = (id) => estado.modelos.find((m) => m.id === id);
        q('#md-salvar').onclick = async () => {
            const e = obterEstado();
            const r = montarModelo(tipo, { name: q('#md-nome').value, ...e });
            if (r.erro) return Toast.error(r.erro);
            const igual = estado.modelos.find((m) => m.tipo === tipo && String(m.name).toLowerCase() === r.modelo.name.toLowerCase());
            if (igual && !(await perguntar('Atualizar modelo?', `Já existe o modelo "${igual.name}". Trocar o conteúdo dele pelo pedido atual?`, { confirmar: 'Atualizar' }))) return;
            try { await salvarModeloExame(uid, r.modelo, igual?.id || null); Toast.success(igual ? 'Modelo atualizado.' : 'Modelo salvo.'); await carregar(); }
            catch (err) { console.error(err); Toast.error('Não foi possível salvar o modelo.'); }
        };
        root.querySelectorAll('[data-md-usar]').forEach((b) => { b.onclick = () => { const m = achar(b.dataset.mdUsar); if (m) { aplicar(m); fechar(); } }; });
        root.querySelectorAll('[data-md-renomear]').forEach((b) => { b.onclick = async () => {
            const m = achar(b.dataset.mdRenomear); if (!m) return;
            const novo = await pedirTexto('Novo nome do modelo', m.name, { confirmar: 'Renomear' });
            if (novo === null) return;
            const r = montarModelo(tipo, { name: novo, itens: m.itens });
            if (r.erro) return Toast.error(r.erro);
            try { await salvarModeloExame(uid, { name: r.modelo.name }, m.id); Toast.success('Modelo renomeado.'); await carregar(); }
            catch (err) { console.error(err); Toast.error('Não foi possível renomear.'); }
        }; });
        root.querySelectorAll('[data-md-atualizar]').forEach((b) => { b.onclick = async () => {
            const m = achar(b.dataset.mdAtualizar); if (!m) return;
            const r = montarModelo(tipo, { name: m.name, ...obterEstado() });
            if (r.erro) return Toast.error(r.erro);
            if (!(await perguntar('Atualizar modelo?', `Trocar o conteúdo de "${m.name}" pelo pedido atual?`, { confirmar: 'Atualizar' }))) return;
            try { await salvarModeloExame(uid, r.modelo, m.id); Toast.success('Modelo atualizado.'); await carregar(); }
            catch (err) { console.error(err); Toast.error('Não foi possível atualizar.'); }
        }; });
        root.querySelectorAll('[data-md-excluir]').forEach((b) => { b.onclick = async () => {
            const m = achar(b.dataset.mdExcluir); if (!m) return;
            if (!(await perguntar('Excluir modelo?', `Excluir o modelo "${m.name}"? Não dá para desfazer.`, { confirmar: 'Sim, excluir', perigo: true }))) return;
            try { await excluirModeloExame(uid, m.id); Toast.success('Modelo excluído.'); await carregar(); }
            catch (err) { console.error(err); Toast.error('Não foi possível excluir.'); }
        }; });
    }
    carregar();
    return { fechar };
}
