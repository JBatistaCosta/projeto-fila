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
