// src/utils/genericSearch.js
// Busca por princípio ativo / associação usando o catálogo interno (`active_catalog`): funções puras.
// Dado o texto digitado, acha a ficha do catálogo e agrupa os produtos do catálogo global em apresentações distintas
// (concentração + forma + volume), como numa busca por genérico.

import { normalizeText } from './medFuzzy.js';

/** Mesma regra de functions/catalogoAtivos.js (slug): minúsculas, sem acento, `_` entre palavras. */
export const slug = (t) => normalizeText(t).replace(/ /g, '_');

const MIN_TERM = 3;

/**
 * Fichas do catálogo que casam com o que foi digitado (todas as palavras aparecem no nome), as melhores primeiro:
 * nome igual > começa com o texto > contém; empate: ativo antes de associação, nome mais curto antes.
 * @param {string} term
 * @param {Array<{id:string, kind:'ativo'|'associacao', nome:string, membros?:string[]}>} catalog
 * @param {number} [max]
 */
export function matchCatalog(term, catalog, max = 2) {
    const q = normalizeText(term);
    if (q.length < MIN_TERM || /^\d+$/.test(q)) return [];
    const words = q.split(' ');
    const scored = [];
    for (const e of catalog || []) {
        const n = normalizeText(e.nome);
        if (!words.every((w) => n.includes(w))) continue;
        // cada palavra digitada precisa começar uma palavra do nome ("dipir" acha Dipirona, "ona" não)
        const nameWords = n.split(' ');
        if (!words.every((w) => nameWords.some((nw) => nw.startsWith(w)))) continue;
        const rank = n === q ? 0 : n.startsWith(q) ? 1 : 2;
        scored.push({ e, rank, n });
    }
    scored.sort((a, b) => a.rank - b.rank
        || (a.e.kind === b.e.kind ? 0 : a.e.kind === 'ativo' ? -1 : 1)
        || a.n.length - b.n.length);
    return scored.slice(0, max).map((s) => s.e);
}

/** Palavra usada para consultar o catálogo de produtos (a consulta traz candidatos; o filtro exato é feito aqui). */
export function queryTermFor(entry) {
    return String(entry?.nome || '').replace(/\s*\+\s*/g, ' ').trim();
}

/** Chaves (slugs) dos ativos que a ficha exige. */
function entryKeys(entry) {
    if (entry.kind === 'associacao') return (entry.membros || []).map((m) => String(m).replace(/^a_/, ''));
    return [String(entry.id || '').replace(/^a_/, '') || slug(entry.nome)];
}

const sameSet = (a, b) => a.length === b.length && a.every((k) => b.includes(k));

/**
 * Agrupa em apresentações distintas os produtos que têm exatamente os ativos da ficha.
 * @param {object} entry   ficha do catálogo
 * @param {Array<{id:string, data:object}>} products  produtos já no formato plano (profileToMedData; `ativos_nomes`)
 * @param {number} [max]
 * @returns {Array<{id:string, data:object}>} um item por apresentação, no formato dos resultados da busca
 */
export function genericPresentations(entry, products, max = 12) {
    const want = entryKeys(entry);
    const groups = new Map();
    for (const p of products || []) {
        const have = [...new Set((p.data?.ativos_nomes || []).map(slug))];
        if (!sameSet(have, want)) continue;
        const key = [normalizeText(p.data.concentration), normalizeText(p.data.form), normalizeText(p.data.unit_volume)].join('|');
        const g = groups.get(key);
        if (g) g.count += 1;
        else groups.set(key, { p, count: 1 });
    }
    return [...groups.values()]
        .sort((a, b) => b.count - a.count || String(a.p.data.form || '').localeCompare(String(b.p.data.form || ''), 'pt-BR'))
        .slice(0, max)
        .map(({ p, count }) => ({
            id: p.id,
            data: { ...p.data, name: entry.nome, trade_name: null, registro_anvisa: null, ean_list: null, generic_count: count },
        }));
}
