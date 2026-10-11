// src/services/cid10SearchService.js
// Busca no catálogo oficial de CID-10 (coleção official_cid10_catalog) — mesmas consultas do formulário do prontuário:
// por código (prefixo), por palavra (search_terms) e, sem resultado, por início do nome.

import { db } from '../config/firebase.js';
import { collection, getDocs, query, where, orderBy, limit } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { parseCid10Term, multiWordFilter } from '../utils/cid10.js';

/** @returns {Promise<Array<{ code: string, name: string }>>} até 8 resultados */
export async function searchCid10(term) {
    const { trimmed, isCode, words, codePrefix } = parseCid10Term(term);
    if (trimmed.length < 3) return [];
    const ref = collection(db, 'official_cid10_catalog');
    let snap;
    if (isCode) {
        snap = await getDocs(query(ref, where('code', '>=', codePrefix), where('code', '<', codePrefix + ''), orderBy('code'), limit(16)));
    } else {
        const first = words[0] || '';
        if (first.length < 3) return [];
        snap = await getDocs(query(ref, where('search_terms', 'array-contains', first), limit(16)));
        if (snap.empty) {
            const namePrefix = (trimmed.split(/\s+/)[0] || '').toUpperCase();
            snap = await getDocs(query(ref, where('name', '>=', namePrefix), where('name', '<', namePrefix + ''), orderBy('name'), limit(16)));
        }
    }
    const rows = snap.docs.map((d) => ({ code: d.data().code, name: d.data().name }));
    return multiWordFilter(rows, words).slice(0, 8);
}
