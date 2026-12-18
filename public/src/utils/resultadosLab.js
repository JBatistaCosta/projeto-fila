// Resultados laboratoriais do paciente: coletas (data + itens), referência, alerta informativo e tabela de evolução.
// Funções puras (sem Firebase nem tela); testes em resultadosLab.test.mjs. Docs: docs/resultados-laboratoriais-plano.md.
// Regras: a referência do laboratório vence a interna; nenhum valor de referência é inventado; o alerta só informa (nunca conduta).
import { EXAMES_RESULTADO, acharExame } from '../data/examesResultado.js';
import { PAINEIS, acharPainel } from '../data/paineisLab.js';
import { REFERENCIAS_INTERNAS } from '../data/referenciasLab.js';
import { normalizar } from './buscaExames.js';

export const ESTADOS = { abaixo: 'abaixo da referência', acima: 'acima da referência', dentro: 'dentro da referência', indeterminado: 'sem como comparar com a referência', sem_ref: 'sem referência', qualitativo: '' };

/** "1.234,5" → 1234.5; "<0,1" → {valor:0.1, sinal:'<'}; texto que não é número → null. */
export function lerNumero(txt) {
    let t = String(txt ?? '').trim().replace(/\s+/g, '');
    if (!t) return null;
    let sinal = '';
    const m = t.match(/^(<=|>=|<|>)/);
    if (m) { sinal = m[1] === '<=' ? '<' : m[1] === '>=' ? '>' : m[1]; t = t.slice(m[1].length); }
    if (!/^[+-]?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$|^[+-]?\d+(\.\d+)?$/.test(t)) return null;
    // ponto como milhar só quando seguido de exatamente 3 dígitos e há vários grupos; "12.5" (sem vírgula) vale como decimal
    let n;
    if (t.includes(',')) n = Number(t.replace(/\./g, '').replace(',', '.'));
    else if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(t)) n = Number(t.replace(/\./g, ''));
    else n = Number(t);
    return Number.isFinite(n) ? { valor: n, sinal } : null;
}

const numOuNull = (v) => { if (v === '' || v == null) return null; const n = typeof v === 'number' ? v : (lerNumero(v)?.valor ?? null); return Number.isFinite(n) ? n : null; };
const textoCurto = (v, max = 120) => String(v ?? '').trim().slice(0, max);

/** Item de uma coleta, só com os campos conhecidos (sem undefined, para o Firestore). */
export function normalizarItem(it = {}) {
    const ex = acharExame(it.exameId);
    const sinal = it.sinal === '<' || it.sinal === '>' ? it.sinal : '';
    return {
        exameId: ex ? ex.id : '',
        nome: textoCurto(it.nome || ex?.nome || '', 80),
        valor: numOuNull(it.valor),
        sinal,
        texto: textoCurto(it.texto, 120),
        complemento: textoCurto(it.complemento, 200),
        tuss: /^\d{8}$/.test(String(it.tuss || '')) ? String(it.tuss) : '',
        unidade: textoCurto(it.unidade, 24),
        tempoH: it.tempoH === '' || it.tempoH == null ? null : (Number.isFinite(Number(it.tempoH)) ? Number(it.tempoH) : null),
        refMin: numOuNull(it.refMin),
        refMax: numOuNull(it.refMax),
        refTexto: textoCurto(it.refTexto, 80),
        refFonte: it.refFonte === 'laboratorio' || it.refFonte === 'interna' ? it.refFonte : '',
    };
}

export const itemVazio = (it) => it.valor == null && !it.texto;

/** Coleta normalizada. Itens sem valor nem texto são descartados. */
export function normalizarColeta(c = {}) {
    return {
        data: /^\d{4}-\d{2}-\d{2}$/.test(String(c.data || '')) ? c.data : '',
        laboratorio: textoCurto(c.laboratorio, 80),
        identificacao: textoCurto(c.identificacao, 60),
        observacao: textoCurto(c.observacao, 600),
        origem: c.origem === 'texto' ? 'texto' : 'manual',
        itens: (Array.isArray(c.itens) ? c.itens : []).map(normalizarItem).filter((i) => !itemVazio(i) && i.nome),
    };
}

/** Lista de erros (vazia = pode salvar). Não confere faixa clínica: só forma. */
export function validarColeta(c, hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })) {
    const erros = [];
    if (!c.data) erros.push('Informe a data da coleta.');
    else if (c.data > hoje) erros.push('A data da coleta não pode ser futura.');
    if (!c.itens.length) erros.push('Preencha ao menos um resultado.');
    c.itens.forEach((i) => {
        if (i.refMin != null && i.refMax != null && i.refMin > i.refMax) erros.push(`${i.nome}: a referência mínima é maior que a máxima.`);
        const ex = acharExame(i.exameId);
        if (ex?.tipo === 'num' && i.valor == null && i.texto && !ACEITA_TEXTO.has(ex.id)) erros.push(`${i.nome}: este exame pede um número.`);
    });
    return erros;
}

/** Exames numéricos em que um texto também é resultado válido (ex.: urina com "incontáveis"). */
export const ACEITA_TEXTO = new Set(['urina-leuco', 'urina-hemacias']);

// ----- Busca de exames e painéis -----
const dedupe = (a) => [...new Set(a)];
/** Busca por nome, sigla ou grupo; sigla exata vem primeiro. */
export function buscarExamesResultado(termo, limite = 12, lista = EXAMES_RESULTADO) {
    const t = normalizar(termo).trim();
    if (!t) return [];
    const pts = lista.map((e) => {
        const nome = normalizar(e.nome), siglas = e.siglas.map(normalizar);
        let p = 0;
        if (siglas.includes(t)) p = 100;
        else if (siglas.some((s) => s.startsWith(t))) p = 80;
        else if (nome.startsWith(t)) p = 70;
        else if (nome.includes(t)) p = 50;
        else if (siglas.some((s) => s.includes(t))) p = 40;
        else if (normalizar(e.grupo).includes(t)) p = 10;
        return { e, p };
    }).filter((x) => x.p > 0);
    return pts.sort((a, b) => b.p - a.p || a.e.nome.localeCompare(b.e.nome, 'pt-BR')).slice(0, limite).map((x) => x.e);
}

/** Itens vazios (só nome, unidade sugerida) de um painel, na ordem do painel. */
export function itensDoPainel(painelId) {
    const p = acharPainel(painelId);
    if (!p) return [];
    return p.exames.map((id) => acharExame(id)).filter(Boolean).map((e) => itemNovo(e.id));
}

/** Item em branco de um exame do catálogo (unidade sugerida = a primeira). */
export function itemNovo(exameId) {
    const e = acharExame(exameId);
    return normalizarItem({ exameId, nome: e?.nome || '', unidade: e?.unidades[0] || '' });
}

// ----- Referência e alerta -----
/** Idade completa entre o nascimento (AAAA-MM-DD) e a data de referência: anos, meses, dias e total de dias. `null` se faltar data ou o nascimento for depois. */
export function idadeCompleta(nasc, ref) {
    const ok = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t || '');
    if (!ok(nasc) || !ok(ref)) return null;
    const [y, m, d] = nasc.split('-').map(Number), [ry, rm, rd] = ref.split('-').map(Number);
    // meses inteiros completos (aniversário de mês cai no último dia do mês quando ele não existe) e os dias que sobram
    const noMes = (k) => { const t = y * 12 + (m - 1) + k, ano = Math.floor(t / 12), mes = t % 12; return Date.UTC(ano, mes, Math.min(d, new Date(ano, mes + 1, 0).getDate())); };
    const alvo = Date.UTC(ry, rm - 1, rd);
    let tm = (ry - y) * 12 + (rm - m);
    while (tm > 0 && noMes(tm) > alvo) tm -= 1;
    if (tm < 0 || (tm === 0 && noMes(0) > alvo)) return null;
    const anos = Math.floor(tm / 12), meses = tm % 12, dias = Math.round((alvo - noMes(tm)) / 86400000);
    const totalDias = Math.round((Date.UTC(ry, rm - 1, rd) - Date.UTC(y, m - 1, d)) / 86400000);
    return { anos, meses, dias, totalDias };
}

/** "2 anos, 3 meses e 5 dias" (partes zeradas saem; recém-nascido: "0 dias"). */
export function textoIdadeCompleta(nasc, ref) {
    const i = idadeCompleta(nasc, ref);
    if (!i) return '';
    const un = (n, s, p) => `${n} ${n === 1 ? s : p}`;
    const partes = [i.anos && un(i.anos, 'ano', 'anos'), i.meses && un(i.meses, 'mês', 'meses'), i.dias && un(i.dias, 'dia', 'dias')].filter(Boolean);
    if (!partes.length) return '0 dias';
    return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}

const idadeEmAnos = (nasc, ref) => idadeCompleta(nasc, ref)?.anos ?? null;

/** Linha serve se for revisada (ou "a conferir" com o modo de teste ligado). */
const linhaUsavel = (r, incluirAConferir) => r.status === 'revisado' || (incluirAConferir && r.status === 'a_conferir');

/** Referência interna que serve ao exame/unidade/sexo/idade (a primeira linha que casa); `null` se não houver.
 *  Linha com faixa de idade só casa quando a idade é conhecida (sem nascimento, não chuta a faixa). */
export function referenciaInterna(exameId, unidade, { sexo = '', idadeAnos = null, idadeDias = null, incluirAConferir = false } = {}, tabela = REFERENCIAS_INTERNAS) {
    // faixa em dias (recém-nascido e lactente) só casa com idade em dias conhecida; faixa em anos, como antes
    const faixaDias = (r) => r.idadeMinDias != null || r.idadeMaxDias != null;
    return tabela.find((r) => r.exameId === exameId && r.unidade === unidade && linhaUsavel(r, incluirAConferir)
        && (!r.sexo || r.sexo === sexo)
        && (faixaDias(r) ? (idadeDias != null && (r.idadeMinDias == null || idadeDias >= r.idadeMinDias) && (r.idadeMaxDias == null || idadeDias <= r.idadeMaxDias)) : idadeAnos == null ? (r.idadeMinAnos == null && r.idadeMaxAnos == null) : ((r.idadeMinAnos == null || idadeAnos >= r.idadeMinAnos) && (r.idadeMaxAnos == null || idadeAnos <= r.idadeMaxAnos)))) || null;
}

/** Referência usada para um item: a do laboratório (se o item trouxe) senão a interna. */
export function referenciaDoItem(item, { sexo = '', nascimento = '', dataColeta = '', incluirAConferir = false, tabela = REFERENCIAS_INTERNAS } = {}) {
    if (item.refMin != null || item.refMax != null || item.refTexto) return { min: item.refMin, max: item.refMax, texto: item.refTexto, fonte: 'laboratorio' };
    const r = referenciaInterna(item.exameId, item.unidade, { sexo, idadeAnos: dataColeta ? idadeEmAnos(nascimento, dataColeta) : null, idadeDias: dataColeta ? idadeCompleta(nascimento, dataColeta)?.totalDias ?? null : null, incluirAConferir }, tabela);
    return r ? { min: r.min ?? null, max: r.max ?? null, texto: '', fonte: 'interna', aConferir: r.status !== 'revisado' } : null;
}

/** Confere a tabela de referências internas: campos, faixa, fonte conhecida e trecho. Devolve a lista de problemas. */
export function validarReferencias(tabela = REFERENCIAS_INTERNAS, fontes = {}) {
    const erros = [];
    tabela.forEach((r, i) => {
        const rot = `#${i + 1} ${r.exameId}`;
        const ex = acharExame(r.exameId);
        if (!ex) erros.push(`${rot}: exame fora do catálogo`);
        else if (!ex.unidades.includes(r.unidade)) erros.push(`${rot}: unidade "${r.unidade}" não é do exame`);
        if (r.min == null && r.max == null) erros.push(`${rot}: sem mínimo nem máximo`);
        if (r.min != null && r.max != null && r.min > r.max) erros.push(`${rot}: mínimo maior que o máximo`);
        if (r.sexo && !['Masculino', 'Feminino'].includes(r.sexo)) erros.push(`${rot}: sexo inválido`);
        if (r.idadeMinAnos != null && r.idadeMaxAnos != null && r.idadeMinAnos > r.idadeMaxAnos) erros.push(`${rot}: faixa de idade invertida`);
        if (r.idadeMinDias != null && r.idadeMaxDias != null && r.idadeMinDias > r.idadeMaxDias) erros.push(`${rot}: faixa de idade em dias invertida`);
        if (!fontes[r.fonteId]) erros.push(`${rot}: fonte "${r.fonteId}" não cadastrada`);
        if (!r.trecho) erros.push(`${rot}: sem trecho da fonte`);
        if (!['referencia', 'limite'].includes(r.tipo)) erros.push(`${rot}: tipo inválido`);
        if (!['a_conferir', 'revisado'].includes(r.status)) erros.push(`${rot}: status inválido`);
    });
    return erros;
}

/** 'abaixo' | 'acima' | 'dentro' | 'indeterminado' | 'sem_ref' | 'qualitativo'. Só informa. */
export function classificar(item, ref) {
    if (item.valor == null) return 'qualitativo';
    if (!ref || (ref.min == null && ref.max == null)) return 'sem_ref';
    const v = item.valor;
    if (item.sinal === '<') { if (ref.min != null && v <= ref.min) return 'abaixo'; return ref.max != null && v <= ref.max && (ref.min == null || ref.min <= 0) ? 'dentro' : 'indeterminado'; }
    if (item.sinal === '>') { if (ref.max != null && v >= ref.max) return 'acima'; return 'indeterminado'; }
    if (ref.min != null && v < ref.min) return 'abaixo';
    if (ref.max != null && v > ref.max) return 'acima';
    return 'dentro';
}

export const textoReferencia = (ref) => {
    if (!ref) return '';
    if (ref.texto) return ref.texto;
    if (ref.min != null && ref.max != null) return `${fmt(ref.min)} a ${fmt(ref.max)}`;
    if (ref.min != null) return `≥ ${fmt(ref.min)}`;
    if (ref.max != null) return `≤ ${fmt(ref.max)}`;
    return '';
};

export const fmt = (n) => (n == null ? '' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 }));
export const textoValor = (it) => (it.valor != null ? `${it.sinal || ''}${fmt(it.valor)}` : it.texto);
export const dataBR = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : '');

// ----- Tabela de evolução -----
/**
 * Uma linha por exame (+ unidade, pois a mesma sigla pode vir em unidades diferentes) e uma coluna por data de coleta (mais antiga → mais recente).
 * Duas coletas no mesmo dia viram colunas separadas (ordem de criação). Exame com tempo (0 h, 3 h...) vira linha própria "Nome (3 h)".
 */
export function montarTabela(coletas, paciente = {}) {
    const cols = [...coletas].sort((a, b) => (a.data || '').localeCompare(b.data || '') || (a.criado_em_ms || 0) - (b.criado_em_ms || 0));
    const linhas = new Map();
    cols.forEach((c, ci) => (c.itens || []).forEach((raw) => {
        const it = normalizarItem(raw);
        const nome = it.tempoH != null ? `${it.nome} (${fmt(it.tempoH)} h)` : it.nome;
        const chave = `${it.exameId || it.nome}|${it.tempoH ?? ''}|${it.unidade}`;
        if (!linhas.has(chave)) linhas.set(chave, { chave, exameId: it.exameId, nome, unidade: it.unidade, ordem: ordemDoExame(it.exameId), grupo: EXAMES_RESULTADO.find((e) => e.id === it.exameId)?.grupo || '', celulas: new Array(cols.length).fill(null) });
        const ref = referenciaDoItem(it, { ...paciente, dataColeta: c.data });
        linhas.get(chave).celulas[ci] = { valor: it.valor, sinal: it.sinal, texto: textoValor(it), complemento: it.complemento || '', estado: classificar(it, ref), refTexto: textoReferencia(ref), refFonte: ref?.fonte || '', coletaId: c.id || '' };
    }));
    const lista = [...linhas.values()].sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'));
    return { datas: cols.map((c) => c.data), coletas: cols, linhas: lista };
}

const ordemDoExame = (id) => { const i = EXAMES_RESULTADO.findIndex((e) => e.id === id); return i < 0 ? 9999 : i; };

/** Pontos numéricos de uma linha da tabela para o gráfico (ignora qualitativos e sinais < >). */
export function pontosDaLinha(tabela, linha) {
    const pontos = [];
    linha.celulas.forEach((c, i) => { if (c && c.valor != null && !c.sinal) pontos.push({ data: tabela.datas[i], valor: c.valor, estado: c.estado }); });
    return pontos;
}

/** Faixa de referência para o gráfico: a da coleta mais recente que tem referência numérica. */
export function faixaDaLinha(tabela, linha, paciente = {}) {
    for (let i = linha.celulas.length - 1; i >= 0; i--) {
        const it = (tabela.coletas[i].itens || []).map(normalizarItem).find((x) => (x.exameId || x.nome) === (linha.exameId || linha.nome.replace(/ \(.*\)$/, '')) && x.unidade === linha.unidade);
        if (!it) continue;
        const ref = referenciaDoItem(it, { ...paciente, dataColeta: tabela.coletas[i].data });
        if (ref && (ref.min != null || ref.max != null)) return { min: ref.min, max: ref.max, fonte: ref.fonte };
    }
    return null;
}

/** Texto para prontuário de uma coleta (lista simples). */
export function textoColeta(c, paciente = {}) {
    const linhas = (c.itens || []).map(normalizarItem).map((it) => {
        const ref = referenciaDoItem(it, { ...paciente, dataColeta: c.data });
        const est = classificar(it, ref);
        const rt = textoReferencia(ref);
        return `${it.nome}${it.tempoH != null ? ` (${fmt(it.tempoH)} h)` : ''}: ${textoValor(it)}${it.complemento ? ` (${it.complemento})` : ''}${it.unidade ? ' ' + it.unidade : ''}${rt ? ` (ref. ${rt}${ref.fonte === 'interna' ? ', interna' : ''})` : ''}${ESTADOS[est] && (est === 'abaixo' || est === 'acima') ? ` — ${ESTADOS[est]}` : ''}`;
    });
    return [`Resultados de exames — coleta em ${dataBR(c.data)}${c.laboratorio ? ` (${c.laboratorio})` : ''}${c.identificacao ? ` — ID da coleta: ${c.identificacao}` : ''}`, ...linhas, ...(c.observacao ? [`Obs.: ${c.observacao}`] : [])].join('\n');
}

export { EXAMES_RESULTADO, PAINEIS, acharExame, acharPainel, dedupe };
