// src/modules/catalogCid10Module.js
// Módulo de busca e paginação do Catálogo CID-10
// Coleção top-level: official_cid10_catalog

import {
    getDocs, query, where, orderBy, limit, startAfter, endBefore, limitToLast,
    getCountFromServer, collection
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

import { db } from '../config/firebase.js';

export const PAGE_SIZE = 30;

const cid10Ref = collection(db, 'official_cid10_catalog');

/**
 * Busca uma página do catálogo CID-10 com filtros opcionais.
 * Suporta paginação bidirecional (next/prev).
 *
 * @param {Object} filters - { searchTerm, searchField }
 * @param {DocumentSnapshot|null} cursor - Documento de referência para paginação
 * @param {'next'|'prev'|null} direction - Direcção da paginação
 * @returns {Promise<{docs: Array, firstDoc, lastDoc, hasMore: boolean}>}
 */
export async function fetchCid10Page(filters = {}, cursor = null, direction = 'next') {
    const constraints = [];

    // Busca por termo (array-contains no search_terms)
    if (filters.searchTerm && filters.searchTerm.trim().length >= 2) {
        const term = filters.searchTerm.trim().toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]/g, '');

        if (filters.searchField === 'code') {
            // Busca "começa com" para código
            constraints.push(where('code', '>=', term.toUpperCase()));
            constraints.push(where('code', '<=', term.toUpperCase() + '\uf8ff'));
            constraints.push(orderBy('code'));
        } else {
            // Busca por palavra no array search_terms
            constraints.push(where('search_terms', 'array-contains', term));
            constraints.push(orderBy('name'));
        }
    } else {
        constraints.push(orderBy('code'));
    }

    // Filtro por restrição de sexo
    if (filters.genderRestriction && filters.genderRestriction !== 'all') {
        constraints.push(where('gender_restriction', '==', filters.genderRestriction));
    }

    // Filtro por causa de óbito
    if (filters.deathCauseOnly) {
        constraints.push(where('is_death_cause', '==', true));
    }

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

    const q = query(cid10Ref, ...constraints);
    const snapshot = await getDocs(q);

    const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    const firstVisible = snapshot.docs[0] || null;
    const lastVisible = snapshot.docs[snapshot.docs.length - 1] || null;

    return {
        docs,
        firstDoc: firstVisible,
        lastDoc: lastVisible,
        hasMore: snapshot.docs.length === PAGE_SIZE,
    };
}

/**
 * Retorna uma estimativa do total de documentos na coleção CID-10.
 */
export async function getCid10Count() {
    try {
        const countSnap = await getCountFromServer(cid10Ref);
        return countSnap.data().count;
    } catch (e) {
        console.warn('Não foi possível contar documentos CID-10:', e);
        return null;
    }
}
