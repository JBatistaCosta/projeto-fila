// Liga os pedidos de exames de laboratório emitidos pelo sistema (`user_profiles/{uid}/exames_emitidos`) aos resultados lançados (coletas).
// Funções puras; só LÊ dados que o médico já tem. Ligação: código TUSS do exame pedido (data/examesResultadoTuss.js) ou, se faltar, o NOME (leitor de texto).
// Um exame pedido está "com resultado" quando existe coleta na data do pedido ou depois com resultado desse exame. Nada é gravado.
// Docs: docs/resultados-laboratoriais-plano.md ("Pedidos de exames x resultados").
import { TUSS_POR_EXAME } from '../data/examesResultadoTuss.js';
import { reconhecerExame } from './resultadosTexto.js';
import { normalizarItem, textoValor, dataBR } from './resultadosLab.js';

const fusoSP = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
/** Dia (AAAA-MM-DD, horário de Brasília) em que o pedido foi emitido. */
export const diaDoPedido = (reg) => (Number(reg?.emitida_em_ms) > 0 ? fusoSP(Number(reg.emitida_em_ms)) : '');

/** Ids de exames de Resultados que respondem a um exame pedido ({ name, tuss }); vazio = não consegui ligar. */
export function idsDoExamePedido(e = {}) {
    const ids = new Set();
    const codigos = String(e.tuss || '').split(/[\s,;/]+/).filter((c) => /^\d{8}$/.test(c));
    for (const [id, m] of Object.entries(TUSS_POR_EXAME)) if (m.c.some((c) => codigos.includes(c))) ids.add(id);
    const porNome = reconhecerExame(e.name || e.nome);
    if (porNome) ids.add(porNome);
    return [...ids];
}

/** Exames do pedido de laboratório (imagem não entra). */
export const examesDoPedido = (reg) => (reg?.tipo === 'imagem' ? [] : (reg?.pedido?.exams || []).map((e) => ({ nome: String(e.name || '').trim(), tuss: String(e.tuss || ''), ids: idsDoExamePedido(e) })).filter((e) => e.nome));

const itensComResultado = (coleta, ids) => (coleta.itens || []).map(normalizarItem).filter((i) => ids.includes(i.exameId) && (i.valor != null || i.texto));

/** Situação de cada exame do pedido: 'resultado' (com a coleta e o valor), 'pendente' ou 'sem-ligacao' (não achei o exame no catálogo de Resultados). */
export function situacaoDoPedido(reg, coletas = []) {
    const dia = diaDoPedido(reg);
    const cols = [...coletas].filter((c) => c.data && (!dia || c.data >= dia)).sort((a, b) => a.data.localeCompare(b.data));
    const exames = examesDoPedido(reg).map((e) => {
        if (!e.ids.length) return { ...e, estado: 'sem-ligacao' };
        for (const c of cols) {
            const it = itensComResultado(c, e.ids)[0];
            if (it) return { ...e, estado: 'resultado', data: c.data, texto: `${textoValor(it)}${it.unidade ? ' ' + it.unidade : ''}` };
        }
        return { ...e, estado: 'pendente' };
    });
    return { id: reg.id, dia, local: reg.localNome || '', exames, total: exames.length, pendentes: exames.filter((x) => x.estado === 'pendente').length, semLigacao: exames.filter((x) => x.estado === 'sem-ligacao').length };
}

/** Pedidos de laboratório do mais recente para o mais antigo, cada um com a situação. */
export const situacaoDosPedidos = (pedidos = [], coletas = []) => pedidos.filter((r) => r.tipo !== 'imagem' && examesDoPedido(r).length).sort((a, b) => (b.emitida_em_ms || 0) - (a.emitida_em_ms || 0)).map((r) => situacaoDoPedido(r, coletas));

/** Último resultado (coleta mais recente) de um exame pedido: { data, texto, dias } ou null. `hoje` = AAAA-MM-DD. */
export function ultimoResultadoDoExame(e, coletas = [], hoje = fusoSP(Date.now())) {
    const ids = e.ids || idsDoExamePedido(e);
    if (!ids.length) return null;
    const cols = [...coletas].filter((c) => c.data).sort((a, b) => b.data.localeCompare(a.data));
    for (const c of cols) {
        const it = itensComResultado(c, ids)[0];
        if (it) return { data: c.data, texto: `${textoValor(it)}${it.unidade ? ' ' + it.unidade : ''}`, dias: Math.max(0, Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${c.data}T12:00:00Z`)) / 86400000)) };
    }
    return null;
}

/** Texto curto para o pedido novo: "último: 10,8 g/dL em 11/12/2026 (há 3 dias)". Aviso só informa. */
export function textoUltimoResultado(u) {
    if (!u) return '';
    const quando = u.dias === 0 ? 'hoje' : u.dias === 1 ? 'há 1 dia' : `há ${u.dias} dias`;
    return `último: ${u.texto} em ${dataBR(u.data)} (${quando})`;
}

/** Qual pedido pendente o laudo parece responder: o mais recente (emitido até a data da coleta) com mais exames em comum. `null` se nenhum. */
export function pedidoDoLaudo(coleta, pedidos = [], coletasSalvas = []) {
    if (!coleta?.data) return null;
    let melhor = null;
    for (const sit of situacaoDosPedidos(pedidos, coletasSalvas)) {
        if (sit.dia && sit.dia > coleta.data) continue;
        const ids = new Set((coleta.itens || []).map((i) => i.exameId).filter(Boolean));
        const comuns = sit.exames.filter((e) => e.ids.some((id) => ids.has(id)));
        if (comuns.length && (!melhor || comuns.length > melhor.comuns)) melhor = { dia: sit.dia, local: sit.local, comuns: comuns.length, total: sit.total };
    }
    return melhor;
}
