// src/modules/catalogExplorerModule.js
// Módulo de busca e paginação do Catálogo Global CMED/Anvisa
// Usa o resolver centralizado para apontar para a versão activa.

import {
    getDocs, query, where, orderBy, limit, startAfter, startAt, endBefore, limitToLast,
    getCountFromServer, doc, writeBatch, updateDoc, addDoc, collection, serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";

import { db, functions } from '../config/firebase.js';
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
    if (filters.aiRequiredOnly)    constraints.push(where('ai_required',     '==', true));
    if (filters.discontinuedOnly)  constraints.push(where('is_discontinued', '==', true));
    if (filters.productType && filters.productType !== 'all') constraints.push(where('product_type', '==', filters.productType));
    // "Sem preço" inclui base_cost null ou 0. Firestore não tem OR direto fácil aqui;
    // filtramos client-side após o fetch para não exigir índice composto.
    // (Se necessário, futuramente migrar para or(where(..., null), where(..., 0))).

    // Filtro de arquivados (soft-delete). Por padrão oculta is_archived==true;
    // com showArchived=true mostra somente os arquivados.
    // Documentos legados (sem campo) passam via filtro client-side após o fetch.
    if (filters.showArchived) {
        constraints.push(where('is_archived', '==', true));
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

    const q = query(catalogRef, ...constraints);
    const snapshot = await getDocs(q);

    let docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

    // Filtro client-side: "Sem Preço" (base_cost null ou 0)
    if (filters.noPriceOnly) {
        docs = docs.filter(d => d.base_cost === null || d.base_cost === undefined || d.base_cost === 0);
    }
    // Filtro client-side: legados sem is_archived (retrocompatibilidade)
    if (!filters.showArchived) {
        docs = docs.filter(d => d.is_archived !== true);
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

// ═════════════════════════════════════════════════════════════════════════════
// SOFT-DELETE — arquivar / restaurar medicamento sem destruir o documento.
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Arquiva (soft-delete) um medicamento. O doc permanece no Firestore mas
 * is_archived=true o exclui das buscas normais.
 * @param {string} docId   ID do documento na subcoleção medications
 * @param {string} reason  Motivo obrigatório
 */
export async function archiveDocument(docId, reason) {
    if (!docId) throw new Error('docId obrigatório.');
    if (!reason || !reason.trim()) throw new Error('Motivo de arquivamento obrigatório.');
    const auth = getAuth();
    const catalogRef = await getActiveCatalogRef();
    await updateDoc(doc(catalogRef, docId), {
        is_archived:       true,
        archived_at:       serverTimestamp(),
        archived_reason:   reason.trim(),
        archived_by:       auth.currentUser?.uid   || null,
        archived_by_email: auth.currentUser?.email || null,
        restored_at:       null,
        restored_by:       null,
        restored_by_email: null,
    });
}

/**
 * Restaura um medicamento arquivado.
 * @param {string} docId   ID do documento na subcoleção medications
 */
export async function unarchiveDocument(docId) {
    if (!docId) throw new Error('docId obrigatório.');
    const auth = getAuth();
    const catalogRef = await getActiveCatalogRef();
    await updateDoc(doc(catalogRef, docId), {
        is_archived:       false,
        archived_at:       null,
        archived_reason:   null,
        archived_by:       null,
        archived_by_email: null,
        restored_at:       serverTimestamp(),
        restored_by:       auth.currentUser?.uid   || null,
        restored_by_email: auth.currentUser?.email || null,
    });
}

// FIND & REPLACE GLOBAL — varre toda a coleção, com preview e auditoria.
// Fluxo: previewFindReplaceGlobal() → executeFindReplaceGlobal()
//
// O preview faz um full-scan paginado e retorna { totalMatches, samples[],
// allMatches[] }. O executor recebe allMatches do preview, aplica em batches
// de 450 e cria entrada em etl_runs.
// ═════════════════════════════════════════════════════════════════════════════

const SCAN_BATCH = 500;

/**
 * Varre toda a coleção em busca de documentos cujo `field` contém `findStr`.
 *
 * @param {string} field          Campo Firestore a buscar (ex: 'name', 'form')
 * @param {string} findStr        Texto a localizar (substring)
 * @param {Function} [onProgress] Callback com (scanned, total) durante o scan
 * @returns {Promise<{totalMatches: number, totalScanned: number, samples: Array, allMatches: Array<{id, oldValue}>}>}
 */
export async function previewFindReplaceGlobal(field, findStr, onProgress = null) {
    if (!field || !findStr) throw new Error('field e findStr são obrigatórios.');

    const catalogRef = await getActiveCatalogRef();
    const totalRef = await getCountFromServer(catalogRef);
    const totalDocs = totalRef.data().count || 0;

    const allMatches = [];
    const samples = [];
    let scanned = 0;
    let cursor = null;

    while (true) {
        const constraints = [orderBy('__name__'), limit(SCAN_BATCH)];
        if (cursor) constraints.push(startAfter(cursor));

        const snap = await getDocs(query(catalogRef, ...constraints));
        if (snap.empty) break;

        snap.docs.forEach(d => {
            const data = d.data();
            const val = data[field];
            if (typeof val === 'string' && val.includes(findStr)) {
                const newVal = val.replaceAll(findStr, ' PLACEHOLDER '); // placeholder calc
                allMatches.push({ id: d.id, oldValue: val });
                if (samples.length < 20) {
                    samples.push({
                        id: d.id,
                        name: data.name || '',
                        oldValue: val,
                    });
                }
            }
        });

        scanned += snap.docs.length;
        cursor = snap.docs[snap.docs.length - 1];
        if (onProgress) onProgress(scanned, totalDocs);

        if (snap.docs.length < SCAN_BATCH) break;
    }

    return {
        totalMatches: allMatches.length,
        totalScanned: scanned,
        samples,
        allMatches,
    };
}

/**
 * Executa a substituição em todos os documentos do allMatches.
 * Cria entrada em etl_runs/{runId} para auditoria.
 *
 * @param {string} field
 * @param {string} findStr
 * @param {string} replaceStr
 * @param {Array<{id, oldValue}>} allMatches  Resultado do preview
 * @param {Function} [onProgress]   Callback com (applied, total) por batch
 * @returns {Promise<{affectedCount: number, runId: string}>}
 */
export async function executeFindReplaceGlobal(field, findStr, replaceStr, allMatches, onProgress = null) {
    if (!field) throw new Error('field obrigatório.');
    if (typeof findStr !== 'string' || !findStr) throw new Error('findStr obrigatório.');
    if (typeof replaceStr !== 'string') throw new Error('replaceStr deve ser string.');
    if (!Array.isArray(allMatches) || !allMatches.length) {
        throw new Error('Nenhum match para aplicar.');
    }

    const auth = getAuth();
    const executedBy = auth.currentUser?.uid || null;
    const executedByEmail = auth.currentUser?.email || null;

    const catalogRef = await getActiveCatalogRef();
    const total = allMatches.length;
    const BATCH_LIMIT = 450;
    let applied = 0;

    // Cria etl_run com status pendente
    const runRef = await addDoc(collection(db, 'etl_runs'), {
        type: 'find_replace',
        field,
        find: findStr,
        replace: replaceStr,
        total_matches: total,
        affected_count: 0,
        executed_by: executedBy,
        executed_by_email: executedByEmail,
        executed_at: serverTimestamp(),
        status: 'em_andamento',
    });

    try {
        for (let i = 0; i < total; i += BATCH_LIMIT) {
            const slice = allMatches.slice(i, i + BATCH_LIMIT);
            const batch = writeBatch(db);

            for (const item of slice) {
                if (typeof item.oldValue !== 'string') continue;
                const newVal = item.oldValue.replaceAll(findStr, replaceStr);
                if (newVal === item.oldValue) continue;
                batch.update(doc(catalogRef, item.id), { [field]: newVal });
                applied++;
            }
            await batch.commit();
            if (onProgress) onProgress(Math.min(i + BATCH_LIMIT, total), total);
        }

        await updateDoc(runRef, {
            status: 'concluido',
            affected_count: applied,
            finished_at: serverTimestamp(),
        });
    } catch (err) {
        await updateDoc(runRef, {
            status: 'erro',
            error: String(err.message || err),
            affected_count: applied,
            finished_at: serverTimestamp(),
        });
        throw err;
    }

    return { affectedCount: applied, runId: runRef.id };
}

// ═════════════════════════════════════════════════════════════════════════════
// EXPORT CSV — varre toda a coleção respeitando filtros e baixa CSV no browser.
// Aceita um array de "colunas" no formato [{ id, label, getValue(doc) }].
// Adiciona BOM UTF-8 para Excel reconhecer acentos.
// ═════════════════════════════════════════════════════════════════════════════

const EXPORT_BATCH = 500;

function _escapeCsv(value) {
    if (value === null || value === undefined) return '';
    const s = String(value);
    if (/[",\n\r;]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
}

/**
 * Busca todos os documentos que casam com `filters` e retorna um CSV string.
 * Reusa as mesmas constraints do fetchCatalogPage, mas remove paginação.
 *
 * @param {Object} filters         Filtros (mesmo shape de fetchCatalogPage)
 * @param {Array<{id, label, getValue: (doc) => string}>} columns  Colunas exportadas
 * @param {Function} [onProgress]  Callback (scanned, total)
 * @returns {Promise<string>}      Conteúdo CSV (com BOM UTF-8)
 */
export async function exportFilteredToCsv(filters, columns, onProgress = null) {
    if (!Array.isArray(columns) || !columns.length) {
        throw new Error('columns vazio.');
    }
    const catalogRef = await getActiveCatalogRef();

    // Replica as constraints de fetchCatalogPage (sem paginação)
    const constraints = [];
    if (filters.searchTerm && filters.searchTerm.trim().length >= 3) {
        const term = filters.searchTerm.trim().toLowerCase();
        const f = filters.searchField || 'name';
        const sf = f === 'trade_name' ? 'trade_name_lower'
            : f === 'default_manufacturer' ? 'manufacturer_lower'
                : 'name_lower';
        constraints.push(where(sf, '>=', term));
        constraints.push(where(sf, '<=', term + ''));
        constraints.push(orderBy(sf));
    } else if (filters.sortField) {
        constraints.push(orderBy(filters.sortField, filters.sortDir === 'desc' ? 'desc' : 'asc'));
    } else {
        constraints.push(orderBy('name'));
    }
    if (filters.therapeuticClass && filters.therapeuticClass !== 'all') {
        constraints.push(where('therapeutic_class', '==', filters.therapeuticClass));
    }
    if (filters.controlledOnly)  constraints.push(where('control_type', '!=', ''));
    if (filters.highAlertOnly)   constraints.push(where('is_high_alert', '==', true));
    if (filters.hospitalOnly)    constraints.push(where('hospital_only', '==', true));
    if (filters.aiRequiredOnly)    constraints.push(where('ai_required',     '==', true));
    if (filters.discontinuedOnly)  constraints.push(where('is_discontinued', '==', true));

    // Conta para progress
    let total = 0;
    try {
        const countSnap = await getCountFromServer(query(catalogRef, ...constraints));
        total = countSnap.data().count || 0;
    } catch { /* opcional */ }

    // Header CSV
    const lines = [columns.map(c => _escapeCsv(c.label)).join(',')];

    let cursor = null;
    let scanned = 0;
    while (true) {
        const pageConstraints = [...constraints, limit(EXPORT_BATCH)];
        if (cursor) pageConstraints.push(startAfter(cursor));
        const snap = await getDocs(query(catalogRef, ...pageConstraints));
        if (snap.empty) break;

        snap.docs.forEach(d => {
            const doc = { id: d.id, ...d.data() };
            // Filtro client-side: noPriceOnly (mesmo de fetchCatalogPage)
            if (filters.noPriceOnly &&
                !(doc.base_cost === null || doc.base_cost === undefined || doc.base_cost === 0)) return;

            const row = columns.map(c => _escapeCsv(c.getValue(doc))).join(',');
            lines.push(row);
        });

        scanned += snap.docs.length;
        cursor = snap.docs[snap.docs.length - 1];
        if (onProgress) onProgress(scanned, total);
        if (snap.docs.length < EXPORT_BATCH) break;
    }

    // BOM UTF-8 + linhas
    return '﻿' + lines.join('\r\n');
}
/**
 * Chama a Cloud Function detectDuplicates para a versão ativa do catálogo.
 * @param {string} [versionId] - ID da versão; se omitido, usa a versão ativa.
 */
export async function callDetectDuplicates(versionId = null) {
    const fn = httpsCallable(functions, 'detectDuplicates');
    const result = await fn({ versionId });
    return result.data;
}

/**
 * Chama a Cloud Function markDiscontinued para comparar duas versões.
 * @param {string} newVersionId - ID da nova versão
 * @param {string} oldVersionId - ID da versão anterior
 */
export async function callMarkDiscontinued(newVersionId, oldVersionId) {
    const fn = httpsCallable(functions, 'markDiscontinued');
    const result = await fn({ newVersionId, oldVersionId });
    return result.data;
}

/**
 * Chama extractSingleMedication para extração IA unitária de um medicamento.
 * Timeout estendido para 35 s (a CF tem 30 s de timeout interno).
 *
 * @param {string} versionId      - ID da versão do catálogo
 * @param {string} medicationId   - ID do documento do medicamento
 * @returns {Promise<{success, medicationId, confidence, form, concentration,
 *                    concentration_list, unit_volume, substances, package_factor}>}
 */
export async function callExtractSingleMedication(versionId, medicationId) {
    const fn = httpsCallable(functions, 'extractSingleMedication', { timeout: 35_000 });
    const result = await fn({ versionId, medicationId });
    return result.data;
}
