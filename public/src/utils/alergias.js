// Alergias do paciente por substância: busca no catálogo de ativos (active_catalog) e edição do texto.
// O texto continua sendo a fonte de verdade ("Dipirona, Penicilinas"): receita, atestado e regras clínicas
// (parseAllergies/hasAllergy em caseLogic.js) seguem lendo o mesmo campo.
import { matchCatalog } from './genericSearch.js';
import { normalizeText } from './medFuzzy.js';

/** Alergias muito comuns que não são um ativo só (classes, látex, contraste). Lista curta, conferida pelo médico ao usar. */
export const ALERGIAS_COMUNS = [
    'Penicilinas', 'Cefalosporinas', 'Sulfonamidas (sulfa)', 'Anti-inflamatórios (AINEs)', 'Macrolídeos', 'Quinolonas',
    'Látex', 'Contraste iodado', 'Iodo', 'Frutos do mar', 'Ovo', 'Leite de vaca', 'Anestésicos locais',
];

/** Itens do texto, separados por vírgula ou ponto e vírgula ("Nega" e vazio = nenhum). */
export function listaAlergias(texto = '') {
    const itens = String(texto ?? '').split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
    return itens.filter((i) => !/^(nega|nega alergias?|nao tem|sem alergias?)$/.test(normalizeText(i)));
}

/** Sugestões para o termo digitado: ativos do catálogo (não associações) e as alergias comuns; no máximo `max`. */
export function buscarAlergias(termo, catalogo = [], max = 8) {
    const q = normalizeText(termo);
    if (q.length < 2) return [];
    const comuns = ALERGIAS_COMUNS.filter((n) => normalizeText(n).split(' ').some((w) => w.startsWith(q.split(' ')[0])) && q.split(' ').every((w) => normalizeText(n).includes(w)))
        .map((nome) => ({ nome, tipo: 'comum' }));
    const ativos = matchCatalog(q, (catalogo || []).filter((e) => e.kind === 'ativo'), max).map((e) => ({ nome: e.nome, tipo: 'ativo' }));
    const vistos = new Set();
    return [...comuns, ...ativos].filter((s) => { const k = normalizeText(s.nome); if (vistos.has(k)) return false; vistos.add(k); return true; }).slice(0, max);
}

/** Soma uma alergia ao texto (sem repetir; "Nega" some, pois deixou de ser verdade). */
export function adicionarAlergia(texto = '', nome = '') {
    const n = String(nome ?? '').trim();
    const atual = listaAlergias(texto);
    if (!n || atual.some((i) => normalizeText(i) === normalizeText(n))) return atual.join(', ');
    return [...atual, n].join(', ');
}
