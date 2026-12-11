// Estado do formulário "Nova coleta" da aba Resultados (funções puras, sem tela). Testes: resultadosForm.test.mjs.
// O formulário guarda o que foi DIGITADO (texto); `coletaDoForm` converte para a coleta normalizada (utils/resultadosLab.js).
import { acharExame, itemNovo, lerNumero, normalizarColeta, fmt } from './resultadosLab.js';
import { acharPainel } from '../data/paineisLab.js';

const itemForm = (exameId, nome = '') => {
    const ex = acharExame(exameId);
    return { exameId: ex ? ex.id : '', nome: ex ? ex.nome : nome, tipo: ex ? ex.tipo : 'livre', valorTxt: '', unidade: ex?.unidades[0] || '', unidades: ex ? ex.unidades : [], tempoH: '', refMin: '', refMax: '', refTexto: '' };
};

export const formVazio = (hoje) => ({ id: '', data: hoje, laboratorio: '', observacao: '', origem: 'manual', itens: [] });

const numTxt = (n) => (n == null ? '' : String(n).replace('.', ','));

/** Formulário preenchido a partir de uma coleta já gravada (editar). */
export function formDeColeta(c) {
    return {
        id: c.id || '', data: c.data || '', laboratorio: c.laboratorio || '', observacao: c.observacao || '', origem: c.origem === 'texto' ? 'texto' : 'manual',
        itens: (c.itens || []).map((i) => ({
            ...itemForm(i.exameId, i.nome),
            nome: i.nome || itemForm(i.exameId).nome,
            valorTxt: i.valor != null ? `${i.sinal || ''}${numTxt(i.valor)}` : (i.texto || ''),
            unidade: i.unidade || '', tempoH: i.tempoH == null ? '' : numTxt(i.tempoH),
            refMin: numTxt(i.refMin), refMax: numTxt(i.refMax), refTexto: i.refTexto || '',
        })),
    };
}

/** Acrescenta um exame do catálogo (ou um exame livre pelo nome). Repetido: só repete se `permitirRepetir` (ex.: troponina em 2 horários). */
export function adicionarItem(form, { exameId = '', nome = '' }, permitirRepetir = false) {
    if (exameId && !permitirRepetir && form.itens.some((i) => i.exameId === exameId && i.tempoH === '')) return false;
    const n = String(nome).trim();
    if (!exameId && !n) return false;
    form.itens.push(itemForm(exameId, n));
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
            valor: num ? num.valor : null, sinal: num ? num.sinal : '', texto: num ? '' : t,
            refMin: lerNumero(i.refMin)?.valor ?? null, refMax: lerNumero(i.refMax)?.valor ?? null, refTexto: i.refTexto,
            refFonte: (i.refMin !== '' || i.refMax !== '' || i.refTexto) ? 'laboratorio' : '',
        };
    });
    return normalizarColeta({ data: form.data, laboratorio: form.laboratorio, observacao: form.observacao, origem: form.origem, itens });
}

export { fmt, itemNovo };
