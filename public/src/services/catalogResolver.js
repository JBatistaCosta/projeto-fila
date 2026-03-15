// src/services/catalogResolver.js
// Resolver centralizado para o catálogo CMED versionado.
// Todos os consumidores (pharmacy, prescription, catalogExplorer) importam daqui
// em vez de referenciar a coleção directamente.

import { db } from '../config/firebase.js';
import {
    collection, doc, getDoc
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// ── Cache ────────────────────────────────────────────────────────
const CACHE_TTL = 5 * 60 * 1000; // 5 minutos
let _cachedRef = null;
let _cachedVersionId = null;
let _cachedVersionNumber = null;
let _cacheTime = 0;

// ── Coleção legacy (fallback durante migração) ──────────────────
const LEGACY_COLLECTION = 'global_medication_catalog';

/**
 * Retorna a referência Firestore da subcoleção `medications`
 * da versão ATIVA do catálogo.
 *
 * Fluxo:
 *  1. Se o cache é válido, retorna imediatamente.
 *  2. Lê `system_config/active_catalog_version` do Firestore.
 *  3. Se version_id === "legacy" (ou doc inexistente), retorna a coleção flat antiga.
 *  4. Caso contrário, retorna `catalog_versions/{versionId}/medications`.
 *
 * @returns {Promise<import('firebase/firestore').CollectionReference>}
 */
export async function getActiveCatalogRef() {
    if (_cachedRef && (Date.now() - _cacheTime < CACHE_TTL)) {
        return _cachedRef;
    }

    try {
        const configDoc = await getDoc(
            doc(db, 'system_config', 'active_catalog_version')
        );

        if (!configDoc.exists()) {
            // Nenhuma versão configurada — usa coleção flat (legacy)
            console.warn('[CatalogResolver] system_config/active_catalog_version não encontrado — usando coleção legacy.');
            _cachedRef = collection(db, LEGACY_COLLECTION);
            _cachedVersionId = 'legacy';
            _cachedVersionNumber = 0;
            _cacheTime = Date.now();
            return _cachedRef;
        }

        const data = configDoc.data();
        const versionId = data.version_id;

        if (!versionId || versionId === 'legacy') {
            _cachedRef = collection(db, LEGACY_COLLECTION);
            _cachedVersionId = 'legacy';
            _cachedVersionNumber = 0;
        } else {
            _cachedRef = collection(db, 'catalog_versions', versionId, 'medications');
            _cachedVersionId = versionId;
            _cachedVersionNumber = data.version_number ?? null;
        }

        _cacheTime = Date.now();
        return _cachedRef;

    } catch (err) {
        console.error('[CatalogResolver] Erro ao resolver versão activa:', err);
        // Fallback seguro: coleção legacy
        _cachedRef = collection(db, LEGACY_COLLECTION);
        _cachedVersionId = 'legacy';
        _cachedVersionNumber = 0;
        _cacheTime = Date.now();
        return _cachedRef;
    }
}

/**
 * Retorna informações sobre a versão activa em cache.
 * @returns {{ versionId: string|null, versionNumber: number|null, isLegacy: boolean }}
 */
export function getActiveVersionInfo() {
    return {
        versionId: _cachedVersionId,
        versionNumber: _cachedVersionNumber,
        isLegacy: _cachedVersionId === 'legacy' || _cachedVersionId === null,
    };
}

/**
 * Invalida o cache, forçando a próxima chamada a `getActiveCatalogRef()`
 * a re-ler do Firestore. Chamar após troca de versão activa.
 */
export function invalidateCache() {
    _cachedRef = null;
    _cachedVersionId = null;
    _cachedVersionNumber = null;
    _cacheTime = 0;
}
