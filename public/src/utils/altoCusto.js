// Selo "LME" por princípio ativo (medicamentos do Componente Especializado / alto custo SUS).
// Só lógica de casamento de nomes; a lista está em data/altoCustoLme.js (a conferir). Nunca bloqueia nada.

import { normalizeText } from './medFuzzy.js';
import { ALTO_CUSTO_LME, ALTO_CUSTO_NOTAS } from '../data/altoCustoLme.js';

const SAIS_PREFIXO = /^(brometo|furoato|trifenato|cloridrato|sulfato|fumarato|acetato|mesilato|besilato|maleato|tartarato|fosfato|citrato) de /;
const SAIS_SUFIXO = / (sodica|sodico|olamina|hidratada|hidratado|anidra|anidro|potassica|potassico)$/;

function limpaParte(p) {
    let t = normalizeText(p);
    t = t.replace(SAIS_PREFIXO, '').replace(SAIS_SUFIXO, '').replace(SAIS_SUFIXO, '');
    return t;
}

/** "A + B / C" → partes limpas, ordenadas e sem repetição (chave de comparação). */
export function chaveAtivos(nome) {
    const partes = String(nome ?? '').split(/\s*[+/]\s*/).map(limpaParte).filter(Boolean);
    return [...new Set(partes)].sort();
}

const chaveTexto = (nome) => chaveAtivos(nome).join('|');
const INDICE = new Map(ALTO_CUSTO_LME.map((n) => [chaveTexto(n), n]));

/**
 * Nome da lista (ou null) para um medicamento. Aceita o nome do ativo, a associação ("budesonida + formoterol")
 * ou o objeto do catálogo (usa regexmed.ativos quando existe, senão `name`).
 */
export function altoCustoLme(med) {
    let nomes = [];
    if (typeof med === 'string') nomes = [med];
    else if (med) {
        const at = med.regexmed?.ativos;
        if (Array.isArray(at) && at.length) nomes = [at.map((a) => a?.nome).filter(Boolean).join(' + ')];
        else if (med.name) nomes = [med.name];
    }
    for (const n of nomes) {
        const hit = INDICE.get(chaveTexto(n));
        if (hit) return hit;
    }
    return null;
}

/** Observação do ativo (idade mínima, SIGTAP...) ou ''. */
export function altoCustoNota(med) {
    const n = altoCustoLme(med);
    return (n && ALTO_CUSTO_NOTAS[n]) || '';
}

/**
 * Item da receita (ou do catálogo) tem o selo LME? Usa os ativos guardados no item (`catalog.ativos_ids`, "a_adalimumabe"),
 * senão o nome do item (quem digita o princípio ativo à mão). A marca comercial sozinha não casa.
 */
export function altoCustoLmeDoItem(item) {
    const ids = item?.catalog?.ativos_ids || item?.ativos_ids || [];
    if (ids.length) {
        const nomes = ids.map((id) => String(id).replace(/^a_/, '').replace(/_/g, ' '));
        const hit = altoCustoLme(nomes.join(' + '));
        if (hit) return hit;
    }
    return altoCustoLme(item?.name || '');
}
