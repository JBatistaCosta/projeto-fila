// Estado do formulário "Nova coleta" da aba Resultados (funções puras, sem tela). Testes: resultadosForm.test.mjs.
// O formulário guarda o que foi DIGITADO (texto); `coletaDoForm` converte para a coleta normalizada (utils/resultadosLab.js).
import { acharExame, itemNovo, lerNumero, normalizarColeta, fmt } from './resultadosLab.js';
import { acharPainel } from '../data/paineisLab.js';
import { lerTextoResultados } from './resultadosTexto.js';

const itemForm = (exameId, nome = '') => {
    const ex = acharExame(exameId);
    return { exameId: ex ? ex.id : '', nome: ex ? ex.nome : nome, tipo: ex ? ex.tipo : 'livre', valorTxt: '', unidade: ex?.unidades[0] || '', unidades: ex ? ex.unidades : [], tempoH: '', refMin: '', refMax: '', refTexto: '', complemento: '', tuss: '' };
};

export const formVazio = (hoje) => ({ id: '', data: hoje, laboratorio: '', identificacao: '', observacao: '', origem: 'manual', itens: [] });

const numTxt = (n) => (n == null ? '' : String(n).replace('.', ','));

/** Formulário preenchido a partir de uma coleta já gravada (editar). */
export function formDeColeta(c) {
    return {
        id: c.id || '', data: c.data || '', laboratorio: c.laboratorio || '', identificacao: c.identificacao || '', observacao: c.observacao || '', origem: c.origem === 'texto' ? 'texto' : 'manual',
        itens: (c.itens || []).map((i) => ({
            ...itemForm(i.exameId, i.nome),
            nome: i.nome || itemForm(i.exameId).nome,
            valorTxt: i.valor != null ? `${i.sinal || ''}${numTxt(i.valor)}` : (i.texto || ''),
            unidade: i.unidade || '', tempoH: i.tempoH == null ? '' : numTxt(i.tempoH),
            refMin: numTxt(i.refMin), refMax: numTxt(i.refMax), refTexto: i.refTexto || '', complemento: i.complemento || '', tuss: i.tuss || '',
        })),
    };
}

/** Acrescenta um exame do catálogo (ou um exame livre pelo nome). Repetido: só repete se `permitirRepetir` (ex.: troponina em 2 horários). */
export function adicionarItem(form, { exameId = '', nome = '', tuss = '' }, permitirRepetir = false) {
    if (exameId && !permitirRepetir && form.itens.some((i) => i.exameId === exameId && i.tempoH === '')) return false;
    if (!exameId && tuss && !permitirRepetir && form.itens.some((i) => i.tuss === tuss && i.tempoH === '')) return false;
    const n = String(nome).trim();
    if (!exameId && !n) return false;
    const novo = itemForm(exameId, n);
    if (!exameId && tuss) novo.tuss = String(tuss);
    form.itens.push(novo);
    return true;
}

/** Acrescenta os exames de um painel que ainda não estão no formulário. Devolve quantos entraram. */
export function adicionarPainel(form, painelId) {
    const p = acharPainel(painelId);
    if (!p) return 0;
    let n = 0;
    for (const id of p.exames) if (adicionarItem(form, { exameId: id })) n++;
    return n;
}

export function removerItem(form, idx) { form.itens.splice(idx, 1); }

/** Converte o formulário em coleta normalizada (itens sem valor são descartados). */
export function coletaDoForm(form) {
    const itens = form.itens.map((i) => {
        const t = String(i.valorTxt || '').trim();
        const num = i.tipo === 'qual' || i.tipo === 'texto' ? null : lerNumero(t);
        return {
            exameId: i.exameId, nome: i.nome, unidade: i.unidade, tempoH: i.tempoH === '' ? null : lerNumero(i.tempoH)?.valor ?? null,
            valor: num ? num.valor : null, sinal: num ? num.sinal : '', texto: num ? '' : t, complemento: String(i.complemento || '').trim(), tuss: i.tuss || '',
            refMin: lerNumero(i.refMin)?.valor ?? null, refMax: lerNumero(i.refMax)?.valor ?? null, refTexto: i.refTexto,
            refFonte: (i.refMin !== '' || i.refMax !== '' || i.refTexto) ? 'laboratorio' : '',
        };
    });
    return normalizarColeta({ data: form.data, laboratorio: form.laboratorio, identificacao: form.identificacao, observacao: form.observacao, origem: form.origem, itens });
}

/** Item do formulário a partir de um item lido do texto (utils/resultadosTexto.js). */
export function itemDeLeitura(it) {
    const base = itemForm(it.exameId, it.nome);
    return {
        ...base, nome: it.nome || base.nome,
        valorTxt: it.valor != null ? `${it.sinal || ''}${numTxt(it.valor)}` : (it.texto || ''),
        unidade: it.unidade || '', tempoH: it.tempoH == null ? '' : numTxt(it.tempoH),
        refMin: numTxt(it.refMin), refMax: numTxt(it.refMax), refTexto: it.refTexto || '',
        assumida: !!it.unidadeAssumida, aviso: it.aviso || '',
    };
}

/** Põe os itens lidos no formulário: o mesmo exame (e mesmo tempo/unidade) é atualizado; os outros entram no fim. */
export function aplicarLeitura(form, itensLidos) {
    let novos = 0, atualizados = 0;
    const lista = [];
    for (const lido of itensLidos) {
        const it = itemDeLeitura(lido);
        const i = form.itens.findIndex((x) => (it.exameId ? x.exameId === it.exameId : x.nome === it.nome) && x.tempoH === it.tempoH && (!x.unidade || !it.unidade || x.unidade === it.unidade));
        if (i >= 0) { form.itens[i] = { ...form.itens[i], ...it, refMin: form.itens[i].refMin, refMax: form.itens[i].refMax, refTexto: form.itens[i].refTexto }; atualizados++; lista.push({ it, estado: 'atualizado' }); }
        else { form.itens.push(it); novos++; lista.push({ it, estado: 'novo' }); }
    }
    return { novos, atualizados, lista };
}

/**
 * Barra de digitação rápida dentro do formulário: lê o texto e põe os exames nos cartões.
 * Várias datas no texto não entram aqui (use "Importar texto"). Devolve { novos, atualizados, avisos, ignorados, bloqueado }.
 */
export function aplicarTextoNoForm(form, texto) {
    const r = lerTextoResultados(texto, { hoje: form.data || undefined });
    const datadas = r.coletas.filter((c) => c.data);
    if (new Set(datadas.map((c) => c.data)).size > 1) return { novos: 0, atualizados: 0, lidos: [], avisos: r.avisos, ignorados: r.ignorados, bloqueado: 'O texto tem mais de uma data de coleta. Use "Importar texto" na tela do paciente para criar uma coleta por data.' };
    const itens = r.coletas.flatMap((c) => c.itens);
    if (datadas.length === 1 && !form.itens.some((i) => i.valorTxt) && datadas[0].data !== form.data) form.data = datadas[0].data;
    const semDataForaDoForm = datadas.length === 1 && datadas[0].data !== form.data;
    const res = aplicarLeitura(form, semDataForaDoForm ? [] : itens);
    const obs = r.coletas.map((c) => c.observacao).filter(Boolean).join(' · ');
    if (obs && !form.observacao.includes(obs)) form.observacao = [form.observacao, obs].filter(Boolean).join(' · ');
    const lidos = res.lista.map(({ it, estado }) => ({ nome: it.nome, valor: it.valorTxt, unidade: it.unidade, estado, livre: it.tipo === 'livre' || !it.exameId, assumida: !!it.assumida }));
    return { ...res, lidos, avisos: r.avisos.filter((a) => !/não traz a data/.test(a)), ignorados: r.ignorados, bloqueado: semDataForaDoForm ? 'O texto traz outra data de coleta. Mude a data do formulário ou use "Importar texto".' : '' };
}

export { fmt, itemNovo };
