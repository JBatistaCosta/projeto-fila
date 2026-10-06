// src/utils/catalogTextSearch.js
// Apoio à busca textual no catálogo global (sem Firestore, para poder testar).
//
// O Firestore só aceita UM `array-contains` por consulta. Para termos com várias palavras,
// consultamos pela palavra mais "rara" e filtramos o restante no cliente.

/** Minúsculas, sem acento, só letras e números (mesma normalização do ETL, palavra a palavra). */
export function normalizeToken(s) {
    return (s ?? '').toString().toLowerCase()
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]/g, '');
}

/**
 * Palavras do termo (≥3 caracteres) e ordem de consulta ao Firestore.
 * `search_terms` do catálogo guarda palavras do princípio ativo, da marca, do registro e dos EAN;
 * por isso palavras só com letras (e as mais longas, mais raras) vêm antes das que têm números.
 *
 * @param {string} term
 * @returns {{ words: string[], candidates: string[] }}
 */
export function planTextSearch(term) {
    const words = (term ?? '').toString().trim().split(/\s+/).map(normalizeToken).filter(w => w.length >= 3);
    const unique = [...new Set(words)];
    const rank = (w) => (/\d/.test(w) ? 1 : 0);
    const candidates = [...unique].sort((a, b) => rank(a) - rank(b) || b.length - a.length);
    return { words: unique, candidates };
}

/** Todas as palavras precisam aparecer em algum campo de texto do medicamento ou em `search_terms`. */
export function matchesAllWords(data = {}, words = []) {
    if (words.length === 0) return true;
    const substances = Array.isArray(data.substances_detailed) ? data.substances_detailed.map(s => s?.name) : [];
    const haystack = normalizeToken([
        data.name, data.trade_name, data.presentation, data.concentration, data.form,
        data.default_manufacturer, ...substances, ...(Array.isArray(data.search_terms) ? data.search_terms : []),
    ].filter(Boolean).join(' '));
    return words.every(w => haystack.includes(w));
}
