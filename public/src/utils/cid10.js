// src/utils/cid10.js
// Funções puras da busca de CID-10 (mesma lógica do formulário do prontuário, em main.js):
// normalização do termo, código com ponto automático, filtro por várias palavras e texto do CID.

/** "Pneumonia, não-especificada" → "pneumonianoespecificada" (sem acento, só letras e números). */
export const normalizeCid10Term = (str) => String(str ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Insere o ponto depois de letra+2 dígitos quando falta: "J100" → "J10.0", "A001" → "A00.1", "J18" → "J18". */
export function normalizeCidCodeInput(input) {
    const clean = String(input ?? '').toUpperCase().replace(/[^A-Z0-9.]/g, '');
    if (!clean.includes('.') && clean.length > 3 && /^[A-Z]\d\d\d/.test(clean)) return clean.substring(0, 3) + '.' + clean.substring(3);
    return clean;
}

/** Como interpretar o que foi digitado: código (J18, a00.1) ou palavras (pneumonia viral). */
export function parseCid10Term(term) {
    const trimmed = String(term ?? '').trim();
    const isCode = /^[a-zA-Z]\d/.test(trimmed);
    const words = trimmed.split(/\s+/).map(normalizeCid10Term).filter(Boolean);
    return { trimmed, isCode, words, codePrefix: isCode ? normalizeCidCodeInput(trimmed) : '' };
}

/** Com várias palavras, só fica quem tem TODAS (no código ou em alguma palavra do nome). Linhas: { code, name }. */
export function multiWordFilter(rows, words) {
    if (words.length <= 1) return rows;
    return rows.filter((r) => {
        const codeNorm = normalizeCid10Term(r.code || '');
        const nameWords = String(r.name || '').split(/\s+/).map(normalizeCid10Term).filter(Boolean);
        return words.every((w) => codeNorm.includes(w) || nameWords.some((nw) => nw.includes(w)));
    });
}

/** "E29.1 – Hipogonadismo testicular" (ou só o código, se não houver nome). */
export const formatCid = (cid) => (cid?.code ? [cid.code, cid.name].filter(Boolean).join(' – ') : '');
