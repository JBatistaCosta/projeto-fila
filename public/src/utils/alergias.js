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

/**
 * Radicais de ativos de cada classe comum (para "alergia a penicilinas" avisar com amoxicilina). Lista curta, só para AVISAR;
 * conferir com o médico responsável pelo conteúdo clínico. Não substitui o julgamento: alergia cruzada real é mais ampla.
 */
export const RADICAIS_CLASSE = {
    'Penicilinas': ['penicilina', 'amoxicilina', 'ampicilina', 'oxacilina', 'piperacilina'],
    'Cefalosporinas': ['cefalexina', 'cefazolina', 'cefuroxima', 'ceftriaxona', 'cefepima', 'ceftazidima', 'cefoxitina', 'cefadroxila'],
    'Sulfonamidas (sulfa)': ['sulfametoxazol', 'sulfadiazina'],
    'Anti-inflamatórios (AINEs)': ['ibuprofeno', 'diclofenaco', 'cetoprofeno', 'naproxeno', 'nimesulida', 'piroxicam', 'meloxicam', 'cetorolaco', 'acido acetilsalicilico'],
    'Macrolídeos': ['azitromicina', 'claritromicina', 'eritromicina'],
    'Quinolonas': ['ciprofloxacino', 'levofloxacino', 'norfloxacino', 'moxifloxacino'],
};

/**
 * Alergias do paciente que batem com o medicamento do item: mesmo ativo (ids do catálogo ou nome) ou ativo de uma classe citada.
 * Devolve a lista de alergias citadas (texto do paciente); vazia = sem aviso. Observações não são conferidas.
 */
export function alergiasDoItem(item = {}, textoAlergias = '') {
    if (item.isObs) return [];
    const alergias = listaAlergias(textoAlergias);
    if (!alergias.length) return [];
    const nomes = [item.name, item.display?.name, ...(item.catalog?.ativos_ids || []).map((i) => String(i).replace(/^a_/, '').replace(/_/g, ' '))].map(normalizeText).filter(Boolean);
    const tem = (termo) => nomes.some((n) => n.includes(termo));
    return alergias.filter((a) => {
        const k = normalizeText(a);
        if (k.length >= 4 && tem(k)) return true;
        const classe = Object.keys(RADICAIS_CLASSE).find((c) => normalizeText(c) === k || normalizeText(c).split(' ')[0] === k);
        return classe ? RADICAIS_CLASSE[classe].some((r) => tem(r)) : false;
    });
}
