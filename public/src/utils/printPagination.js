// src/utils/printPagination.js
// Divide os itens de um documento da receita em folhas (funções puras).
//
// Regras:
//  1. Limite máximo de MEDICAMENTOS por folha (`maxMeds`): 9 no receituário comum, 3 nos especiais (com rodapé do comprador).
//     É um teto: a folha nunca passa dele, mesmo que sobre espaço.
//  2. Altura real: a folha também quebra quando o conteúdo não cabe (posologia longa, CID, vários itens...).
//     Quem sabe a altura é o navegador; esta função recebe `fits(itens)` e só pergunta "cabe?".
//  3. Observações acompanham o medicamento anterior e nunca ficam sozinhas em outra folha; observações no início vão com o
//     primeiro medicamento.
//  4. Um medicamento maior que uma folha inteira fica sozinho na sua folha (não há como dividir um item).

export const MAX_MEDS_COMUM = 9;
export const MAX_MEDS_ESPECIAL = 3;

/** Limite de medicamentos por folha conforme o layout (`'ESPECIAL'` ou comum). */
export const maxMedsPorFolha = (isSpecial) => (isSpecial ? MAX_MEDS_ESPECIAL : MAX_MEDS_COMUM);

/** Agrupa cada medicamento com as observações que vêm logo depois (e as do início com o primeiro). */
export function toBlocks(items = []) {
    const blocks = [];
    let leading = [];
    for (const item of items) {
        if (item?.isObs) {
            if (blocks.length) blocks[blocks.length - 1].push(item);
            else leading.push(item);
        } else {
            blocks.push([...leading, item]);
            leading = [];
        }
    }
    if (leading.length) blocks.push(leading);   // só observações: um bloco sem medicamento
    return blocks;
}

/**
 * @param {object[]} items   itens do documento (medicamentos e observações, `isObs`), na ordem
 * @param {{ maxMeds: number, fits?: (pageItems: object[]) => boolean }} opts
 *   `fits`: a folha com estes itens cabe na altura? Sem `fits` (sem navegador), só vale o limite de medicamentos.
 * @returns {object[][]} folhas (sempre pelo menos uma, possivelmente vazia)
 */
export function paginateItems(items = [], { maxMeds, fits = null } = {}) {
    const limit = Math.max(1, Math.floor(maxMeds) || 1);
    const pages = [];
    let cur = [];
    let curMeds = 0;
    for (const block of toBlocks(items)) {
        const meds = block.filter(i => !i.isObs).length;
        const tentative = [...cur, ...block];
        const overCount = curMeds + meds > limit;
        const overHeight = cur.length > 0 && fits ? !fits(tentative) : false;
        if (cur.length > 0 && (overCount || overHeight)) {
            pages.push(cur);
            cur = [...block];
            curMeds = meds;
        } else {
            cur = tentative;
            curMeds += meds;
        }
    }
    if (cur.length || !pages.length) pages.push(cur);
    return pages;
}
