// src/utils/bulaLookup.js
// Ligação entre o item da receita e o banco de bulas (coleção bula_texts, fonte BulasMed). Funções puras.
import { bulasmedUrl } from './bulasmed.js';

/** Nomes do item para procurar a bula: marca primeiro, depois a substância e, por último, o nome gravado. */
export function namesForItem(item) {
    const lista = [
        item?.display?.brand, item?.catalog?.trade_name,
        item?.display?.generic, item?.catalog?.name,
        item?.name,
    ];
    return [...new Set(lista.map((n) => String(n ?? '').trim()).filter(Boolean))];
}

/** Endereço da bula no BulasMed para o item, pelo índice público; null se não houver. */
export function bulaUrlForItem(item, index, prefixo) {
    return bulasmedUrl(index, prefixo, namesForItem(item));
}

/** "…/bula/1496990/toragesic-sublingual.htm" → "1496990". */
export function bulaIdFromUrl(url, prefixo) {
    const u = String(url ?? '');
    if (!u.startsWith(prefixo)) return null;
    const id = u.slice(prefixo.length).split('/')[0];
    return /^\d+$/.test(id) ? id : null;
}

/** "2025-11-07" → "07/11/2025"; devolve o próprio texto se não estiver nesse formato. */
export function formatBulaDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso ? String(iso) : '');
}

const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Seções que contêm o termo (sem acento, sem diferença de maiúsculas) no título ou no texto; sem termo, todas. */
export function filterSections(sections, termo) {
    const t = norm(termo).trim();
    const lista = Array.isArray(sections) ? sections : [];
    if (!t) return lista;
    return lista.filter((s) => norm(s.title).includes(t) || norm(s.text).includes(t));
}
