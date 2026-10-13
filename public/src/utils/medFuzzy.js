// src/utils/medFuzzy.js
// Busca tolerante de medicamentos (funções puras, sem dependências): sem acento/maiúsculas, várias palavras em qualquer ordem,
// prefixo, erros de digitação (distância de edição) e grafias que soam iguais em português (ph/f, ss/ç/c, z/s, y/i...).
//
// Duas partes:
//  1. Ranqueamento local (`rankByQuery`): dá nota a cada medicamento já carregado (favoritos, padronizados, catálogo local
//     e candidatos vindos do Firestore). Nome comercial vale mais que princípio ativo, que vale mais que apresentação.
//  2. Geração de candidatos para o Firestore (`suggestWords`, `queryWordVariants`, `prefixKeys`): o Firestore só acha palavras
//     EXATAS em `search_terms`; aqui se descobrem as grafias prováveis para consultá-las (ver medicationSearchService.js).

/** Minúsculas, sem acento, só letras/números e espaços simples. */
export function normalizeText(s) {
    return (s ?? '').toString().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, ' ').trim();
}

// Memória das últimas normalizações: o catálogo repete os mesmos textos a cada tecla digitada
const MEMO_MAX = 60000;
const memoize = (fn) => {
    const cache = new Map();
    return (k) => {
        let v = cache.get(k);
        if (v === undefined) {
            if (cache.size >= MEMO_MAX) cache.clear();
            v = fn(k);
            cache.set(k, v);
        }
        return v;
    };
};

const _tokenize = memoize((s) => normalizeText(s).split(' ').filter(Boolean));
export const tokenize = (s) => _tokenize(s == null ? '' : String(s));

/**
 * Chave fonética simplificada do português: palavras com a mesma chave "soam iguais" para quem digita de ouvido.
 * Ex.: sibutramina/cibutramina, fenobarbital/phenobarbital, trazodona/trasodona, ibuprofeno/ibuprofemo (não: só som).
 */
export const phoneticKey = memoize((word) => {
    let w = normalizeText(word).replace(/\s+/g, '');
    if (!w) return '';
    w = w.replace(/ph/g, 'f').replace(/th/g, 't').replace(/ch/g, 'x').replace(/sh/g, 'x')
        .replace(/qu([ei])/g, 'k$1').replace(/q/g, 'k').replace(/ck/g, 'k')
        .replace(/c([ei])/g, 's$1').replace(/c/g, 'k')
        .replace(/g([ei])/g, 'j$1')
        .replace(/ss|sc([ei])/g, 's').replace(/z/g, 's')
        .replace(/y/g, 'i').replace(/w/g, 'v')
        .replace(/h/g, '')
        .replace(/([a-z0-9])\1+/g, '$1')                        // letras dobradas
        .replace(/(m|n)(?=[bp])/g, 'n');                        // "ambroxol" ≈ "anbroxol"
    return w;
});

/** Distância de edição (Damerau, com troca de letras vizinhas), interrompida ao passar de `max`. Devolve max+1 se passar. */
export function editDistance(a, b, max = 3) {
    if (a === b) return 0;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > max) return max + 1;
    let prev2 = null;
    let prev = Array.from({ length: lb + 1 }, (_, j) => j);
    for (let i = 1; i <= la; i++) {
        const cur = [i];
        let rowMin = i;
        for (let j = 1; j <= lb; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
            if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
            cur.push(v);
            if (v < rowMin) rowMin = v;
        }
        if (rowMin > max) return max + 1;
        prev2 = prev;
        prev = cur;
    }
    return prev[lb] > max ? max + 1 : prev[lb];
}

/** Quantos erros de digitação tolerar numa palavra deste tamanho (palavras curtas: nenhum, para não confundir nomes). */
export function maxEdits(len) {
    if (len <= 3) return 0;
    if (len <= 5) return 1;
    if (len <= 9) return 2;
    return 3;
}

/**
 * Nota (0-100) de uma palavra digitada `q` contra uma palavra do medicamento `f` (ambas já normalizadas). 0 = não casa.
 * 100 igual · 90 começa com · 75 mesmo som · ~80-60 erro de digitação (inclusive no começo da palavra, enquanto se digita) · 55 contém.
 */
export function tokenScore(q, f) {
    if (!q || !f) return 0;
    if (q === f) return 100;
    if (f.startsWith(q)) return q.length >= 2 ? 90 - Math.min(10, (f.length - q.length) / 2) : 0;

    const tol = maxEdits(q.length);
    const dl = Math.abs(f.length - q.length);
    // Palavras de tamanho muito diferente não "soam iguais" nem têm poucos erros: só resta conferir o trecho
    if (dl <= 2 && q.length >= 3) {
        const kq = phoneticKey(q), kf = phoneticKey(f);
        if (kq === kf) return 75;
        if (tol > 0) {
            const dFull = editDistance(q, f, tol);
            if (dFull <= tol) return 72 - dFull * 8;
        }
        if (kq.length >= 4) {
            const t = maxEdits(kq.length) > 1 ? 1 : 0;
            if (editDistance(kq, kf, t) <= t) return 60;
        }
    }
    if (tol > 0 && f.length >= q.length - tol) {
        // palavra ainda incompleta com erro: compara com o começo da palavra do medicamento
        const dPre = editDistance(q, f.slice(0, q.length), tol);
        if (dPre <= tol) return 66 - dPre * 8;
    }
    if (q.length >= 4 && f.length > q.length) {
        const kq = phoneticKey(q);
        if (kq.length >= 3 && phoneticKey(f).startsWith(kq)) return 70;
    }
    if (q.length >= 3 && f.includes(q)) return 55;
    return 0;
}

/**
 * Nota de um medicamento para a busca `queryTokens`. TODAS as palavras digitadas precisam casar com alguma palavra de algum
 * campo (E lógico). Cada palavra usa o melhor campo (nota × peso do campo); o resultado é a média.
 * @param {string[]} queryTokens   palavras já normalizadas (`tokenize`)
 * @param {Array<{ text: string, weight?: number }>} fields   campos do medicamento (maior peso = mais importante)
 * @returns {number} 0 se alguma palavra não casar
 */
export function scoreFields(queryTokens, fields) {
    if (!queryTokens.length) return 0;
    const prepared = fields.filter(f => f && f.text).map(f => ({ toks: tokenize(f.text), weight: f.weight ?? 1 }));
    if (!prepared.length) return 0;
    let total = 0;
    for (const q of queryTokens) {
        let best = 0;
        for (const f of prepared) {
            for (const t of f.toks) {
                const s = tokenScore(q, t) * f.weight;
                if (s > best) best = s;
            }
        }
        if (best <= 0) return 0;
        total += best;
    }
    return total / queryTokens.length;
}

/** Campos pesados de um medicamento de qualquer catálogo: marca > princípio ativo > substâncias > apresentação/classe. */
export function medFields(m = {}) {
    const subs = Array.isArray(m.substances_detailed) ? m.substances_detailed.map(s => s?.name)
        : Array.isArray(m.ingredients) ? m.ingredients.map(i => i?.name) : [];
    return [
        { text: [m.trade_name, m.brandName, m.display_name].filter(Boolean).join(' '), weight: 1 },
        { text: [m.name, m.generic_name].filter(Boolean).join(' '), weight: 0.95 },
        { text: subs.filter(Boolean).join(' '), weight: 0.9 },
        { text: [m.concentration, m.form, m.presentation, m.atcCode, m.registro_anvisa].filter(Boolean).join(' '), weight: 0.6 },
        { text: [m.therapeutic_class, ...(Array.isArray(m.search_terms) ? m.search_terms : [])].filter(Boolean).join(' '), weight: 0.5 },
    ];
}

/**
 * Ordena `items` pela relevância à busca `term`, descartando os que não casam.
 * @template T
 * @param {T[]} items
 * @param {string} term
 * @param {(item: T) => Array<{ text: string, weight?: number }>} [getFields]  padrão: `medFields(item)`
 * @param {{ limit?: number, minScore?: number }} [opts]
 * @returns {Array<{ item: T, score: number }>}
 */
export function rankByQuery(items, term, getFields = medFields, { limit = Infinity, minScore = 40 } = {}) {
    const q = tokenize(term);
    if (!q.length) return [];
    const out = [];
    for (const item of items) {
        const score = scoreFields(q, getFields(item));
        if (score >= minScore) out.push({ item, score });
    }
    out.sort((a, b) => b.score - a.score);
    return Number.isFinite(limit) ? out.slice(0, limit) : out;
}

// ── Candidatos para consultar o Firestore ────────────────────────────────────

/**
 * Palavras do vocabulário (princípios ativos conhecidos) parecidas com `word`: mesmo som ou poucos erros de digitação.
 * Cobre o que o Firestore não acha: faltou/sobrou/trocou letra ("sibutamina", "trazodnoa", "cibutramina").
 * @param {string} word
 * @param {Iterable<string>} vocabulary  palavras já normalizadas
 * @param {number} [max]
 * @returns {string[]} melhores primeiro; não inclui a própria palavra
 */
export function suggestWords(word, vocabulary, max = 6) {
    const q = normalizeText(word).replace(/\s+/g, '');
    if (q.length < 4) return [];
    const kq = phoneticKey(q), tol = maxEdits(q.length);
    const scored = [];
    for (const v of vocabulary) {
        if (v === q) continue;
        if (Math.abs(v.length - q.length) > tol + 1) continue;
        const d = editDistance(q, v, tol);
        const same = phoneticKey(v) === kq;
        if (d <= tol || same) scored.push({ v, rank: same ? d - 0.5 : d });
    }
    scored.sort((a, b) => a.rank - b.rank || a.v.localeCompare(b.v));
    return scored.slice(0, max).map(x => x.v);
}

// Trocas de letras que soam igual (para o começo da palavra, onde a busca por prefixo não perdoa)
const SOUND_ALIKE = { c: ['s', 'k', 'q'], s: ['c', 'z'], z: ['s'], k: ['c', 'q'], q: ['c', 'k'], f: ['p'], p: ['f'], g: ['j'], j: ['g'], x: ['c', 's'], y: ['i'], i: ['y'], w: ['v'], v: ['w'], h: [''] };

/** Primeiras letras alternativas para consultar por prefixo (marca digitada com a 1ª letra trocada por outra de som igual). */
export function prefixKeys(term, len = 3) {
    const w = normalizeText(term).split(' ')[0] || '';
    if (w.length < len) return w ? [w] : [];
    const base = w.slice(0, len);
    const keys = new Set([base]);
    for (const alt of SOUND_ALIKE[base[0]] || []) keys.add((alt + base.slice(1)).slice(0, len));
    if (base.startsWith('ph')) keys.add('f' + base.slice(2) + (w[len] || ''));
    return [...keys].filter(k => k.length >= 2);
}

/**
 * Palavras (sem repetição, até `max`) para consultar em `search_terms` com `array-contains-any`:
 * a própria palavra e as parecidas do vocabulário.
 */
export function queryWordVariants(word, vocabulary, max = 10) {
    const w = normalizeText(word).replace(/\s+/g, '');
    if (!w) return [];
    return [...new Set([w, ...suggestWords(w, vocabulary, max - 1)])].slice(0, max);
}
