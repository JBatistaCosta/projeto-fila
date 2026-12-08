// public/src/utils/bulaAtivo.js
// Ligação da bula da Anvisa ao PRINCÍPIO ATIVO (segunda tentativa, quando o registro do item não tem bula própria).
// O ativo vem do CABEÇALHO da bula (nome comercial + substância, antes de "COMPOSIÇÃO"), comparado com os nomes do catálogo
// de ativos (`active_catalog`). Sempre "a conferir": a bula é de OUTRO fabricante/apresentação, só do mesmo ativo.
import { normalizeText } from './medFuzzy.js';
import { idsDosAtivos } from './genericSearch.js';

/** Apelido da bula do ativo (ou da associação): "anvisa_ativo_a_lenalidomida" / "anvisa_ativo_x_a__b". */
export const aliasDeAtivo = (chave) => `anvisa_ativo_${chave}`;

/** Chave do item (ativo único ou associação) a partir de `ativos_ids`/`associacao_id` do item da receita; null se não houver. */
export function chaveAtivoDoItem(item) {
    const c = item?.catalog || item || {};
    if (c.associacao_id) return c.associacao_id;
    const ids = Array.isArray(c.ativos_ids) ? c.ativos_ids.filter(Boolean) : [];
    return ids.length === 1 ? ids[0] : null;
}

// Palavras do catálogo que NÃO identificam o remédio: sais/contra-íons ("cloridrato de X" vira "cloridrato" + "X") e excipientes comuns.
const IGNORAR = new Set(['cloridrato', 'bromidrato', 'sulfato', 'maleato', 'fosfato', 'acetato', 'besilato', 'tartarato', 'succinato', 'fumarato',
    'citrato', 'mesilato', 'sodico', 'potassico', 'calcico', 'magnesico', 'macrogol', 'manitol', 'lactose', 'celulose', 'amido', 'talco', 'povidona',
    'agua', 'agua para injetaveis', 'dioxido de titanio', 'estearato de magnesio']);

/** Texto do cabeçalho da bula: do início até "COMPOSIÇÃO" (máx. 1.500 caracteres). */
export function cabecalhoDaBula(texto) {
    const t = String(texto || '').slice(0, 6000);
    const i = t.search(/COMPOSI[ÇC][ÃA]O/i);
    return (i > 0 ? t.slice(0, i) : t).slice(0, 1500);
}

/**
 * Ativos citados no cabeçalho. `catalogo`: [{ nome }] só de ativos (não associações). Palavras inteiras; se um nome está dentro
 * de outro já achado ("sodio" em "cloreto de sodio"), fica só o maior. Devolve os nomes achados.
 */
export function ativosDoCabecalho(cabecalho, catalogo) {
    const alvo = ` ${normalizeText(cabecalho)} `;
    const achados = [];
    for (const e of catalogo || []) {
        const n = normalizeText(e?.nome);
        if (n.length >= 4 && !IGNORAR.has(n) && alvo.includes(` ${n} `)) achados.push({ nome: e.nome, n });
    }
    return achados.filter((a) => !achados.some((b) => b !== a && b.n.length > a.n.length && ` ${b.n} `.includes(` ${a.n} `))).map((a) => a.nome);
}

/** Chave da bula (ativo único `a_…` ou associação `x_…`) a partir dos nomes achados; null se nenhum. */
export function chaveAtivoDaBula(nomes) {
    const { ativos_ids, associacao_id } = idsDosAtivos(nomes);
    if (!ativos_ids.length) return null;
    return associacao_id || ativos_ids[0];
}
