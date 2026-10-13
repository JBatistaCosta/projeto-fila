// src/utils/controlledSubstances.js
// Lista da Portaria SVS/MS 344/98 (A1, B2, C1...) de um medicamento a partir do PRINCÍPIO ATIVO.
//
// Por que existe: a coluna "Tarja" da tabela CMED só diz "Tarja Vermelha/Preta"; ela não traz a lista da Portaria 344.
// Assim, sibutramina (B2) e trazodona (C1) chegavam como "Tarja Vermelha" = receituário simples.
// Este módulo é só um FALLBACK: se o catálogo já informa a lista (ex.: "B1"), o catálogo vale (ver resolveControlType).
//
// Fonte dos dados: public/src/data/portaria344.js (Anexo I da Portaria 344/98, RDC 999/2025). Funções puras.

import { PORTARIA_344 } from '../data/portaria344.js';

const STOP = new Set(['de', 'da', 'do', 'e', 'ou', 'a', 'o']);

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();

const tokensOf = (s) => norm(s).split(' ')
    .map(t => ({ sodico: 'sodio', potassico: 'potassio', calcico: 'calcio' }[t] || t))
    .filter(t => t && !STOP.has(t));

/** "Fluoximesterona ou fluoximetiltestosterona", "Canabidiol (CBD)" → um conjunto de tokens por nome. */
function aliasesOf(entry) {
    const out = [];
    const inParens = [...String(entry).matchAll(/\(([^)]*)\)/g)].map(m => m[1].replace(/^\s*-\s*/, ''));
    const main = String(entry).replace(/\([^)]*\)/g, ' ');
    for (const part of [main, ...inParens]) {
        for (const a of part.split(/\s+ou\s+/i)) {
            const t = tokensOf(a);
            if (t.length) out.push(t);
        }
    }
    return out;
}

// Mais restritiva primeiro: associação de duas substâncias de listas diferentes vale pela mais restrita
const PRIORIDADE = ['A1', 'A2', 'A3', 'B1', 'B2', 'C3', 'C2', 'C1', 'C5'];

/**
 * Regras do Adendo da Portaria 344 que mudam o tipo de receita da lista:
 *  - A2 (codeína, tramadol, nalbufina...): preparações até a dose limite do Adendo (100 mg/unidade; nalbufina 10 mg)
 *    são Receita de Controle Especial → C1. Acima disso valeria A2 (raro: o sistema usa C1 e `LISTA_NOTAS` avisa).
 */
const LISTA_EFETIVA = { A2: 'C1' };

/** Substâncias cuja regra depende de dose/forma e que o médico deve conferir. */
export const LISTA_NOTAS = {
    A2: 'Preparações até 100 mg/unidade (nalbufina até 10 mg) são Receita de Controle Especial (Adendo da Lista A2); doses maiores exigem Notificação A.',
};

/**
 * Formas de uso tópico/oftálmico/otológico: os Adendos das listas C1 (tetracaína, benzidamina), C2 e C5 dão tratamento próprio
 * (em geral venda sem retenção). Nesses casos NÃO se aplica o fallback e vale o que o catálogo disser.
 */
const TOPICO = /\b(topic|cutane|dermat|creme|pomada|gel|locao|shampoo|colirio|oftalm|otolog|otic|bucal|colutorio|pasta)/;

// Exceções nominais dos Adendos da C1: loperamida (venda sob prescrição SEM retenção), benzidamina (quase todas as formas
// excluídas do controle) e tetracaína (regra por forma). Ficam fora do fallback: vale o que o catálogo disser.
const EXCECOES = new Set(['loperamida', 'benzidamina', 'tetracaina']);

const INDEX = (() => {
    const idx = [];   // { tokens: string[], lista }
    for (const [lista, nomes] of Object.entries(PORTARIA_344.listas)) {
        if (!PRIORIDADE.includes(lista)) continue;
        for (const nome of nomes) for (const tokens of aliasesOf(nome)) idx.push({ tokens, lista });
    }
    return idx;
})();

/** Nomes de princípio ativo que o medicamento pode trazer, de qualquer catálogo (global, favorito, local). */
function substanceNames(med) {
    const names = [med.name, med.generic_name, med.generic];
    if (Array.isArray(med.substances_detailed)) names.push(...med.substances_detailed.map(s => s?.name));
    if (Array.isArray(med.ingredients)) names.push(...med.ingredients.map(i => i?.name));
    return names.filter(n => typeof n === 'string' && n.trim());
}

/**
 * Lista da Portaria 344 (A1..C5) de um princípio ativo, ou '' se ele não consta.
 * Sais e hidratos não atrapalham: "Cloridrato de Sibutramina Monoidratado" casa com "Sibutramina" (palavra inteira).
 * Várias substâncias na mesma string ("A + B"): vale a lista mais restritiva.
 *
 * @param {string} nome
 * @returns {string}
 */
export function listaDaSubstancia(nome) {
    const q = new Set(tokensOf(nome));
    if (!q.size) return '';
    let achada = '';
    for (const { tokens, lista } of INDEX) {
        if (!tokens.every(t => q.has(t))) continue;
        if (!achada || PRIORIDADE.indexOf(lista) < PRIORIDADE.indexOf(achada)) achada = lista;
    }
    return achada;
}

/**
 * Lista da Portaria 344 do medicamento pelo princípio ativo (`name`, `substances_detailed`, `ingredients`).
 * '' quando nenhuma substância consta nas listas, quando a forma é tópica/oftálmica (regras próprias do Adendo)
 * ou quando é exceção nominal (loperamida, benzidamina, tetracaína).
 *
 * @param {{ name?: string, form?: string, presentation?: string, substances_detailed?: Array, ingredients?: Array }} med
 * @returns {string} 'A1'|'A3'|'B1'|'B2'|'C1'|'C2'|'C3'|'C5' ou ''
 */
export function findControlledList(med) {
    if (!med) return '';
    const names = substanceNames(med);
    if (!names.length) return '';
    if (TOPICO.test(norm(`${med.form || ''} ${med.presentation || ''}`))) return '';

    let achada = '';
    for (const n of names) {
        // exceção nominal (loperamida, benzidamina, tetracaína): essa substância não conta
        if (tokensOf(n).some(t => EXCECOES.has(t))) continue;
        const l = listaDaSubstancia(n);
        if (l && (!achada || PRIORIDADE.indexOf(l) < PRIORIDADE.indexOf(achada))) achada = l;
    }
    return LISTA_EFETIVA[achada] || achada;
}

/** Versão da fonte (para documentar na tela/relatórios): `{ norma, data }`. */
export const FONTE_PORTARIA_344 = { norma: PORTARIA_344.norma, data: PORTARIA_344.data };
