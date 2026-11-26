// Fichas do CEAF da SES-SP (documentos exigidos, CIDs, grupo de financiamento...) por medicamento + condição clínica.
// Dados em data/ceafFichas.js (GERADO por scripts/gerar-fichas-ceaf.py; "a conferir"). Aqui só a busca. Nunca bloqueia nada.
import { CEAF_FICHAS } from '../data/ceafFichas.js';
import { normalizeText } from './medFuzzy.js';

export const GRUPOS_CEAF = {
    '1A': 'Aquisição centralizada pelo Ministério da Saúde',
    '1B': 'Aquisição pelo Estado com recurso federal',
    '2': 'Aquisição pelo Estado',
    '3': 'Componente Básico (município)',
};

/** Fichas do medicamento: o texto é o nome do ativo, com ou sem dose depois ("adalimumabe 40 mg"). A marca sozinha não casa. */
export function fichasDoMedicamento(texto, fichas = CEAF_FICHAS) {
    const t = normalizeText(texto);
    if (!t) return [];
    return fichas.filter((f) => {
        const m = normalizeText(f.medicamento);
        return t === m || t.startsWith(m + ' ');
    });
}

/** Códigos de grupo (1A, 1B, 2...) das fichas do medicamento, sem repetir. */
export function gruposDoMedicamento(texto, fichas = CEAF_FICHAS) {
    return [...new Set(fichasDoMedicamento(texto, fichas).map((f) => f.grupo?.codigo).filter(Boolean))];
}

/** O CID digitado ("M05.8", "m05", "M05.8 - Outras artrites...") está entre os CIDs contemplados da ficha? "M05" casa com M05.x. */
export function cidContemplado(ficha, cid) {
    const m = String(cid || '').toUpperCase().match(/[A-Z]\d{2}(?:\.\d{1,2})?/);
    if (!m) return false;
    const c = m[0];
    return (ficha.cids || []).some((x) => x === c || (!c.includes('.') && x.startsWith(c + '.')));
}

/** Entre as fichas, a primeira cuja lista de CIDs contém o CID (ou null). */
export function fichaPorCid(fichas, cid) {
    return (fichas || []).find((f) => cidContemplado(f, cid)) || null;
}

/** Rótulo curto para listas: "ADALIMUMABE – Artrite Psoriásica (1A)". */
export function rotuloFicha(f) {
    return `${f.medicamento}${f.condicao ? ' – ' + f.condicao : ''}${f.grupo?.codigo ? ` (${f.grupo.codigo})` : ''}`;
}
