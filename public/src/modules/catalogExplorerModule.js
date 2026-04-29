// src/modules/catalogExplorerModule.js
// Módulo de busca e paginação do Catálogo Global CMED/Anvisa
// Usa o resolver centralizado para apontar para a versão activa.

import {
    getDocs, query, where, orderBy, limit, startAfter, startAt, endBefore, limitToLast,
    getCountFromServer, doc, writeBatch, updateDoc
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

import { db } from '../config/firebase.js';
import { getActiveCatalogRef } from '../services/catalogResolver.js';

export const PAGE_SIZE = 30;

/**
 * Busca uma página do catálogo global com filtros opcionais.
 * Suporta paginação bidirecional (next/prev).
 *
 * @param {Object} filters - { searchField, searchTerm, therapeuticClass, controlledOnly }
 * @param {DocumentSnapshot|null} cursor - Documento de referência para paginação
 * @param {'next'|'prev'|null} direction - Direcção da paginação
 * @returns {Promise<{docs: Array, firstDoc, lastDoc, hasMore: boolean, hasPrev: boolean}>}
 */
export async function fetchCatalogPage(filters = {}, cursor = null, direction = 'next') {
    const catalogRef = await getActiveCatalogRef();
    const constraints = [];

    // Busca "começa com" via >= e <= \uf8ff
    if (filters.searchTerm && filters.searchTerm.trim().length >= 3) {
        // Case-insensitive: usa campo _lower e termo lowercase. Os campos name_lower /
        // trade_name_lower / manufacturer_lower são populados em cmedTransform.js (transformRows
        // + reprocessRegexFields). Documentos legados sem esses campos só aparecem após
        // reprocessamento via Revisão IA → "Regex nos Filtrados".
        const term = filters.searchTerm.trim().toLowerCase();
        const field = filters.searchField || 'name';
        const searchField = field === 'trade_name' ? 'trade_name_lower'
            : field === 'default_manufacturer' ? 'manufacturer_lower'
                : 'name_lower';

        constraints.push(where(searchField, '>=', term));
        constraints.push(where(searchField, '<=', term + '\uf8ff'));
        constraints.push(orderBy(searchField));
    } else if (filters.sortField) {
        // Ordena\u00e7\u00e3o clicada pelo usu\u00e1rio no header da tabela.
        constraints.push(orderBy(filters.sortField, filters.sortDir === 'desc' ? 'desc' : 'asc'));
    } else {
        constraints.push(orderBy('name'));
    }

    // Filtro por classe terapêutica
    if (filters.therapeuticClass && filters.therapeuticClass !== 'all') {
        constraints.push(where('therapeutic_class', '==', filters.therapeuticClass));
    }

    // Filtro por controlados (Portaria 344)
    if (filters.controlledOnly) {
        constraints.push(where('control_type', '!=', ''));
    }

    // Filtros booleanos novos (todos por equality — não conflitam com range)
    if (filters.highAlertOnly)   constraints.push(where('is_high_alert', '==', true));
    if (filters.hospitalOnly)    constraints.push(where('hospital_only', '==', true));
    if (filters.aiRequiredOnly)  constraints.push(where('ai_required',   '==', true));
    // "Sem preço" inclui base_cost null ou 0. Firestore não tem OR direto fácil aqui;
    // filtramos client-side após o fetch para não exigir índice composto.
    // (Se necessário, futuramente migrar para or(where(..., null), where(..., 0))).

    // Paginação bidirecional
    if (cursor && direction === 'prev') {
        constraints.push(endBefore(cursor));
        constraints.push(limitToLast(PAGE_SIZE));
    } else if (cursor && direction === 'next') {
        constraints.push(startAfter(cursor));
        constraints.push(limit(PAGE_SIZE));
    } else {
        constraints.push(limit(PAGE_SIZE));
    }

    const q = query(catalogRef, ...constraints);
    const snapshot = await getDocs(q);

    let docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

    // Filtro client-side: "Sem Preço" (base_cost null ou 0)
    if (filters.noPriceOnly) {
        docs = docs.filter(d => d.base_cost === null || d.base_cost === undefined || d.base_cost === 0);
    }
    const firstVisible = snapshot.docs[0] || null;
    const lastVisible = snapshot.docs[snapshot.docs.length - 1] || null;

    return {
        docs,
        firstDoc: firstVisible,
        lastDoc: lastVisible,
        hasMore: snapshot.docs.length === PAGE_SIZE,
        hasPrev: cursor !== null && direction !== null
    };
}

/**
 * Retorna uma estimativa do total de documentos na coleção activa.
 */
export async function getCatalogCount() {
    try {
        const catalogRef = await getActiveCatalogRef();
        const countSnap = await getCountFromServer(catalogRef);
        return countSnap.data().count;
    } catch (e) {
        console.warn('Não foi possível contar documentos:', e);
        return null;
    }
}

/**
 * Retorna lista de classes terapêuticas únicas (top 200 para dropdown).
 */
export async function getTherapeuticClasses() {
    try {
        const catalogRef = await getActiveCatalogRef();
        const q = query(catalogRef, orderBy('therapeutic_class'), limit(200));
        const snap = await getDocs(q);

        const classes = new Set();
        snap.docs.forEach(d => {
            const tc = d.data().therapeutic_class;
            if (tc && tc.trim()) classes.add(tc.trim());
        });

        return [...classes].sort();
    } catch (e) {
        console.warn('Erro ao buscar classes terapêuticas:', e);
        return [];
    }
}

/**
 * Localizar-substituir em lote num campo específico dos medicamentos visíveis.
 * @param {string} field - Campo Firestore a alterar (ex: 'name', 'trade_name')
 * @param {string} findStr - Texto a localizar
 * @param {string} replaceStr - Texto substituto
 * @param {Array<{id: string}>} docs - Array de docs visíveis com .id
 * @returns {Promise<number>} Quantidade de documentos alterados
 */
export async function findAndReplace(field, findStr, replaceStr, docs) {
    const catalogRef = await getActiveCatalogRef();
    let changed = 0;
    const BATCH_LIMIT = 450;

    // Buscar valores actuais dos docs
    const batches = [];
    let currentBatch = writeBatch(db);
    let batchCount = 0;

    for (const item of docs) {
        const currentVal = item[field];
        if (typeof currentVal !== 'string') continue;
        if (!currentVal.includes(findStr)) continue;

        const newVal = currentVal.replaceAll(findStr, replaceStr);
        if (newVal === currentVal) continue;

        // Referência ao documento na subcoleção do catálogo
        const docRef = doc(catalogRef, item.id);
        currentBatch.update(docRef, { [field]: newVal });
        changed++;
        batchCount++;

        if (batchCount >= BATCH_LIMIT) {
            batches.push(currentBatch);
            currentBatch = writeBatch(db);
            batchCount = 0;
        }
    }

    if (batchCount > 0) batches.push(currentBatch);

    for (const batch of batches) {
        await batch.commit();
    }

    return changed;
}
