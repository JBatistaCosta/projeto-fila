'use strict';
/**
 * Sódio (Na⁺) e potássio (K⁺) do SAL de fármacos INJETÁVEIS (ex.: ceftriaxona sódica), por grama da BASE, que é
 * a dose que a apresentação informa ("ceftriaxona sódica equivalente a 1 g de ceftriaxona").
 * mEq/g = nº de Na/K na fórmula do sal × 1000 / massa molar da base. Massas da base: PubChem (conferir com a bula).
 * Função pura; não lê nem grava nada. Só injetáveis (comprimidos não têm impacto clínico por sódio do sal).
 */

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** chave = 1ª palavra do nome (sem acento). papel: 'inibidor' fica com a menor dose nas associações. */
const SAIS = {
    ceftriaxona:      { nome: 'Ceftriaxona', ion: 'Na', n: 2, massa_base: 554.6 },
    ampicilina:       { nome: 'Ampicilina', ion: 'Na', n: 1, massa_base: 349.4 },
    sulbactam:        { nome: 'Sulbactam', ion: 'Na', n: 1, massa_base: 233.24, papel: 'inibidor' },
    amoxicilina:      { nome: 'Amoxicilina', ion: 'Na', n: 1, massa_base: 365.4 },
    clavulanato:      { nome: 'Ácido clavulânico', ion: 'K', n: 1, massa_base: 199.16, papel: 'inibidor' },
    piperacilina:     { nome: 'Piperacilina', ion: 'Na', n: 1, massa_base: 517.6 },
    tazobactam:       { nome: 'Tazobactam', ion: 'Na', n: 1, massa_base: 300.29, papel: 'inibidor' },
    cefazolina:       { nome: 'Cefazolina', ion: 'Na', n: 1, massa_base: 454.5 },
    cefalotina:       { nome: 'Cefalotina', ion: 'Na', n: 1, massa_base: 396.4 },
    cefoxitina:       { nome: 'Cefoxitina', ion: 'Na', n: 1, massa_base: 427.5 },
    benzilpenicilina: { nome: 'Benzilpenicilina', ion: 'K', n: 1, massa_base: 334.4 },
    oxacilina:        { nome: 'Oxacilina', ion: 'Na', n: 1, massa_base: 401.4 },
    pantoprazol:      { nome: 'Pantoprazol', ion: 'Na', n: 1, massa_base: 383.4 },
    esomeprazol:      { nome: 'Esomeprazol', ion: 'Na', n: 1, massa_base: 345.4 },
    fenitoina:        { nome: 'Fenitoína', ion: 'Na', n: 1, massa_base: 252.27 },
    aciclovir:        { nome: 'Aciclovir', ion: 'Na', n: 1, massa_base: 225.2 },
    ganciclovir:      { nome: 'Ganciclovir', ion: 'Na', n: 1, massa_base: 255.23 },
};

/** Associações aceitas (a ordem de dose distingue o antibiótico do inibidor). */
const ASSOCIACOES = [['ampicilina', 'sulbactam'], ['amoxicilina', 'clavulanato'], ['piperacilina', 'tazobactam']];

/** Palavras que só descrevem o sal ou a hidratação (ceftriaxona dissódica hemieptaidratada). */
const PALAVRA_DE_SAL = /^(?:sodic[ao]|dissodic[ao]|potassic[ao]|sodio|potassio|de|[a-z-]*idratad[ao]s?|anidr[ao]s?|sal)$/;

/** mEq por grama da base (arredondado em 2 casas). */
function mEqPorGramaBase(s) {
    return Math.round((s.n * 1000 / s.massa_base) * 100) / 100;
}

/** Nome da CMED → chave da tabela ou null. Aceita só sal/hidratação depois do nome (rejeita benzatina, procaína...). */
function chaveDoNome(nome) {
    let ws = semAcento(nome).split(' ').filter(Boolean);
    if (ws[0] === 'acido' && ws[1] === 'clavulanico') ws = ['clavulanato', ...ws.slice(2)];
    if (ws[0] === 'penicilina' && ws[1] === 'g') ws = ['benzilpenicilina', ...ws.slice(2)];
    const chave = ws[0];
    if (!SAIS[chave]) return null;
    return ws.slice(1).every((w) => PALAVRA_DE_SAL.test(w)) ? chave : null;
}

/** "1g", "500mg", "1000mcg" → gramas; por mL ("50mg/mL") × volume; UI e outros → null. */
function doseEmGramas(texto, volumeMl) {
    const m = /^(\d+(?:[.,]\d+)?)\s*(g|mg|mcg)(?:\/(mL))?$/i.exec(String(texto ?? '').trim());
    if (!m) return null;
    const n = parseFloat(m[1].replace(',', '.'));
    const g = m[2].toLowerCase() === 'g' ? n : m[2].toLowerCase() === 'mg' ? n / 1000 : n / 1e6;
    if (!(g > 0)) return null;
    if (m[3]) return volumeMl ? g * volumeMl : null;
    return g;
}

const volumeEmMl = (t) => {
    const m = /^(\d+(?:[.,]\d+)?)\s*(mL|L)$/i.exec(String(t ?? '').trim());
    if (!m) return null;
    const n = parseFloat(m[1].replace(',', '.'));
    return n > 0 ? (m[2].toLowerCase() === 'l' ? n * 1000 : n) : null;
};

/** Injetável: apresentação com "Inj", "Pó Liof" ou "Pó p/ Sol". */
const ehInjetavel = (apresentacao) => /\binj\b|\bpo liof|\bpo p\/\s*sol/.test(semAcento(apresentacao));

const arredonda = (n, c = 2) => Math.round(n * 10 ** c) / 10 ** c;

/**
 * @param {object} cmed documento do item na versão CMED (presentation, substances_detailed, concentration_list, unit_volume)
 * @returns {null|{itens:Array<{nome:string,ion:string,dose_g:number,mEq_por_g:number,mEq_embalagem:number}>, total:object, base:string}}
 */
function calcularSaisFarmaco(cmed) {
    if (!ehInjetavel(cmed?.presentation)) return null;
    const subs = Array.isArray(cmed?.substances_detailed) ? cmed.substances_detailed : [];
    const lista = Array.isArray(cmed?.concentration_list) ? cmed.concentration_list : [];
    if (!subs.length || subs.length !== lista.length) return null;
    const chaves = subs.map((x) => chaveDoNome(x?.name));
    if (chaves.some((c) => !c) || new Set(chaves).size !== chaves.length) return null;
    const vol = volumeEmMl(cmed.unit_volume);
    const doses = lista.map((c) => doseEmGramas(c, vol));
    if (doses.some((d) => d === null)) return null;

    let pares;
    if (chaves.length === 1) pares = [[chaves[0], doses[0]]];
    else {
        const conjunto = [...chaves].sort().join('|');
        const assoc = ASSOCIACOES.find((a) => [...a].sort().join('|') === conjunto);
        if (!assoc) return null;
        // a ordem das concentrações na CMED pode estar trocada: o antibiótico tem sempre a maior dose
        const [maior, menor] = [...doses].sort((a, b) => b - a);
        if (maior === menor) return null;
        pares = [[assoc[0], maior], [assoc[1], menor]];
    }
    const itens = pares.map(([chave, dose]) => {
        const s = SAIS[chave];
        const exato = (dose * s.n * 1000) / s.massa_base; // sem arredondar o mEq/g antes de multiplicar
        return { nome: s.nome, ion: s.ion, dose_g: arredonda(dose, 4), mEq_por_g: mEqPorGramaBase(s), mEq_embalagem: arredonda(exato), _exato: exato };
    });
    const soma = {};
    for (const i of itens) soma[i.ion] = (soma[i.ion] || 0) + i._exato;
    const total = Object.fromEntries(Object.entries(soma).map(([k, v]) => [k, arredonda(v)]));
    for (const i of itens) delete i._exato;
    return { itens, total, base: 'por_grama_da_base' };
}

module.exports = { SAIS, ASSOCIACOES, mEqPorGramaBase, chaveDoNome, doseEmGramas, ehInjetavel, calcularSaisFarmaco };
