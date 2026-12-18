// Tela da aba "Resultados" (módulo do médico): paciente, tabela de evolução, gráfico, lista de coletas e formulário de coleta.
// Só gera HTML (sem Firebase), para ter teste (ResultadosView.test.mjs). A ligação dos eventos fica em prescricaoApp.js.
// Docs: docs/resultados-laboratoriais-plano.md. Alertas só informativos: o texto "↑ acima"/"↓ abaixo" acompanha a cor.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { paginar } from '../utils/paginacao.js';
import { montarTabela, pontosDaLinha, faixaDaLinha, textoReferencia, dataBR, ESTADOS, textoIdadeCompleta, buscarExamesResultado, fmt } from '../utils/resultadosLab.js';
import { svgResultados } from '../utils/graficoResultados.js';
import { PAINEIS } from '../data/paineisLab.js';
import { acharExame } from '../data/examesResultado.js';
import { REFERENCIAS_INTERNAS } from '../data/referenciasLab.js';
import { FONTES_REFERENCIA } from '../data/referenciasFontes.js';
import { buscarTussLab, tussDoExame, nomeTuss } from '../data/examesResultadoTuss.js';
import { situacaoDosPedidos, pedidoDoLaudo } from '../utils/pedidosResultados.js';
import { opcoesDeExames, filtrarParaImpressao, resumoDoFiltro } from '../utils/impressaoResultados.js';
import { normalizar } from '../utils/buscaExames.js';
import { respostasDoExame, titulacaoDoExame, partesResposta } from '../data/respostasResultado.js';

export const COLUNAS_POR_PAGINA = 6;
export const LINHAS_POR_PAGINA = 20;

const nav = (chave, pg) => (pg.paginas > 1 ? `<div class="linhas" data-pager="${chave}">
    <button class="btn" data-pag="${chave}:${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
    <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
    <button class="btn" data-pag="${chave}:${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button></div>` : '');

const MARCA = { acima: ['↑', '#b91c1c', 'acima da referência'], abaixo: ['↓', '#b45309', 'abaixo da referência'] };

function celula(c) {
    if (!c) return '<td style="text-align:center;color:#94a3b8">—</td>';
    const m = MARCA[c.estado];
    const titulo = [c.refTexto ? `Referência${c.refFonte === 'interna' ? ' interna (a conferir)' : ' do laboratório'}: ${c.refTexto}` : 'Sem referência', ESTADOS[c.estado] && m ? ESTADOS[c.estado] : '', c.complemento ? `Complemento: ${c.complemento}` : ''].filter(Boolean).join(' — ');
    return `<td style="text-align:right;white-space:nowrap${m ? `;color:${m[1]};font-weight:600` : ''}" title="${esc(titulo)}">${esc(c.texto)}${c.complemento ? ' <sup title="tem complemento (passe o mouse)">+</sup>' : ''}${m ? ` <span aria-label="${m[2]}">${m[0]}</span>` : ''}${c.refFonte === 'interna' ? ' <sup title="referência interna, a conferir">i</sup>' : ''}</td>`;
}

const idadeNaData = (nasc, data) => { const t = textoIdadeCompleta(nasc, data); return t ? `<div style="font-weight:400;font-size:11px;color:#475569">${esc(t)}</div>` : ''; };

/** Nascimento do paciente (editável aqui; grava no cadastro) e idade completa hoje. */
export function htmlNascimento(est = {}) {
    const nasc = est.paciente?.nascimento || '', hoje = est.hoje || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    const idade = textoIdadeCompleta(nasc, hoje);
    return `<div class="campo" style="max-width:340px"><label for="res-nasc">Data de nascimento</label><input type="date" id="res-nasc" value="${esc(nasc)}">
        <span class="ajuda" id="res-nasc-idade">${idade ? `Idade hoje: ${esc(idade)}` : 'Sem nascimento: o app não usa faixa de idade nas referências.'}</span></div>`;
}

/** Tabela comparativa: uma coluna por data (6 por página; a página 1 tem as mais recentes) e 20 exames por página. */
/** Nome sem o prefixo do conjunto ("Urina: glicose" → "glicose"), usado debaixo do cabeçalho do grupo. */
const semPrefixoGrupo = (nome, grupo) => (grupo === 'Urina' ? String(nome).replace(/^Urina:\s*/i, '') : nome);
/** Grupos (conjuntos) com 2 ou mais exames seguidos: Set com os índices que ficam dentro de um conjunto. */
function indicesEmConjunto(grupos) {
    const dentro = new Set();
    for (let i = 0; i < grupos.length;) {
        let j = i; while (j < grupos.length && grupos[j] && grupos[j] === grupos[i]) j++;
        if (j - i >= 2) for (let k = i; k < j; k++) dentro.add(k);
        i = Math.max(j, i + 1);
    }
    return dentro;
}
const NOME_CONJUNTO = { Urina: 'Urina (EAS)' };

export function htmlTabela(tabela, pag = {}, pacNasc = '') {
    if (!tabela.linhas.length) return '<p class="ajuda">Nenhuma coleta registrada para este paciente ainda.</p>';
    // página 1 = as 6 coletas mais recentes (cheia); "Próxima" vai para as mais antigas. Dentro da página, da mais antiga para a mais recente.
    const idxCols = tabela.datas.map((_, i) => i).reverse();
    const pgC = paginar(idxCols, pag.col || 1, COLUNAS_POR_PAGINA);
    pgC.itens = [...pgC.itens].reverse();
    const pgL = paginar(tabela.linhas, pag.lin || 1, LINHAS_POR_PAGINA);
    return `<div style="overflow-x:auto"><table class="tab-res" style="border-collapse:collapse;font-size:13px;min-width:100%">
        <thead><tr><th style="text-align:left;padding:4px 8px">Exame</th><th style="text-align:left;padding:4px 8px">Unid.</th>${pgC.itens.map((i) => `<th style="text-align:right;padding:4px 8px">${esc(dataBR(tabela.datas[i]))}${idadeNaData(pacNasc, tabela.datas[i])}</th>`).join('')}</tr></thead>
        <tbody>${pgL.itens.map((l, k) => { const dentro = indicesEmConjunto(pgL.itens.map((x) => x.grupo)); const em = dentro.has(k); const abre = em && (k === 0 || pgL.itens[k - 1].grupo !== l.grupo);
            const cab = abre ? `<tr class="conj-cab"><td colspan="${2 + pgC.itens.length}" style="padding:5px 8px;background:#e0f2fe;font-weight:700;color:#075985;border-top:2px solid #38bdf8">▸ ${esc(NOME_CONJUNTO[l.grupo] || l.grupo)}</td></tr>` : '';
            return cab + `<tr style="border-top:1px solid #e2e8f0"><td style="padding:4px 8px${em ? ';padding-left:22px;border-left:4px solid #38bdf8' : ''}"><button class="btn" data-res-grafico="${esc(l.chave)}" style="padding:2px 8px;border:0;background:none;text-decoration:underline;cursor:pointer" title="Ver gráfico da evolução${em ? ` (${esc(NOME_CONJUNTO[l.grupo] || l.grupo)})` : ''}">${esc(em ? semPrefixoGrupo(l.nome, l.grupo) : l.nome)}</button></td><td style="padding:4px 8px;color:#475569">${esc(l.unidade)}</td>${pgC.itens.map((i) => celula(l.celulas[i])).join('')}</tr>`; }).join('')}</tbody></table></div>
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
export function htmlColetas(coletas, pagina = 1, pacNasc = '') {
    if (!coletas.length) return '';
    const ord = [...coletas].sort((a, b) => (b.data || '').localeCompare(a.data || '') || (b.criado_em_ms || 0) - (a.criado_em_ms || 0));
    const pg = paginar(ord, pagina);
    return `<h2 style="margin-top:18px">Coletas</h2>${pg.itens.map((c) => `<div class="local"><div><b>${esc(dataBR(c.data))}</b>${textoIdadeCompleta(pacNasc, c.data) ? ` · ${esc(textoIdadeCompleta(pacNasc, c.data))}` : ''}${c.laboratorio ? ` · ${esc(c.laboratorio)}` : ''}${c.identificacao ? ` · ID ${esc(c.identificacao)}` : ''}
        <span>${(c.itens || []).length} resultado(s)${c.origem === 'texto' ? ' · importada de texto' : ''}${c.observacao ? ` · ${esc(c.observacao)}` : ''}</span></div>
        <div class="linhas"><button class="btn" data-res-copiar="${esc(c.id)}">Copiar texto</button><button class="btn" data-res-editar="${esc(c.id)}">Editar</button><button class="btn" data-res-excluir="${esc(c.id)}">Excluir</button></div></div>`).join('')}${nav('resColetas', pg)}`;
}

function htmlTitulacao(it, i) {
    const t = titulacaoDoExame(it.exameId), at = partesResposta(it.valorTxt);
    const chips = (lista, attr, atual) => lista.map((v) => `<button type="button" class="btn${atual === v ? ' prim' : ''}" ${attr}="${i}" data-v="${esc(v)}" style="padding:1px 8px;font-size:12px">${esc(v)}</button>`).join('');
    return `<div class="linhas" style="gap:4px;flex-basis:100%;margin-left:178px;align-items:center"><span class="ajuda">Titulação:</span>${chips(t.titulos, 'data-res-tit', at.titulo)}</div>
        ${t.padroes.length ? `<div class="linhas" style="gap:4px;flex-basis:100%;margin-left:178px;align-items:center"><span class="ajuda">Padrão:</span>${chips(t.padroes, 'data-res-pad', at.padrao)}</div>` : ''}
        <div class="linhas" style="gap:6px;flex-basis:100%;margin-left:178px;align-items:center"><span class="ajuda">Complemento:</span><input id="res-comp-${i}" data-res-i="${i}" data-res-f="complemento" list="res-compl-${i}" maxlength="200" size="48" value="${esc(it.complemento)}" placeholder="ex.: células em mitose coradas, título final, observação do laudo"><datalist id="res-compl-${i}">${(t.complementos || []).map((x) => `<option value="${esc(x)}">`).join('')}</datalist></div>`;
}

/** Código TUSS pequeno ao lado do nome (do catálogo ou do exame livre escolhido no TUSS). */
function linhaTuss(it) {
    const m = tussDoExame(it.exameId);
    const codigos = m ? m.c : (it.tuss ? [it.tuss] : []);
    if (!codigos.length) return '';
    const nomes = codigos.map((c) => `${c} ${nomeTuss(c)}`).join(' / ');
    return `<br><span class="ajuda" style="font-weight:400;font-size:11px" title="${esc(m?.t === 'pacote' ? `Sai do pedido: ${nomes}` : nomes)}">TUSS ${esc(codigos.join('/'))}${m?.t === 'pacote' ? ' (pedido)' : ''}</span>`;
}

function linhaItem(it, i, conj = null) {
    const ex = acharExame(it.exameId);
    const qual = it.tipo === 'qual' || it.tipo === 'texto';
    const unids = it.unidades?.length > 1 ? `<input data-res-i="${i}" data-res-f="unidade" list="res-un-${i}" value="${esc(it.unidade)}" size="9" aria-label="Unidade de ${esc(it.nome)}"><datalist id="res-un-${i}">${it.unidades.map((u) => `<option value="${esc(u)}">`).join('')}</datalist>`
        : `<input data-res-i="${i}" data-res-f="unidade" value="${esc(it.unidade)}" size="9" aria-label="Unidade de ${esc(it.nome)}">`;
    const cab = conj?.abre ? `<div class="conj-cab" style="margin-top:10px;padding:5px 8px;background:#e0f2fe;color:#075985;font-weight:700;border-top:2px solid #38bdf8">▸ ${esc(NOME_CONJUNTO[conj.grupo] || conj.grupo)} <span class="ajuda" style="font-weight:400">· parâmetros do mesmo exame</span></div>` : '';
    return `${cab}<div class="local" style="display:block;padding:6px 0${conj ? ';border-left:4px solid #38bdf8;padding-left:10px;background:#f8fcff' : ''}"><div class="linhas" style="align-items:center;gap:8px">
        <div style="min-width:170px"><b>${esc(it.nome)}${it.tipo === 'livre' ? ' <span class="ajuda" title="Fora do catálogo: entra como exame livre">(livre)</span>' : ''}</b>${linhaTuss(it)}</div>
        <input data-res-i="${i}" data-res-f="valorTxt" ${qual ? `list="res-q-${i}"` : 'inputmode="decimal"'} value="${esc(it.valorTxt)}" size="${qual ? (titulacaoDoExame(it.exameId) ? 44 : 18) : 9}" placeholder="${qual ? 'resultado' : 'valor'}" aria-label="Resultado de ${esc(it.nome)}">
        ${qual ? `<datalist id="res-q-${i}">${respostasDoExame(it.exameId).map((s) => `<option value="${esc(s)}">`).join('')}</datalist>` : unids}
        ${it.assumida ? '<span title="O texto não trazia a unidade: usei a mais comum deste exame. Confira." style="font-size:12px;color:#b45309">⚠ unidade sugerida</span>' : ''}
        ${qual ? `<div class="linhas" style="gap:4px;flex-basis:100%;margin-left:178px" aria-label="Respostas possíveis de ${esc(it.nome)}">${respostasDoExame(it.exameId).map((r) => `<button type="button" class="btn${it.valorTxt === r ? ' prim' : ''}" data-res-resp="${i}" data-v="${esc(r)}" style="padding:1px 8px;font-size:12px">${esc(r)}</button>`).join('')}</div>` : ''}
        ${qual && titulacaoDoExame(it.exameId) ? htmlTitulacao(it, i) : ''}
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
    const tuss = buscarTussLab(t, 6);
    return `<div class="linhas" style="gap:6px;margin-top:6px">${achados.map((e) => `<button class="btn" data-res-add="${esc(e.id)}">+ ${esc(e.nome)}</button>`).join('')}
        ${tuss.map((x) => `<button class="btn" data-res-tuss="${esc(x.codigo)}" title="Exame do catálogo TUSS (entra como exame livre, com o código)">+ ${esc(x.nome)} <span class="ajuda">TUSS ${esc(x.codigo)}</span></button>`).join('')}
        <button class="btn" data-res-livre="${esc(t)}">+ "${esc(t)}" como exame livre</button></div>`;
}

/** Páginas (imagens) já lidas na importação: nome, confiança do OCR e botão para tirar a página. */
export function htmlPaginasImagem(imp) {
    const pgs = imp?.paginas || [];
    if (!pgs.length) return '';
    return `<div class="ajuda" style="margin-top:6px"><b>Páginas lidas (${pgs.length}):</b> ${pgs.map((pg, i) => `<span style="display:inline-block;margin:2px 8px 2px 0;padding:2px 8px;border:1px solid #cbd5e1;border-radius:12px">${i + 1}. ${esc(pg.nome)} · <span style="color:${pg.conf < 70 ? '#b91c1c' : '#065f46'}">${esc(pg.conf)}%</span> <button type="button" class="btn" data-imp-pag-rem="${i}" aria-label="Tirar a página ${i + 1}" style="padding:0 6px;border:0;background:none;cursor:pointer">✕</button></span>`).join('')}</div>`;
}

/** Quadro de conferência do paciente na importação de PDF: confere (verde), diferente (vermelho) ou não achei o nome (âmbar). */
export function htmlConferenciaPdf(imp) {
    const c = imp?.conferencia; if (!c) return '';
    if (c.ok === true) return `<div class="conf-pdf" style="margin:8px 0;padding:8px 10px;border-radius:6px;background:#ecfdf5;color:#065f46">✓ Nome do PDF confere com o paciente: <b>${esc(c.nomePdf)}</b></div>`;
    if (c.ok === false) return `<div class="conf-pdf" style="margin:8px 0;padding:8px 10px;border-radius:6px;background:#fef2f2;color:#991b1b;font-weight:600">⚠ O nome ${c.origem === 'imagem' ? 'na imagem' : 'no PDF'} (<b>${esc(c.nomePdf)}</b>) é DIFERENTE do paciente escolhido (<b>${esc(c.nomeTela)}</b>). Confira antes de importar; o nome do PDF não é guardado.</div>`;
    return `<div class="conf-pdf" style="margin:8px 0;padding:8px 10px;border-radius:6px;background:#fffbeb;color:#92400e">⚠ Não achei o nome do paciente ${c.origem === 'imagem' ? 'na imagem' : 'no PDF'}: confira se é o paciente certo (${esc(c.nomeTela || 'nenhum escolhido')}).</div>`;
}

/** Prévia da importação de texto: uma caixa por coleta lida, tudo editável; nada é gravado antes de "Importar". */
export function htmlImportar(imp, existentes = [], pedidos = []) {
    const datasExistentes = new Set(existentes.map((c) => c.data));
    const topo = `<section class="card"><div class="linhas"><button class="btn" id="btn-imp-voltar">← Voltar</button><h2 style="margin:0">Importar texto de resultados</h2></div>
        <p class="ajuda">Cole o texto como está no prontuário (vários dias e vários blocos de uma vez). O app mostra o que entendeu; você corrige e só então importa. Nada é enviado a serviço externo.</p>
        <label class="campo">Texto<textarea id="imp-texto" rows="8" maxlength="30000" style="display:block;width:100%;box-sizing:border-box;margin-top:3px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;font-family:monospace">${esc(imp.texto)}</textarea></label>
        <div class="linhas"><button class="btn prim" id="btn-imp-ler">Ler texto</button><button class="btn" id="btn-imp-pdf" title="Lê o PDF aqui no navegador (o arquivo não é enviado) e mostra a prévia">📄 Importar PDF</button><input type="file" id="imp-pdf" accept="application/pdf,.pdf" style="display:none"><button class="btn" id="btn-imp-img" title="Lê fotos ou capturas de tela do laudo (várias páginas) aqui no navegador, por reconhecimento de texto (OCR). A imagem não é enviada a ninguém e não há IA.">📷 ${(imp.paginas || []).length ? '+ Mais páginas (imagem)' : 'Importar imagem(ns)'}</button><input type="file" id="imp-img" accept="image/*" multiple style="display:none"></div>
        <div id="imp-ocr-estado" class="ajuda" role="status" aria-live="polite"></div>
        ${htmlPaginasImagem(imp)}
        <p class="ajuda">PDF de laudo: o texto é extraído no seu navegador (sem enviar o arquivo e sem IA), a referência do laboratório (quando é um único intervalo claro) vem junto, e você confere tudo na prévia. Foto ou captura de tela do laudo: use \"Importar imagem(ns)\" (várias páginas de uma vez ou aos poucos); o reconhecimento de texto roda no navegador, sem IA, e erra mais que o PDF: confira cada valor. Foto reta, com boa luz, funciona melhor.</p></section>`;
    if (!imp.coletas) return topo;
    if (!imp.coletas.length) return `${topo}<section class="card"><p class="aviso">Não encontrei nenhum exame reconhecido neste texto.${imp.avisos.length ? ' ' + esc(imp.avisos.join(' ')) : ''}</p></section>`;
    const total = imp.coletas.filter((c) => c.incluir).length;
    return `${topo}<section class="card"><h2>Prévia: confira antes de importar</h2>
        ${htmlConferenciaPdf(imp)}
        ${imp.avisos.length ? `<div class="aviso">${imp.avisos.map(esc).join('<br>')}</div>` : ''}
        ${imp.conferencia ? `<label class="campo" style="max-width:420px;margin-top:8px">Laboratório (vai em todas as coletas importadas)<input id="imp-lab" maxlength="80" value="${esc(imp.laboratorio || '')}" placeholder="nome do laboratório">${imp.labOrigem === 'texto' ? '<span class="ajuda">lido do PDF</span>' : imp.labOrigem ? '<span class="ajuda">sugestão pelo site/e-mail do laudo: confira</span>' : ''}</label>` : ''}
        ${imp.coletas.map((c, ci) => `<div class="local" style="display:block;margin-top:10px">
            <div class="linhas" style="align-items:center"><label style="font-weight:600"><input type="checkbox" class="sw" data-imp-c="${ci}" data-imp-f="incluir" ${c.incluir ? 'checked' : ''}> Coleta</label>
                <input type="date" id="imp-data-${ci}" data-imp-c="${ci}" data-imp-f="data" value="${esc(c.data)}">
                ${!c.data ? '<span style="color:#b91c1c;font-size:12px">sem data: informe</span>' : ''}${datasExistentes.has(c.data) ? '<span style="color:#b45309;font-size:12px">⚠ já existe uma coleta nesta data (vai ficar uma segunda coluna)</span>' : ''}
                <span class="ajuda">${c.itens.filter((i) => i.incluir).length} de ${c.itens.length} resultado(s)</span></div>
            ${c.observacao ? `<div class="ajuda">Observação: ${esc(c.observacao)}</div>` : ''}
            ${(() => { const sg = pedidoDoLaudo({ data: c.data, itens: c.itens.filter((i) => i.incluir) }, pedidos, existentes); return sg ? `<div class="ajuda" style="color:#0f766e">↪ Parece responder ao pedido de ${esc(dataBR(sg.dia))}${sg.local ? ` (${esc(sg.local)})` : ''}: ${sg.comuns} de ${sg.total} exame(s) do pedido.</div>` : ''; })()}
            ${c.itens.map((it, ii) => `<div class="linhas res-itens" style="gap:8px;margin-top:4px;align-items:center">
                <input type="checkbox" data-imp-c="${ci}" data-imp-i="${ii}" data-imp-f="incluir" ${it.incluir ? 'checked' : ''} aria-label="Importar ${esc(it.nome)}">
                <b style="min-width:170px">${esc(it.nome)}${it.tipo === 'livre' ? ' <span class="ajuda">(livre)</span>' : ''}</b>
                <input data-imp-c="${ci}" data-imp-i="${ii}" data-imp-f="valorTxt" value="${esc(it.valorTxt)}" size="${it.tipo === 'qual' || it.tipo === 'texto' || it.tipo === 'livre' ? 16 : 9}" aria-label="Resultado de ${esc(it.nome)}">
                <input data-imp-c="${ci}" data-imp-i="${ii}" data-imp-f="unidade" value="${esc(it.unidade)}" size="9" aria-label="Unidade de ${esc(it.nome)}">
                ${it.refTexto ? `<span class="ajuda" title="Referência do laboratório lida do PDF/texto: vira a referência deste resultado.">ref. do lab.: ${esc(it.refTexto)}</span>` : ''}${it.tempoH !== '' ? `<span class="ajuda">${esc(it.tempoH)} h</span>` : ''}${it.assumida ? '<span style="font-size:12px;color:#b45309" title="O texto não trazia a unidade: usei a mais comum deste exame.">⚠ unidade sugerida</span>' : ''}</div>`).join('')}</div>`).join('')}
        ${imp.ignorados.length ? `<details style="margin-top:10px"><summary>Texto que não virou resultado (${imp.ignorados.length})</summary><ul style="font-size:12px;color:#475569">${imp.ignorados.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="ajuda">Comentários e interpretações do texto não são importados como resultado.</p></details>` : ''}
        <div class="linhas" style="margin-top:12px"><button class="btn prim" id="btn-imp-confirmar" ${total ? '' : 'disabled'}>Importar ${total} coleta(s)</button><button class="btn" id="btn-imp-cancelar">Cancelar</button></div>
    </section>`;
}

/** Apelidos do ditado (como você fala → o que entra na barra): lista paginada e formulário de novo apelido. */
/** Convite discreto, só na primeira vez: quem nunca calibrou nem tem apelidos. Some com "Agora não" ou ao terminar a calibração (localStorage res_calib_convite). */
export function htmlConviteCalibracao(apelidos = []) {
    let visto = false; try { visto = !!localStorage.getItem('res_calib_convite'); } catch { /* sem armazenamento */ }
    if (visto || apelidos.length) return '';
    return '<div class="res-convite" role="note"><b>Quer calibrar o ditado em 2 minutos?</b> <span class="ajuda">Leia 6 frases curtas e o app aprende o seu jeito de falar.</span> <button type="button" class="btn prim" id="btn-calib-convite">Calibrar agora</button> <button type="button" class="btn" id="btn-calib-depois">Agora não</button></div>';
}

export function htmlApelidos(lista = [], pagina = 1) {
    const pg = paginar(lista, pagina, 8);
    return `<details style="margin:6px 0" ${pagina > 1 ? 'open' : ''}><summary><b>Apelidos do ditado</b> (${lista.length})</summary>
        <p class="ajuda">Ensine como você fala: o que for dito vira o texto da direita na barra. Ex.: "tireoide" → "tsh t4 livre"; "função renal" → "ureia creatinina". Ficam só neste navegador. Se o microfone ouvir uma sigla sempre do mesmo jeito errado, cadastre o jeito errado como apelido.</p>
        <div class="linhas" style="gap:6px;align-items:end"><label class="campo">Falo<input id="apl-fala" maxlength="40" placeholder="tireoide" autocomplete="off"></label><label class="campo">Entra na barra<input id="apl-escrito" maxlength="80" placeholder="tsh t4 livre" autocomplete="off"></label><button type="button" class="btn" id="btn-apl-add">Adicionar</button></div>
        ${pg.itens.length ? `<ul style="margin:6px 0 0 18px;padding:0">${pg.itens.map((a) => `<li><b>${esc(a.exibir || a.fala)}</b> → ${esc(a.escrito)} <button type="button" class="btn" data-apl-del="${esc(a.fala)}" style="padding:0 8px" aria-label="Remover apelido ${esc(a.exibir || a.fala)}">✕</button></li>`).join('')}</ul>${nav('resApl', pg)}` : ''}</details>`;
}

function itensDoForm(itens) {
    const grupos = itens.map((it) => acharExame(it.exameId)?.grupo || '');
    const dentro = indicesEmConjunto(grupos);
    return itens.map((it, i) => linhaItem(it, i, dentro.has(i) ? { grupo: grupos[i], abre: i === 0 || grupos[i - 1] !== grupos[i] } : null)).join('');
}

export function htmlFormulario(form, pacNasc = '', apelidos = [], paginaApl = 1) {
    const grupos = [...new Set(PAINEIS.map((p) => p.grupo))];
    return `<section class="card">
        <div class="linhas"><button class="btn" id="btn-res-voltar">← Voltar</button><h2 style="margin:0">${form.id ? 'Editar coleta' : 'Nova coleta'}</h2></div>
        <div class="grade" style="margin-top:10px">
            <label class="campo">Data da coleta<input type="date" id="res-data" value="${esc(form.data)}"><span class="ajuda" id="res-data-idade">${textoIdadeCompleta(pacNasc, form.data) ? `Idade na coleta: ${esc(textoIdadeCompleta(pacNasc, form.data))}` : ''}</span></label>
            <label class="campo">Laboratório (opcional)<input id="res-lab" maxlength="80" value="${esc(form.laboratorio)}"></label>
            <label class="campo">Identificação da coleta (opcional)<input id="res-ident" maxlength="60" placeholder="nº do pedido, protocolo ou amostra" value="${esc(form.identificacao)}"></label>
        </div>
        <details ${form.itens.length ? '' : 'open'}><summary><b>Painéis prontos</b> (acrescentam vários exames de uma vez)</summary>
            ${grupos.map((g) => `<div style="margin:6px 0"><span class="ajuda" style="display:block">${esc(g)}</span><div class="linhas" style="gap:6px">${PAINEIS.filter((p) => p.grupo === g).map((p) => `<button class="btn" data-res-painel="${esc(p.id)}">${esc(p.nome)}</button>`).join('')}</div></div>`).join('')}
            <p class="ajuda">As listas dos painéis são sugestões "a conferir": só dizem quais campos abrir. Exames em branco são descartados ao salvar.</p></details>
        <label class="campo" style="margin-top:12px">Barra de digitação rápida (cole ou digite o texto do laudo; Enter transforma em cartões)<textarea id="res-barra" rows="2" maxlength="6000" placeholder="hb 13,2 ht 40 leuc 9.670 tsh 2,1 pcr 29,5 mg/dl" style="display:block;width:100%;box-sizing:border-box;margin-top:3px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;font-family:monospace"></textarea></label>
        ${htmlConviteCalibracao(apelidos)}
        <div class="linhas" style="gap:8px;align-items:center"><button type="button" class="btn" id="btn-res-ditar" title="Fale o laudo inteiro (nome do exame e valor). O reconhecimento roda dentro do navegador: o áudio não sai do computador nem é gravado.">🎤 Ditar o laudo</button><button type="button" class="btn" id="btn-res-ditar-valor" title="Fale só o resultado do exame marcado (ex.: treze vírgula dois). O nome do exame não precisa ser falado: é o jeito mais preciso. Comandos: próximo, volta, apagar, pronto.">🎤 Ditar valor por valor</button><span class="res-nivel" id="res-nivel" aria-hidden="true"><i></i></span><span class="ajuda" id="res-ditado-estado" role="status" aria-live="polite"></span><span class="ajuda" id="res-valor-estado" role="status" aria-live="polite"></span></div>
        <p class="ajuda res-ditado-dicas"><span><b>Ditar o laudo:</b> fale o nome e o valor (“hemoglobina treze vírgula dois”). Diga “aplicar” para criar os cartões.</span><span><b>Ditar valor por valor:</b> marque o exame e fale só o número; diga “próximo” para avançar.</span></p>
        <details id="res-ajustes" style="margin:8px 0" ${form.ajustesAberto ? 'open' : ''}><summary><b>⚙ Ajustes do ditado</b> <span class="res-selo" title="Apelidos guardados">${apelidos.length}</span></summary>
            ${htmlApelidos(apelidos, paginaApl)}
            <div id="res-calib"></div></details>
        <div id="res-barra-aviso" role="status">${htmlPreviaBarra(form.barra)}</div>
        <label class="campo" style="margin-top:12px">Acrescentar exame (nome ou sigla: TSH, Hb, creatinina…)<input id="res-busca" class="busca" autocomplete="off" placeholder="Digite e aperte Enter ou escolha"></label><div id="res-sug">${htmlSugestoes('')}</div>
        <div id="res-itens" class="res-itens" style="margin-top:8px">${form.itens.length ? itensDoForm(form.itens) : '<p class="ajuda">Nenhum exame ainda. Use um painel ou a busca acima.</p>'}</div>
        <label class="campo" style="margin-top:12px">Observação da coleta (opcional)<textarea id="res-obs" rows="2" maxlength="600" style="display:block;width:100%;box-sizing:border-box;margin-top:3px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px">${esc(form.observacao)}</textarea></label>
        <p class="ajuda">A unidade fica como você digitar (sem conversão automática). Sem referência do laboratório, o app usa a interna só se existir uma revisada para aquele exame; senão não alerta.</p>
        <div class="linhas"><button class="btn prim" id="btn-res-salvar">Salvar coleta</button><button class="btn" id="btn-res-cancelar">Cancelar</button></div>
    </section>`;
}

/** Aba inteira. `est`: { nome, pacienteId, coletas, form, linhaSel, pag:{col,lin,coletas}, paciente:{sexo,nascimento} }. */
/** Prévia embaixo da barra: o que foi lido (novo/atualizado) e o que NÃO foi identificado. */
export function htmlPreviaBarra(b) {
    if (!b) return '';
    const lidos = b.lidos || [], nao = b.ignorados || [];
    if (!lidos.length && !nao.length && !(b.avisos || []).length) return '<p class="ajuda">Não reconheci nenhum exame nesse texto.</p>';
    const linha = (l) => `<li><b>${esc(l.nome)}</b>: ${esc(l.valor)}${l.unidade ? ` ${esc(l.unidade)}` : ''} <span class="ajuda">(${l.estado}${l.livre ? ', exame fora do catálogo' : ''}${l.assumida ? ', unidade sugerida' : ''})</span></li>`;
    return `<div class="local" style="margin:6px 0;padding:8px 10px">
        <b>Prévia do que foi lido (${lidos.length})</b>${lidos.length ? `<ul style="margin:4px 0 6px 18px;padding:0">${lidos.map(linha).join('')}</ul>` : '<p class="ajuda">Nada virou cartão.</p>'}
        ${nao.length ? `<b style="color:#b45309">Não identificado (${nao.length})</b><ul style="margin:4px 0 0 18px;padding:0;color:#b45309">${nao.map((n) => `<li>${esc(n)}</li>`).join('')}</ul><p class="ajuda">Esses trechos NÃO foram para os cartões. Confira o texto e digite à mão se for exame.</p>` : '<p class="ajuda">Tudo o que havia no texto foi identificado.</p>'}
        ${(b.avisos || []).length ? `<p class="ajuda">${b.avisos.map(esc).join(' ')}</p>` : ''}</div>`;
}

/** Quadro "Referências internas": o que existe, de onde veio, e a chave de teste (só vale neste navegador). */
export function htmlReferencias(est = {}, tabela = REFERENCIAS_INTERNAS, fontes = FONTES_REFERENCIA) {
    const pg = paginar(tabela, est.pag?.ref || 1, 8);
    const usadas = Object.keys(fontes).filter((id) => tabela.some((r) => r.fonteId === id));
    const aConferir = tabela.filter((r) => r.status !== 'revisado').length;
    return `<details style="margin-top:14px" ${(est.pag?.ref || 1) > 1 || est.paciente?.incluirAConferir ? 'open' : ''}><summary><b>Referências internas</b> (${tabela.length} linhas, ${aConferir} a conferir)</summary>
        <p class="ajuda">Usadas só quando o laboratório não informou a referência. Linhas "a conferir" ficam desligadas até você revisar. Os alertas só informam, não são conduta, e a faixa depende do método do laboratório.</p>
        <label class="campo" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" class="sw" id="res-ref-teste" ${est.paciente?.incluirAConferir ? 'checked' : ''}> Usar também as linhas "a conferir" (modo de teste, só neste navegador)</label>
        <table class="tab-ref" style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr><th style="text-align:left">Exame</th><th style="text-align:left">Quem</th><th style="text-align:right">Faixa</th><th style="text-align:left">Fonte</th><th style="text-align:left">Situação</th></tr></thead>
        <tbody>${pg.itens.map((r) => {
            const ex = acharExame(r.exameId);
            const quem = [r.sexo || 'ambos os sexos', r.idadeMinAnos != null || r.idadeMaxAnos != null ? `${r.idadeMinAnos ?? 0}${r.idadeMaxAnos != null ? ` a ${r.idadeMaxAnos}` : '+'} anos` : ''].filter(Boolean).join(', ');
            return `<tr><td>${esc(ex?.nome || r.exameId)}</td><td>${esc(quem)}</td><td style="text-align:right">${esc(textoReferencia({ min: r.min, max: r.max }))} ${esc(r.unidade)}</td><td title="${esc(r.trecho)}">${esc(fontes[r.fonteId]?.curta || r.fonteId)}</td><td>${r.tipo === 'limite' ? 'limite de diretriz, ' : ''}${r.status === 'revisado' ? 'revisado' : 'a conferir'}</td></tr>`;
        }).join('')}</tbody></table>${nav('ref', pg)}
        ${usadas.map((id) => `<p class="ajuda"><b>${esc(fontes[id].citacao)}</b> ${esc(fontes[id].metodo)}. <a href="${esc(fontes[id].url)}" target="_blank" rel="noopener noreferrer">Abrir a fonte</a> (DOI ${esc(fontes[id].doi)}). ${esc(fontes[id].observacao)}</p>`).join('')}</details>`;
}


export const PEDIDOS_POR_PAGINA = 3;
const ROTULO_SIT = { resultado: ['✓', '#15803d', 'com resultado'], pendente: ['⏳', '#b45309', 'pendente'], 'sem-ligacao': ['•', '#64748b', 'sem ligação com o catálogo de Resultados'] };
/** "Exames solicitados pelo sistema": pedidos de laboratório do paciente e quais já têm resultado (só leitura; o botão leva os pendentes para uma nova coleta). */
export function htmlPedidosSolicitados(pedidos = [], coletas = [], pagina = 1) {
    const lista = situacaoDosPedidos(pedidos, coletas);
    if (!lista.length) return '';
    const pg = paginar(lista, pagina, PEDIDOS_POR_PAGINA);
    return `<section class="card"><h2>Exames solicitados pelo sistema</h2>
        <p class="ajuda">Pedidos de laboratório emitidos aqui para este paciente. Um exame conta como "com resultado" quando há coleta lançada na data do pedido ou depois. É só uma conferência: nada é alterado.</p>
        ${pg.itens.map((p) => `<details class="local" style="display:block;margin-top:6px" ${p.pendentes ? 'open' : ''}><summary style="cursor:pointer"><b>${esc(dataBR(p.dia))}</b>${p.local ? ` · ${esc(p.local)}` : ''} · ${p.total} exame(s) · ${p.pendentes ? `<span style="color:#b45309;font-weight:600">${p.pendentes} pendente(s)</span>` : '<span style="color:#15803d;font-weight:600">todos com resultado</span>'}${p.semLigacao ? ` <span class="ajuda">(${p.semLigacao} sem ligação)</span>` : ''}</summary>
            <ul style="margin:6px 0 4px 0;padding-left:18px;font-size:13px">${p.exames.map((e) => { const r = ROTULO_SIT[e.estado]; return `<li style="color:${r[1]}"><span aria-label="${r[2]}">${r[0]}</span> ${esc(e.nome)}${e.estado === 'resultado' ? ` <span class="ajuda">— ${esc(e.texto)} em ${esc(dataBR(e.data))}</span>` : ` <span class="ajuda">— ${r[2]}</span>`}</li>`; }).join('')}</ul>
            ${p.pendentes || p.semLigacao ? `<button class="btn" data-res-lancar="${esc(p.id)}" title="Abre uma nova coleta com os exames pendentes já nos cartões">Lançar resultados pendentes</button>` : ''}</details>`).join('')}
        ${nav('resPed', pg)}</section>`;
}

export const EXAMES_POR_PAGINA_IMP = 10;
/** Exames da lista do filtro de impressão que passam pela busca por nome/grupo. */
export const examesDoFiltro = (tabela, busca = '') => { const b = normalizar(busca).trim(); return opcoesDeExames(tabela).filter((o) => !b || normalizar(`${o.nome} ${o.grupo}`).includes(b)); };

/** Painel "Imprimir histórico": intervalo de datas, exames (com busca, grupos e lista paginada) e opção de referência. `imp` = { de, ate, escolhidos:Set|null, busca, referencia }. */
export function htmlImprimirHistorico(imp, tabela, pagina = 1) {
    const todos = opcoesDeExames(tabela);
    const lista = examesDoFiltro(tabela, imp.busca);
    const pg = paginar(lista, pagina, EXAMES_POR_PAGINA_IMP);
    const marcado = (chave) => !imp.escolhidos || imp.escolhidos.has(chave);
    const filtrada = filtrarParaImpressao(tabela, { chaves: imp.escolhidos, de: imp.de, ate: imp.ate });
    const grupos = [...new Set(todos.map((o) => o.grupo))];
    return `<div class="local" style="display:block;margin:10px 0;border:1px solid #cbd5e1;border-radius:8px;padding:10px">
        <div class="linhas" style="align-items:center"><h3 style="margin:0">🖨 Imprimir histórico</h3><button class="btn" id="btn-res-imp-fechar">Fechar</button></div>
        <p class="ajuda">Escolha o período e os exames. A impressão sai em A4 paisagem, com uma coluna por coleta (mais antiga → mais recente). Nada é gravado nem enviado.</p>
        <div class="linhas" style="gap:8px;align-items:end">
            <label class="campo">De <input type="date" id="res-imp-de" value="${esc(imp.de || '')}"></label>
            <label class="campo">Até <input type="date" id="res-imp-ate" value="${esc(imp.ate || '')}"></label>
            <button class="btn" data-imp-per="30">Últimos 30 dias</button><button class="btn" data-imp-per="90">Últimos 90 dias</button><button class="btn" data-imp-per="365">Último ano</button><button class="btn" data-imp-per="0">Todo o período</button>
        </div>
        <div class="linhas" style="gap:6px;margin-top:8px;align-items:center"><span style="font-weight:600">Exames</span>
            <input id="res-imp-busca" class="busca" placeholder="Filtrar a lista por nome ou grupo" value="${esc(imp.busca || '')}" style="max-width:260px">
            <button class="btn" id="btn-imp-todos">Marcar todos</button><button class="btn" id="btn-imp-nenhum">Limpar</button></div>
        <div class="linhas" style="gap:4px;margin-top:4px">${grupos.map((g) => `<button class="btn" data-imp-grupo="${esc(g)}" style="padding:2px 8px;font-size:12px">${esc(g)}</button>`).join('')}</div>
        <div style="margin-top:6px">${pg.itens.map((o) => `<label style="display:flex;gap:6px;align-items:center;font-size:13px;padding:2px 0"><input type="checkbox" data-imp-exame="${esc(o.chave)}" ${marcado(o.chave) ? 'checked' : ''}> ${esc(o.nome)}${o.unidade ? ` <span class="ajuda">(${esc(o.unidade)})</span>` : ''} <span class="ajuda">· ${o.n} coleta(s) · ${esc(o.grupo)}</span></label>`).join('') || '<p class="ajuda">Nenhum exame com esse filtro.</p>'}</div>
        ${nav('resImp', pg)}
        <label style="display:flex;gap:6px;align-items:center;margin-top:8px"><input type="checkbox" class="sw" id="res-imp-ref" ${imp.referencia !== false ? 'checked' : ''}> Mostrar a referência do laboratório</label>
        <label style="display:flex;gap:6px;align-items:center;margin-top:6px" title="Quando o resultado não tem referência do laboratório, mostra a referência interna do sistema (por sexo e idade), marcada como interna e a conferir. Também vale para os ↑/↓."><input type="checkbox" class="sw" id="res-imp-interna" ${imp.refInterna ? 'checked' : ''}> Mostrar também a referência interna do sistema (a conferir)</label>
        <p class="ajuda" id="res-imp-resumo">${esc(resumoDoFiltro(filtrada, { de: imp.de, ate: imp.ate, todosExames: !imp.escolhidos }))}</p>
        <div class="linhas"><button class="btn prim" id="btn-res-imp-imprimir" ${filtrada.linhas.length ? '' : 'disabled'}>🖨 Imprimir</button></div>
    </div>`;
}

export function htmlAbaResultados(est) {
    const cab = `<section class="card"><h2>Resultados laboratoriais</h2>
        <p class="ajuda">Registre os resultados de cada coleta e acompanhe a evolução. Os dados ficam só na sua conta, e nada é enviado a serviços externos.</p>
        <div class="campo"><label for="res-paciente">Paciente</label><div class="ac-wrap"><input id="res-paciente" class="busca" autocomplete="off" placeholder="Digite o nome; aparecem os parecidos" value="${esc(est.nome || '')}"></div></div>
        ${est.pacienteId ? htmlNascimento(est) : ''}
        ${est.pacienteId && !est.form && !est.importar ? `<div class="linhas"><button class="btn prim" id="btn-res-nova">+ Nova coleta</button><button class="btn" id="btn-res-importar" title="Cola o texto do prontuário e transforma em coletas">Importar texto</button><button class="btn" id="btn-res-importar-pdf" title="Lê um PDF de laudo no navegador e mostra a prévia">📄 Importar PDF</button></div>` : ''}</section>`;
    if (!est.pacienteId) return cab;
    if (est.importar) return cab + htmlImportar(est.importar, est.coletas, est.pedidos || []);
    if (est.form) return cab + htmlFormulario(est.form, est.paciente?.nascimento || '', est.apelidos || [], est.pag?.apl || 1);
    if (est.carregando) return `${cab}<section class="card"><p class="ajuda">Carregando…</p></section>`;
    const tabela = montarTabela(est.coletas, est.paciente || {});
    return `${cab}${htmlPedidosSolicitados(est.pedidos || [], est.coletas, est.pag?.ped || 1)}<section class="card"><div class="linhas" style="align-items:center"><h2 style="margin:0">Evolução</h2>${tabela.linhas.length ? '<button class="btn" id="btn-res-imprimir" title="Imprime a tabela de histórico, com filtro de exames e de datas">🖨 Imprimir histórico</button>' : ''}</div>${est.imp && tabela.linhas.length ? htmlImprimirHistorico(est.imp, tabela, est.pag?.imp || 1) : ''}${htmlTabela(tabela, est.pag || {}, est.paciente?.nascimento || '')}${est.linhaSel ? htmlGrafico(tabela, est.linhaSel, est.paciente || {}) : (tabela.linhas.length ? '<p class="ajuda">Clique no nome de um exame para ver o gráfico.</p>' : '')}${htmlColetas(est.coletas, est.pag?.coletas, est.paciente?.nascimento || '')}${htmlReferencias(est)}</section>`;
}

export { fmt, textoReferencia };
