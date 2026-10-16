// src/utils/bulasmed.js
// Link para a bula no BulasMed (referência SECUNDÁRIA: o próprio site diz que é um registro
// histórico e que não substitui a bula oficial). Só devolve o endereço; nunca copia o texto.
import { normalizeText } from './medFuzzy.js';

/** Tira o que vem entre parênteses ("Aberalgina (Gotas)") e normaliza como o gerador do índice. */
export function bulasmedKey(nome) {
    return normalizeText(String(nome ?? '').replace(/\(.*?\)/g, ''));
}

/** Endereço da bula do primeiro nome que existir no índice, ou null. */
export function bulasmedUrl(index, prefixo, nomes) {
    for (const nome of nomes) {
        const resto = index[bulasmedKey(nome)];
        if (resto) return prefixo + resto;
    }
    return null;
}

// ── Várias bulas para o mesmo nome (comprimido x suspensão, 10 mg x 20 mg…) ──────────────────────

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Palavras da apresentação, com "10 mg" / "0,5 mg" juntos ("10mg", "0.5mg") para comparar doses. */
function palavras(texto) {
    const t = semAcento(texto)
        .replace(/(\d),(\d)/g, '$1.$2')
        .replace(/(\d)\s*(mg|mcg|g|ml|ui|%)(?![a-z])/g, '$1$2');
    return t.split(/[^a-z0-9.%]+/).filter(Boolean);
}

const VAZIAS = new Set(['e', 'de', 'do', 'da', 'com', 'para', 'ou', 'em', 'a', 'o']);
const PLURAL = (p) => p.replace(/(?<=[a-z]{4})s$/, '');   // comprimidos = comprimido

/**
 * Escolhe, entre as bulas do mesmo nome, a que mais combina com o texto da apresentação do cadastro.
 * cands: [[final do endereço, apresentação], ...]. Devolve o par escolhido, ou null se nada combinar
 * (aí vale a bula padrão do índice). Pontua palavras da apresentação que aparecem no cadastro e
 * desconta doses que a bula traz e o cadastro não tem.
 */
export function escolherVariante(cands, dica) {
    if (!Array.isArray(cands) || !cands.length || !String(dica ?? '').trim()) return null;
    const alvo = new Set(palavras(dica).map(PLURAL));
    let melhor = null;
    let melhorPontos = 0;
    for (const par of cands) {
        const pals = palavras(par[1]).filter((p) => !VAZIAS.has(p)).map(PLURAL);
        if (!pals.length) continue;
        let pontos = 0;
        for (const p of pals) {
            const dose = /\d/.test(p);
            if (alvo.has(p)) pontos += dose ? 2 : 1;
            else if (dose) pontos -= 1.5;
        }
        if (pontos > melhorPontos) { melhor = par; melhorPontos = pontos; }
    }
    return melhor;
}

/** Todas as bulas conhecidas para os nomes (a do primeiro nome que tiver mais de uma apresentação). */
export function bulasmedCandidatas(variantes, nomes) {
    for (const nome of nomes) {
        const c = variantes?.[bulasmedKey(nome)];
        if (c?.length > 1) return c;
    }
    return [];
}

/**
 * Como bulasmedUrl, mas, se o nome tem várias bulas por apresentação, escolhe pela `dica`
 * (texto da apresentação/concentração do cadastro). Sem dica ou sem combinação, vale a do índice.
 */
export function bulasmedUrlPorApresentacao(index, variantes, prefixo, nomes, dica) {
    const escolhida = escolherVariante(bulasmedCandidatas(variantes, nomes), dica);
    return escolhida ? prefixo + escolhida[0] : bulasmedUrl(index, prefixo, nomes);
}
