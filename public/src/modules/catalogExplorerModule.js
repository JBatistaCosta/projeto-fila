// src/modules/catalogExplorerModule.js
// Módulo de busca e paginação do Catálogo Global CMED/Anvisa
// Usa o resolver centralizado para apontar para a versão activa.

import {
    getDocs, query, where, orderBy, limit, startAfter, getCountFromServer
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

import { getActiveCatalogRef } from '../services/catalogResolver.js';

const PAGE_SIZE = 50;

/**
 * Busca uma página do catálogo global com filtros opcionais.
 * @param {Object} filters - { searchField: 'name'|'trade_name'|'default_manufacturer', searchTerm: string, therapeuticClass: string, controlledOnly: boolean }
 * @param {DocumentSnapshot|null} lastDoc - Último documento da página anterior (para paginação)
 * @returns {Promise<{docs: Array, lastDoc: DocumentSnapshot|null, hasMore: boolean}>}
 */
export async function fetchCatalogPage(filters = {}, lastDoc = null) {
    const catalogRef = await getActiveCatalogRef();
    const constraints = [];

    // Busca "começa com" via >= e <= \uf8ff
    if (filters.searchTerm && filters.searchTerm.trim().length >= 3) {
        const term = filters.searchTerm.trim();
        const field = filters.searchField || 'name';

        // Determina campo de busca normalizado
        const searchField = field === 'trade_name' ? 'trade_name'
            : field === 'default_manufacturer' ? 'default_manufacturer'
                : 'name';

        constraints.push(where(searchField, '>=', term));
        constraints.push(where(searchField, '<=', term + '\uf8ff'));
        constraints.push(orderBy(searchField));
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

    // Paginação
    if (lastDoc) {
        constraints.push(startAfter(lastDoc));
    }

    constraints.push(limit(PAGE_SIZE));

    const q = query(catalogRef, ...constraints);
    const snapshot = await getDocs(q);

    const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    const lastVisible = snapshot.docs[snapshot.docs.length - 1] || null;

    return {
        docs,
        lastDoc: lastVisible,
        hasMore: snapshot.docs.length === PAGE_SIZE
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
 * Retorna lista de classes terapêuticas únicas (top 50 para dropdown).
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
