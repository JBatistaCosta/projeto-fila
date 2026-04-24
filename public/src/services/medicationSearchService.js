// src/services/medicationSearchService.js
// Serviço centralizado de busca multi-fonte para medicamentos.
// Suporta dois contextos: 'receita' (ambulatorial) e 'prescricao' (hospitalar).
//
// Prioridade no contexto 'receita':  PESSOAL → INSTITUCIONAL → GLOBAL
// Prioridade no contexto 'prescricao': INSTITUCIONAL apenas (GLOBAL requer modo excepcional)

import { db } from '../config/firebase.js';
import {
    collection, doc, getDoc, getDocs, setDoc, deleteDoc,
    query, where, limit, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getActiveCatalogRef } from './catalogResolver.js';

// ── Constante de limites por fonte ────────────────────────────────────────────
const LIMIT_PERSONAL      = 10;
const LIMIT_REGULAR       = 10;
const LIMIT_INSTITUTIONAL = 10;
const LIMIT_GLOBAL        = 15;

// ═════════════════════════════════════════════════════════════════════════════
// ── BUSCA MULTI-FONTE ─────────────────────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Busca medicamentos com prioridade contextual.
 *
 * @param {string} term           Texto de busca (mínimo 3 chars, normalizado para lowercase)
 * @param {'receita'|'prescricao'} context  Contexto de uso
 * @param {Object} opts
 * @param {string|null}  opts.userId          UID do médico (para favoritos pessoais)
 * @param {string|null}  opts.institutionId   ID da instituição (para padronizados)
 * @param {boolean}      opts.includeGlobal   Se true, inclui catálogo global (modo excepcional no hospitalar)
 * @param {Map}          [opts.favoritesCache]          Cache Map<med_id, favoriteDoc> pré-carregado
 * @param {Set}          [opts.institutionalCache]      Cache Set<med_id> pré-carregado
 * @param {Map}          [opts.regularMedicationsCache] Cache Map<id, data> da coleção medications
 *
 * @returns {Promise<Array<{source: 'personal'|'institutional'|'regular'|'global'|'global_exceptional', data: Object, id: string}>>}
 */
export async function searchMedications(term, context, opts = {}) {
    const {
        userId,
        institutionId,
        includeGlobal = context === 'receita',
        includeRegular = true,
        includeInstitutional = true,
        favoritesCache = null,
        institutionalCache = null,
        regularMedicationsCache = null,
    } = opts;

    const seen = new Set(); // dedup por med_id
    const results = [];

    // ── 1. FAVORITOS PESSOAIS (apenas contexto receita) ───────────────────────
    if (context === 'receita' && userId) {
        const favorites = favoritesCache ?? await loadUserFavorites(userId);
        const termNorm = term.toLowerCase();

        for (const [medId, fav] of favorites.entries()) {
            if (results.filter(r => r.source === 'personal').length >= LIMIT_PERSONAL) break;
            const displayNorm = (fav.display_name || '').toLowerCase();
            if (displayNorm.includes(termNorm)) {
                seen.add(medId);
                results.push({ source: 'personal', id: medId, data: fav });
            }
        }
    }

    // ── 2. PADRONIZADOS DA INSTITUIÇÃO ────────────────────────────────────────
    if (institutionId) {
        const institutionalMeds = institutionalCache ?? await loadInstitutionalStandardizedIds(institutionId);

        if (institutionalMeds.size > 0) {
            try {
                let institutionalCount = 0;
                const termNorm = term.toLowerCase();
                
                for (const [id, data] of institutionalMeds.entries()) {
                    const isCustom = ('brandName' in data) || ('usageCount' in data) || !('trade_name' in data);
                    const sourceName = isCustom ? 'regular' : 'institutional';
                    
                    if (sourceName === 'institutional' && !includeInstitutional) continue;
                    if (sourceName === 'regular' && !includeRegular) continue;
                    
                    // Contagem separada (opcional, mas aqui limitamos ao mix)
                    if (institutionalCount >= LIMIT_INSTITUTIONAL) break;
                    
                    const searchableText = `${data.name || ''} ${data.trade_name || ''} ${data.brandName || ''} ${data.presentation || ''} ${(data.search_terms || []).join(' ')}`.toLowerCase();
                    if (searchableText.includes(termNorm) && !seen.has(id)) {
                        seen.add(id);
                        results.push({ source: sourceName, id, data });
                        institutionalCount++;
                    }
                }
            } catch (err) {
                console.warn('[MedSearch] Erro ao buscar padronizados institucionais:', err.message);
            }
        }
    }

    // ── 3. CATÁLOGO LOCAL DE MEDICAMENTOS (coleção raiz `medications`) ───────
    if (includeRegular) {
        try {
            const localMeds = regularMedicationsCache ?? await loadLocalMedications();
            const termNorm = term.toLowerCase();
            let regularCount = 0;

            for (const [id, data] of localMeds.entries()) {
                if (regularCount >= LIMIT_REGULAR) break;
                const searchableText = `${data.name || ''} ${data.brandName || ''} ${data.trade_name || ''} ${data.presentation || ''} ${data.concentration || ''} ${data.form || ''}`.toLowerCase();
                if (searchableText.includes(termNorm) && !seen.has(id)) {
                    seen.add(id);
                    results.push({ source: 'regular', id, data });
                    regularCount++;
                }
            }
        } catch (err) {
            console.warn('[MedSearch] Erro ao buscar catálogo local medications:', err.message);
        }
    }

    // ── 4. CATÁLOGO GLOBAL ────────────────────────────────────────────────────
    if (includeGlobal) {
        const globalSource = context === 'prescricao' ? 'global_exceptional' : 'global';
        try {
            const globalResults = await _searchGlobalCatalog(term, LIMIT_GLOBAL + seen.size);
            let globalCount = 0;
            for (const { id, data } of globalResults) {
                if (globalCount >= LIMIT_GLOBAL) break;
                if (!seen.has(id)) {
                    seen.add(id);
                    results.push({ source: globalSource, id, data });
                    globalCount++;
                }
            }
        } catch (err) {
            console.warn('[MedSearch] Erro ao buscar catálogo global:', err.message);
        }
    }

    return results;
}

// ═════════════════════════════════════════════════════════════════════════════
// ── FAVORITOS PESSOAIS ────────────────────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Carrega todos os favoritos do médico em um Map<med_id, favoriteData>.
 * Use para cache local na sessão do modal.
 *
 * @param {string} userId
 * @returns {Promise<Map<string, Object>>}
 */
export async function loadUserFavorites(userId) {
    const favMap = new Map();
    if (!userId) return favMap;
    try {
        // Garante que o token de autenticação está propagado para o Firestore antes
        // da query. Sem isso, há um gap de ~200ms após o login em que request.auth
        // é null nas Security Rules, causando "Missing or insufficient permissions".
        const auth = getAuth();
        if (auth.currentUser) await auth.currentUser.getIdToken(/* forceRefresh */ false);

        const snap = await getDocs(collection(db, 'user_profiles', userId, 'medication_favorites'));
        snap.forEach(d => favMap.set(d.id, { ...d.data(), _favId: d.id }));
    } catch (err) {
        console.warn('[MedSearch] Não foi possível carregar favoritos:', err.message);
    }
    return favMap;
}

/**
 * Adiciona um medicamento aos favoritos do médico.
 *
 * @param {string} userId
 * @param {string} medId          ID do medicamento no catálogo global
 * @param {Object} medData        Dados do medicamento (name, trade_name, concentration, form)
 * @param {string|null} customPosology  Posologia personalizada (opcional)
 * @param {string|null} customNotes     Notas pessoais (opcional)
 */
export async function addToFavorites(userId, medId, medData, customPosology = null, customNotes = null) {
    if (!userId || !medId) throw new Error('userId e medId são obrigatórios.');
    const favRef = doc(db, 'user_profiles', userId, 'medication_favorites', medId);
    await setDoc(favRef, {
        med_id:          medId,
        display_name:    medData.trade_name || medData.name || '',
        concentration:   medData.concentration || null,
        form:            medData.form || null,
        custom_posology: customPosology,
        custom_notes:    customNotes,
        added_at:        serverTimestamp(),
    }, { merge: true });
}

/**
 * Remove um medicamento dos favoritos do médico.
 *
 * @param {string} userId
 * @param {string} medId
 */
export async function removeFromFavorites(userId, medId) {
    if (!userId || !medId) return;
    await deleteDoc(doc(db, 'user_profiles', userId, 'medication_favorites', medId));
}

// ═════════════════════════════════════════════════════════════════════════════
// ── PADRONIZADOS DA INSTITUIÇÃO ───────────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Carrega os itens padronizados pela instituição (retorna Map<med_id, data>).
 * Use para cache local na sessão do modal.
 * Mantém o mesmo nome da função por retrocompatibilidade de export.
 *
 * @param {string} institutionId
 * @returns {Promise<Map<string, Object>>}
 */
export async function loadInstitutionalStandardizedIds(institutionId) {
    const medMap = new Map();
    if (!institutionId) return medMap;
    try {
        const snap = await getDocs(
            collection(db, 'institutions', institutionId, 'standardized_medications')
        );
        snap.forEach(d => medMap.set(d.id, d.data()));
    } catch (err) {
        console.warn('[MedSearch] Não foi possível carregar padronizados:', err.message);
    }
    return medMap;
}

/**
 * Verifica se um medicamento está padronizado na instituição.
 *
 * @param {string} institutionId
 * @param {string} medId
 * @returns {Promise<boolean>}
 */
export async function isInstitutionalStandardized(institutionId, medId) {
    if (!institutionId || !medId) return false;
    try {
        const snap = await getDoc(
            doc(db, 'institutions', institutionId, 'standardized_medications', medId)
        );
        return snap.exists();
    } catch {
        return false;
    }
}

// ═════════════════════════════════════════════════════════════════════════════
// ── CATÁLOGO LOCAL DE MEDICAMENTOS (coleção raiz `medications`) ───────────────
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Carrega todos os documentos da coleção raiz `medications` (Catálogo de Medicamentos
 * da gestão local) em um Map<doc_id, data>.
 * Use para cache local na sessão do modal.
 *
 * @returns {Promise<Map<string, Object>>}
 */
export async function loadLocalMedications() {
    const medMap = new Map();
    try {
        const snap = await getDocs(collection(db, 'medications'));
        snap.forEach(d => medMap.set(d.id, d.data()));
    } catch (err) {
        console.warn('[MedSearch] Não foi possível carregar catálogo local medications:', err.message);
    }
    return medMap;
}

// ═════════════════════════════════════════════════════════════════════════════
// ── BUSCA NO CATÁLOGO GLOBAL (interno) ───────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Executa uma query no catálogo global activo (versionado ou legacy).
 * Reutiliza o padrão existente em PrescriptionModal.js e HospitalPrescriptionModal.js.
 *
 * @param {string} term    Termo de busca (lowercase)
 * @param {number} limitN  Limite de resultados Firestore
 * @returns {Promise<Array<{id: string, data: Object}>>}
 */
async function _searchGlobalCatalog(term, limitN = 30) {
    const catalogRef = await getActiveCatalogRef();

    // array-contains só suporta um elemento — usa a primeira palavra ≥ 3 chars
    const words = term.split(/\s+/).filter(w => w.length >= 3);
    const searchWord = words[0] || term;

    const q = query(catalogRef, where('search_terms', 'array-contains', searchWord), limit(limitN));
    const snap = await getDocs(q);
    let docs = snap.docs;

    // Fallback: quando array-contains retorna zero (palavra parcial digitada),
    // tenta range query no campo name — cobre tanto lowercase quanto UPPERCASE (CMED).
    if (docs.length === 0 && searchWord.length >= 3) {
        const mkRange = (prefix) => query(
            catalogRef,
            where('name', '>=', prefix),
            where('name', '<=', prefix + ''),
            limit(limitN)
        );
        const [rLow, rUp] = await Promise.all([
            getDocs(mkRange(searchWord)).catch(() => ({ docs: [] })),
            getDocs(mkRange(searchWord.toUpperCase())).catch(() => ({ docs: [] })),
        ]);
        const seenIds = new Set();
        docs = [...rLow.docs, ...rUp.docs].filter(d => {
            if (seenIds.has(d.id)) return false;
            seenIds.add(d.id);
            return true;
        });
    }

    // Filtragem client-side para múltiplas palavras
    if (words.length > 1) {
        docs = docs.filter(d => {
            const v = d.data();
            const fullText = `${v.name || ''} ${v.trade_name || ''} ${v.presentation || ''}`.toLowerCase();
            return words.every(w => fullText.includes(w));
        });
    }

    return docs.map(d => ({ id: d.id, data: d.data() }));
}
