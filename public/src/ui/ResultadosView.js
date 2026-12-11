// Tela da aba "Resultados" (módulo do médico): paciente, tabela de evolução, gráfico, lista de coletas e formulário de coleta.
// Só gera HTML (sem Firebase), para ter teste (ResultadosView.test.mjs). A ligação dos eventos fica em prescricaoApp.js.
// Docs: docs/resultados-laboratoriais-plano.md. Alertas só informativos: o texto "↑ acima"/"↓ abaixo" acompanha a cor.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { paginar } from '../utils/paginacao.js';
import { montarTabela, pontosDaLinha, faixaDaLinha, textoReferencia, dataBR, ESTADOS, buscarExamesResultado, fmt } from '../utils/resultadosLab.js';
import { svgResultados } from '../utils/graficoResultados.js';
import { PAINEIS } from '../data/paineisLab.js';
import { acharExame } from '../data/examesResultado.js';

export const COLUNAS_POR_PAGINA = 6;
export const LINHAS_POR_PAGINA = 20;
const SUGESTOES_QUAL = ['Reagente', 'Não reagente', 'Positivo', 'Negativo', 'Indeterminado'];

const nav = (chave, pg) => (pg.paginas > 1 ? `<div class="linhas" data-pager="${chave}">
    <button class="btn" data-pag="${chave}:${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
    <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
    <button class="btn" data-pag="${chave}:${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button></div>` : '');

const MARCA = { acima: ['↑', '#b91c1c', 'acima da referência'], abaixo: ['↓', '#b45309', 'abaixo da referência'] };

function celula(c) {
    if (!c) return '<td style="text-align:center;color:#94a3b8">—</td>';
    const m = MARCA[c.estado];
    const titulo = [c.refTexto ? `Referência${c.refFonte === 'interna' ? ' interna (a conferir)' : ' do laboratório'}: ${c.refTexto}` : 'Sem referência', ESTADOS[c.estado] && m ? ESTADOS[c.estado] : ''].filter(Boolean).join(' — ');
    return `<td style="text-align:right;white-space:nowrap${m ? `;color:${m[1]};font-weight:600` : ''}" title="${esc(titulo)}">${esc(c.texto)}${m ? ` <span aria-label="${m[2]}">${m[0]}</span>` : ''}${c.refFonte === 'interna' ? ' <sup title="referência interna, a conferir">i</sup>' : ''}</td>`;
}

/** Tabela comparativa: uma coluna por data (6 por página; a página 1 tem as mais recentes) e 20 exames por página. */
export function htmlTabela(tabela, pag = {}) {
    if (!tabela.linhas.length) return '<p class="ajuda">Nenhuma coleta registrada para este paciente ainda.</p>';
    // página 1 = as 6 coletas mais recentes (cheia); "Próxima" vai para as mais antigas. Dentro da página, da mais antiga para a mais recente.
    const idxCols = tabela.datas.map((_, i) => i).reverse();
    const pgC = paginar(idxCols, pag.col || 1, COLUNAS_POR_PAGINA);
    pgC.itens = [...pgC.itens].reverse();
    const pgL = paginar(tabela.linhas, pag.lin || 1, LINHAS_POR_PAGINA);
    return `<div style="overflow-x:auto"><table class="tab-res" style="border-collapse:collapse;font-size:13px;min-width:100%">
        <thead><tr><th style="text-align:left;padding:4px 8px">Exame</th><th style="text-align:left;padding:4px 8px">Unid.</th>${pgC.itens.map((i) => `<th style="text-align:right;padding:4px 8px">${esc(dataBR(tabela.datas[i]))}</th>`).join('')}</tr></thead>
        <tbody>${pgL.itens.map((l) => `<tr style="border-top:1px solid #e2e8f0"><td style="padding:4px 8px"><button class="btn" data-res-grafico="${esc(l.chave)}" style="padding:2px 8px;border:0;background:none;text-decoration:underline;cursor:pointer" title="Ver gráfico da evolução">${esc(l.nome)}</button></td><td style="padding:4px 8px;color:#475569">${esc(l.unidade)}</td>${pgC.itens.map((i) => celula(l.celulas[i])).join('')}</tr>`).join('')}</tbody></table></div>
        ${nav('resCol', pgC)}${nav('resLin', pgL)}
        <p class="ajuda">↑ e ↓ só informam que o valor está fora da referência (a do laboratório, ou a interna "i", a conferir). Não são conduta.</p>`;
}

export function htmlGrafico(tabela, chave, paciente = {}) {
    const linha = tabela.linhas.find((l) => l.chave === chave);
    if (!linha) return '';
    const pontos = pontosDaLinha(tabela, linha);
    if (pontos.length < 2) return `<p class="ajuda">${esc(linha.nome)}: o gráfico precisa de ao menos 2 coletas com valor numérico.</p>`;
    const faixa = faixaDaLinha(tabela, linha, paciente);
    return `<div style="margin-top:10px">${svgResultados({ titulo: linha.nome, unidade: linha.unidade, pontos, faixa })}</div>`;
}

/** Lista de coletas (10 por página, mais recentes primeiro). */
export function htmlColetas(coletas, pagina = 1) {
    if (!coletas.length) return '';
    const ord = [...coletas].sort((a, b) => (b.data || '').localeCompare(a.data || '') || (b.criado_em_ms || 0) - (a.criado_em_ms || 0));
    const pg = paginar(ord, pagina);
    return `<h2 style="margin-top:18px">Coletas</h2>${pg.itens.map((c) => `<div class="local"><div><b>${esc(dataBR(c.data))}</b>${c.laboratorio ? ` · ${esc(c.laboratorio)}` : ''}
        <span>${(c.itens || []).length} resultado(s)${c.origem === 'texto' ? ' · importada de texto' : ''}${c.observacao ? ` · ${esc(c.observacao)}` : ''}</span></div>
        <div class="linhas"><button class="btn" data-res-copiar="${esc(c.id)}">Copiar texto</button><button class="btn" data-res-editar="${esc(c.id)}">Editar</button><button class="btn" data-res-excluir="${esc(c.id)}">Excluir</button></div></div>`).join('')}${nav('resColetas', pg)}`;
}

function linhaItem(it, i) {
    const ex = acharExame(it.exameId);
    const qual = it.tipo === 'qual' || it.tipo === 'texto';
    const unids = it.unidades?.length > 1 ? `<input data-res-i="${i}" data-res-f="unidade" list="res-un-${i}" value="${esc(it.unidade)}" size="9" aria-label="Unidade de ${esc(it.nome)}"><datalist id="res-un-${i}">${it.unidades.map((u) => `<option value="${esc(u)}">`).join('')}</datalist>`
        : `<input data-res-i="${i}" data-res-f="unidade" value="${esc(it.unidade)}" size="9" aria-label="Unidade de ${esc(it.nome)}">`;
    return `<div class="local" style="display:block;padding:6px 0"><div class="linhas" style="align-items:center;gap:8px">
        <b style="min-width:170px">${esc(it.nome)}</b>
        <input data-res-i="${i}" data-res-f="valorTxt" ${qual ? `list="res-q-${i}"` : 'inputmode="decimal"'} value="${esc(it.valorTxt)}" size="${qual ? 18 : 9}" placeholder="${qual ? 'resultado' : 'valor'}" aria-label="Resultado de ${esc(it.nome)}">
        ${qual ? `<datalist id="res-q-${i}">${SUGESTOES_QUAL.map((s) => `<option value="${s}">`).join('')}</datalist>` : unids}
        <details style="font-size:12px"><summary>referência do laboratório${it.refMin || it.refMax || it.refTexto ? ' ✓' : ''}${it.tempoH ? ' · tempo ✓' : ''}</summary>
            <div class="linhas" style="gap:6px;margin-top:4px">mín <input data-res-i="${i}" data-res-f="refMin" inputmode="decimal" size="6" value="${esc(it.refMin)}"> máx <input data-res-i="${i}" data-res-f="refMax" inputmode="decimal" size="6" value="${esc(it.refMax)}"> ou texto <input data-res-i="${i}" data-res-f="refTexto" size="14" maxlength="80" value="${esc(it.refTexto)}">
            tempo (h) <input data-res-i="${i}" data-res-f="tempoH" inputmode="decimal" size="4" value="${esc(it.tempoH)}" title="Para repetir o mesmo exame na mesma coleta (ex.: troponina 0 h e 3 h)"></div></details>
        <button class="btn" data-res-dup="${i}" title="Repetir este exame (outro horário)" style="padding:2px 8px">⧉</button>
        <button class="btn" data-res-rem="${i}" title="Tirar da coleta" aria-label="Tirar ${esc(it.nome)} da coleta" style="padding:2px 8px">✕</button></div></div>`;
}

/** Resultados da busca de exames (até 8) + "exame livre" quando digitou algo. */
export function htmlSugestoes(termo) {
    const t = String(termo || '').trim();
    if (!t) return '';
    const achados = buscarExamesResultado(t, 8);
    return `<div class="linhas" style="gap:6px;margin-top:6px">${achados.map((e) => `<button class="btn" data-res-add="${esc(e.id)}">+ ${esc(e.nome)}</button>`).join('')}
        <button class="btn" data-res-livre="${esc(t)}">+ "${esc(t)}" como exame livre</button></div>`;
}

export function htmlFormulario(form) {
    const grupos = [...new Set(PAINEIS.map((p) => p.grupo))];
    return `<section class="card">
        <div class="linhas"><button class="btn" id="btn-res-voltar">← Voltar</button><h2 style="margin:0">${form.id ? 'Editar coleta' : 'Nova coleta'}</h2></div>
        <div class="grade" style="margin-top:10px">
            <label class="campo">Data da coleta<input type="date" id="res-data" value="${esc(form.data)}"></label>
            <label class="campo">Laboratório (opcional)<input id="res-lab" maxlength="80" value="${esc(form.laboratorio)}"></label>
        </div>
        <details ${form.itens.length ? '' : 'open'}><summary><b>Painéis prontos</b> (acrescentam vários exames de uma vez)</summary>
            ${grupos.map((g) => `<div style="margin:6px 0"><span class="ajuda" style="display:block">${esc(g)}</span><div class="linhas" style="gap:6px">${PAINEIS.filter((p) => p.grupo === g).map((p) => `<button class="btn" data-res-painel="${esc(p.id)}">${esc(p.nome)}</button>`).join('')}</div></div>`).join('')}
            <p class="ajuda">As listas dos painéis são sugestões "a conferir": só dizem quais campos abrir. Exames em branco são descartados ao salvar.</p></details>
        <label class="campo" style="margin-top:12px">Acrescentar exame (nome ou sigla: TSH, Hb, creatinina…)<input id="res-busca" class="busca" autocomplete="off" placeholder="Digite e aperte Enter ou escolha"></label><div id="res-sug">${htmlSugestoes('')}</div>
        <div id="res-itens" class="res-itens" style="margin-top:8px">${form.itens.length ? form.itens.map(linhaItem).join('') : '<p class="ajuda">Nenhum exame ainda. Use um painel ou a busca acima.</p>'}</div>
        <label class="campo" style="margin-top:12px">Observação da coleta (opcional)<textarea id="res-obs" rows="2" maxlength="600" style="display:block;width:100%;box-sizing:border-box;margin-top:3px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px">${esc(form.observacao)}</textarea></label>
        <p class="ajuda">A unidade fica como você digitar (sem conversão automática). Sem referência do laboratório, o app usa a interna só se existir uma revisada para aquele exame; senão não alerta.</p>
        <div class="linhas"><button class="btn prim" id="btn-res-salvar">Salvar coleta</button><button class="btn" id="btn-res-cancelar">Cancelar</button></div>
    </section>`;
}

/** Aba inteira. `est`: { nome, pacienteId, coletas, form, linhaSel, pag:{col,lin,coletas}, paciente:{sexo,nascimento} }. */
export function htmlAbaResultados(est) {
    const cab = `<section class="card"><h2>Resultados laboratoriais</h2>
        <p class="ajuda">Registre os resultados de cada coleta e acompanhe a evolução. Os dados ficam só na sua conta, e nada é enviado a serviços externos.</p>
        <div class="campo"><label for="res-paciente">Paciente</label><div class="ac-wrap"><input id="res-paciente" class="busca" autocomplete="off" placeholder="Digite o nome; aparecem os parecidos" value="${esc(est.nome || '')}"></div></div>
        ${est.pacienteId ? `<div class="linhas"><button class="btn prim" id="btn-res-nova">+ Nova coleta</button></div>` : ''}</section>`;
    if (!est.pacienteId) return cab;
    if (est.form) return cab + htmlFormulario(est.form);
    if (est.carregando) return `${cab}<section class="card"><p class="ajuda">Carregando…</p></section>`;
    const tabela = montarTabela(est.coletas, est.paciente || {});
    return `${cab}<section class="card"><h2>Evolução</h2>${htmlTabela(tabela, est.pag || {})}${est.linhaSel ? htmlGrafico(tabela, est.linhaSel, est.paciente || {}) : (tabela.linhas.length ? '<p class="ajuda">Clique no nome de um exame para ver o gráfico.</p>' : '')}${htmlColetas(est.coletas, est.pag?.coletas)}</section>`;
}

export { fmt, textoReferencia };
