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
import { profileToMedData, PROFILE_FIELD_PREFIX } from '../utils/profileAdapter.js';
import { resolveControlType } from '../utils/controlType.js';
import { planTextSearch, matchesAllWords, normalizeToken } from '../utils/catalogTextSearch.js';
import { queryTermFor, genericPresentations } from '../utils/genericSearch.js';
import { tokenize, rankByQuery, scoreFields, medFields, queryWordVariants, prefixKeys } from '../utils/medFuzzy.js';

export { resolveControlType };

// ── Constante de limites por fonte ────────────────────────────────────────────
const LIMIT_PERSONAL     = 10;
const LIMIT_INSTITUTIONAL = 10;
const LIMIT_GLOBAL        = 40;
// Documentos lidos do catálogo por busca (ex.: "gentamicina"): o Firestore devolve em ordem de código, sem relevância;
// lê bastante e ordena no cliente, senão os primeiros por código escondem os mais relevantes.
const SINGLE_WORD_FETCH   = 300;
// Busca global com várias palavras: documentos lidos por consulta e nº máximo de palavras tentadas
const MULTI_WORD_FETCH       = 100;
const MULTI_WORD_MAX_QUERIES = 3;
// Busca tolerante a erro (fallback): documentos lidos por consulta e tamanho do prefixo
const FUZZY_FETCH  = 100;
const FUZZY_PREFIX = 3;
// Só tenta a busca tolerante no catálogo global se a busca exata trouxe menos que isto
const FUZZY_TRIGGER = 5;
// Nota mínima (0-100, ver utils/medFuzzy.js) para um item aparecer na busca tolerante
const FUZZY_MIN_SCORE = 50;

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
 * @param {Map}          [opts.favoritesCache]     Cache Map<med_id, favoriteDoc> pré-carregado
 * @param {Set}          [opts.institutionalCache] Cache Set<med_id> pré-carregado
 *
 * @returns {Promise<Array<{source: 'personal'|'institutional'|'global'|'global_exceptional', data: Object, id: string}>>}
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
    } = opts;

    const seen = new Set(); // dedup por med_id
    const results = [];

    // ── 1. FAVORITOS PESSOAIS (apenas contexto receita) ───────────────────────
    if (context === 'receita' && userId) {
        const favorites = favoritesCache ?? await loadUserFavorites(userId);
        const termNorm = term.toLowerCase();

        // Tolerante: sem acento, palavras em qualquer ordem, erro de digitação e nome comercial OU princípio ativo
        const ranked = rankFavorites([...favorites.entries()], term, termNorm);
        for (const [medId, fav] of ranked.slice(0, LIMIT_PERSONAL)) {
            seen.add(medId);
            results.push({ source: 'personal', id: medId, data: fav });
        }
    }

    // ── 2. PADRONIZADOS DA INSTITUIÇÃO ────────────────────────────────────────
    if (institutionId) {
        const institutionalMeds = institutionalCache ?? await loadInstitutionalStandardizedIds(institutionId);

        if (institutionalMeds.size > 0) {
            try {
                let institutionalCount = 0;
                const termNorm = term.toLowerCase();
                const queryTokens = tokenize(term);

                // Pontua cada item (exato por trecho OU tolerante a erro) e mostra os mais relevantes primeiro
                const matches = [];
                for (const [id, data] of institutionalMeds.entries()) {
                    const isCustom = ('brandName' in data) || ('usageCount' in data) || !('trade_name' in data);
                    const sourceName = isCustom ? 'regular' : 'institutional';

                    if (sourceName === 'institutional' && !includeInstitutional) continue;
                    if (sourceName === 'regular' && !includeRegular) continue;
                    if (seen.has(id)) continue;

                    const searchableText = `${data.name || ''} ${data.trade_name || ''} ${data.brandName || ''} ${data.presentation || ''} ${data.concentration || ''} ${data.form || ''} ${data.atcCode || ''} ${data.tussCode || ''} ${data.therapeutic_class || ''} ${(data.contraindications || []).join(' ')} ${(data.interactions || []).join(' ')} ${(data.search_terms || []).join(' ')}`.toLowerCase();
                    const exact = searchableText.includes(termNorm);
                    const score = scoreFields(queryTokens, medFields(data));
                    if (!exact && score < FUZZY_MIN_SCORE) continue;
                    matches.push({ id, data, sourceName, score: score + (exact ? 5 : 0) });
                }
                matches.sort((x, y) => y.score - x.score);

                for (const { id, data, sourceName } of matches) {
                    if (institutionalCount >= LIMIT_INSTITUTIONAL) break;
                    seen.add(id);
                    results.push({ source: sourceName, id, data });
                    institutionalCount++;
                }
            } catch (err) {
                console.warn('[MedSearch] Erro ao buscar padronizados institucionais:', err.message);
            }
        }
    }

    // ── 3. CATÁLOGO GLOBAL ────────────────────────────────────────────────────
    if (includeGlobal) {
        const globalSource = context === 'prescricao' ? 'global_exceptional' : 'global';
        try {
            // lê mais que o limite exibido: a relevância é decidida aqui no cliente (sortByRelevance) e só então se corta em LIMIT_GLOBAL
            const exactResults = await _searchGlobalCatalog(term, Math.max(LIMIT_GLOBAL + seen.size, SINGLE_WORD_FETCH));
            let globalResults = exactResults;
            // Pouca coisa achada: tenta de novo tolerando erro de digitação, som parecido e acento
            if (exactResults.length < FUZZY_TRIGGER && !/^\d+$/.test(term.trim())) {
                try {
                    const fuzzy = await searchGlobalCatalogFuzzy(term, LIMIT_GLOBAL + seen.size);
                    const ids = new Set(exactResults.map(r => r.id));
                    globalResults = [...exactResults, ...fuzzy.filter(r => !ids.has(r.id))];
                } catch (err) {
                    console.warn('[MedSearch] Busca tolerante indisponível:', err.message);
                }
            }
            globalResults = sortByRelevance(globalResults, term);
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

// ── Catálogo interno de ativos/associações (active_catalog) ─────────────────
const CATALOG_TTL = 10 * 60 * 1000;
let _catalogPromise = null;
let _catalogAt = 0;

/** Fichas do catálogo interno (cerca de 2 mil, pequenas); guardadas na memória por alguns minutos. Falha = lista vazia. */
export function loadActiveCatalog() {
    if (_catalogPromise && Date.now() - _catalogAt < CATALOG_TTL) return _catalogPromise;
    _catalogAt = Date.now();
    _catalogPromise = getDocs(collection(db, 'active_catalog'))
        .then((snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() })))
        .catch((err) => {
            console.warn('[MedSearch] Catálogo de ativos indisponível:', err.message);
            _catalogAt = 0;
            return [];
        });
    return _catalogPromise;
}

/** Apresentações distintas (concentração + forma + volume) de um ativo ou associação do catálogo. */
export async function searchGenericPresentations(entry, limitN = SINGLE_WORD_FETCH) {
    const products = await searchGlobalCatalog(queryTermFor(entry), limitN);
    return genericPresentations(entry, products);
}

/** Favoritos que casam com a busca (trecho exato do nome OU busca tolerante), os mais relevantes primeiro. */
function rankFavorites(entries, term, termNorm) {
    const queryTokens = tokenize(term);
    return entries
        .map(([id, fav]) => {
            const exact = (fav.display_name || '').toLowerCase().includes(termNorm);
            return { entry: [id, fav], score: scoreFields(queryTokens, medFields(fav)) + (exact ? 5 : 0), exact };
        })
        .filter(r => r.exact || r.score >= FUZZY_MIN_SCORE)
        .sort((a, b) => b.score - a.score)
        .map(r => r.entry);
}

/** Resultados do catálogo global ordenados pela relevância (nome comercial/princípio ativo antes de apresentação). */
function sortByRelevance(results, term) {
    const q = tokenize(term);
    return results
        .map((r, i) => ({ r, i, score: scoreFields(q, medFields(r.data)) }))
        // empate de nota: nome mais curto primeiro (medicamento de um princípio ativo antes das combinações)
        .sort((a, b) => b.score - a.score || String(a.r.data?.name || '').length - String(b.r.data?.name || '').length || a.i - b.i)
        .map(x => x.r);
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
        med_id:             medId,
        display_name:       medData.trade_name || medData.name || '',
        name:               medData.name || null,
        trade_name:         medData.trade_name || null,
        concentration:      medData.concentration || null,
        form:               medData.form || null,
        packaging_expanded: medData.packaging_expanded || null,
        registro_anvisa:    medData.registro_anvisa || null,
        control_type:       resolveControlType(medData) || null,
        therapeutic_class:  medData.therapeutic_class || null,
        is_high_alert:      medData.is_high_alert || false,
        custom_posology:    customPosology,
        custom_notes:       customNotes,
        added_at:           serverTimestamp(),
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
// ── BUSCA NO CATÁLOGO GLOBAL ──────────────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════

// ── Fonte da busca: catálogo RegexMed (perfis) com plano B na CMED ───────────
// A busca lê `medication_profiles` (nome do sistema, só itens ativos). Se a coleção estiver vazia, der erro
// ou a busca não achar nada, usa a versão CMED ativa como antes.
const PROFILES_COLLECTION = 'medication_profiles';
const SOURCE_TTL = 5 * 60 * 1000;
let _profilesAvailable = null;   // null = ainda não checou
let _profilesCheckedAt = 0;

async function profilesAvailable() {
    if (_profilesAvailable !== null && Date.now() - _profilesCheckedAt < SOURCE_TTL) return _profilesAvailable;
    try {
        const snap = await getDocs(query(collection(db, PROFILES_COLLECTION), limit(1)));
        _profilesAvailable = !snap.empty;
    } catch (err) {
        console.warn('[MedSearch] Catálogo RegexMed indisponível, usando CMED:', err.message);
        _profilesAvailable = false;
    }
    _profilesCheckedAt = Date.now();
    return _profilesAvailable;
}

async function getSearchSources() {
    const cmed = { ref: await getActiveCatalogRef(), prefix: '', adapt: (data) => data };
    if (!(await profilesAvailable())) return [cmed];
    const profiles = { ref: collection(db, PROFILES_COLLECTION), prefix: PROFILE_FIELD_PREFIX, adapt: profileToMedData };
    return [profiles, cmed];
}

/** Roda a busca na primeira fonte que achar algo; erro ou resultado vazio passa para a próxima. */
async function searchWithFallback(run) {
    const sources = await getSearchSources();
    let last = [];
    for (let i = 0; i < sources.length; i++) {
        try {
            last = await run(sources[i]);
            if (last.length > 0) return last;
        } catch (err) {
            if (i === sources.length - 1) throw err;
            console.warn('[MedSearch] Falha no catálogo RegexMed, usando CMED:', err.message);
        }
    }
    return last;
}

/** Lê os documentos de uma consulta já no formato plano; perfis inativos ficam de fora. */
function readDocs(snap, src, matchType) {
    const out = [];
    for (const d of snap.docs) {
        const data = src.adapt(d.data());
        if (data) out.push({ id: d.id, data, matchType });
    }
    return out;
}

/**
 * Detecta o tipo de pesquisa com base no termo digitado.
 * @param {string} term
 * @returns {'ean'|'anvisa'|'text'}
 */
export function detectSearchType(term) {
    const t = term.trim();
    if (/^\d{12,14}$/.test(t)) return 'ean';          // EAN-13 / GTIN (12-14 dígitos)
    if (/^\d{6,11}$/.test(t))  return 'anvisa';        // Registro ANVISA (6-11 dígitos)
    return 'text';
}

/**
 * Executa uma query no catálogo global activo (versionado ou legacy).
 * Suporta busca por: nome comercial, substância, EAN (GTIN), Registro ANVISA.
 *
 * @param {string} term    Termo de busca
 * @param {number} limitN  Limite de resultados Firestore
 * @returns {Promise<Array<{id: string, data: Object, matchType: 'ean'|'anvisa'|'text'}>>}
 */
export function searchGlobalCatalog(term, limitN = 30) {
    return searchWithFallback((src) => searchGlobalCatalogIn(src, term, limitN));
}

async function searchGlobalCatalogIn(src, term, limitN) {
    const catalogRef = src.ref;
    const f = (name) => src.prefix + name;
    const termTrimmed = term.trim();
    const searchType = detectSearchType(termTrimmed);

    // ── Busca numérica: EAN + Registro ANVISA em paralelo ─────────────────────
    if (searchType === 'ean' || searchType === 'anvisa') {
        const queries = [];

        if (searchType === 'ean') {
            // EAN-13: busca exata no array ean_list
            queries.push(
                getDocs(query(catalogRef, where(f('ean_list'), 'array-contains', termTrimmed), limit(limitN)))
                    .then(snap => readDocs(snap, src, 'ean'))
                    .catch(() => [])
            );
        }

        // Registro ANVISA: prefixo (cobre tanto busca parcial quanto total)
        queries.push(
            getDocs(query(
                catalogRef,
                where(f('registro_anvisa'), '>=', termTrimmed),
                where(f('registro_anvisa'), '<=', termTrimmed + ''),
                limit(limitN)
            ))
                .then(snap => readDocs(snap, src, 'anvisa'))
                .catch(() => [])
        );

        const resultSets = await Promise.all(queries);
        const seen = new Set();
        const merged = [];
        for (const set of resultSets) {
            for (const item of set) {
                if (!seen.has(item.id)) {
                    seen.add(item.id);
                    merged.push(item);
                }
            }
        }
        return merged;
    }

    // ── Busca textual: nome comercial / substância / forma ────────────────────
    // Firestore aceita um só `array-contains` por consulta: consultamos por uma palavra
    // (a mais rara, ver planTextSearch) e filtramos as demais no cliente.
    const { words, candidates } = planTextSearch(termTrimmed);
    if (candidates.length === 0) {
        const fallback = normalizeToken(termTrimmed);   // termos curtos (<3 letras)
        if (!fallback) return [];
        const snap = await getDocs(query(catalogRef, where(f('search_terms'), 'array-contains', fallback), limit(limitN)));
        return readDocs(snap, src, 'text');
    }

    // Uma só palavra: sem filtro extra. Várias: busca mais documentos que o limite, pois o filtro descarta parte deles.
    const multiWord = words.length > 1;
    const fetchN = multiWord ? Math.max(limitN, MULTI_WORD_FETCH) : limitN;

    const results = [];
    const seen = new Set();
    for (const word of candidates.slice(0, multiWord ? MULTI_WORD_MAX_QUERIES : 1)) {
        const snap = await getDocs(query(catalogRef, where(f('search_terms'), 'array-contains', word), limit(fetchN)));

        for (const d of snap.docs) {
            if (seen.has(d.id)) continue;
            const data = src.adapt(d.data());
            if (!data) continue;
            if (multiWord && !matchesAllWords(data, words)) continue;
            seen.add(d.id);
            results.push({ id: d.id, data, matchType: 'text' });
        }

        // Já há resultados suficientes, ou a consulta trouxe tudo o que existia e nada mais a tentar
        const hitCap = snap.size >= fetchN;
        if (!multiWord || results.length >= limitN || (results.length > 0 && !hitCap)) break;
    }

    return results.slice(0, limitN);
}

// Mantém alias interno para não quebrar chamadas legadas dentro deste arquivo
async function _searchGlobalCatalog(term, limitN = 30) {
    return searchGlobalCatalog(term, limitN);
}

// ── Busca tolerante a erro no catálogo global ────────────────────────────────

let _vocabularyPromise = null;
/** Vocabulário de princípios ativos (carregado só na primeira busca tolerante). */
function loadVocabulary() {
    _vocabularyPromise ??= import('../data/medVocabulary.js').then(m => m.MED_VOCABULARY).catch(() => []);
    return _vocabularyPromise;
}

/**
 * Busca no catálogo global tolerando erro de digitação, acento e grafia que soa igual.
 * O Firestore só acha palavra EXATA em `search_terms`, então:
 *   1) palavras parecidas do vocabulário (sibutamina → sibutramina) entram numa consulta `array-contains-any`;
 *   2) nomes comerciais digitados com erro depois das primeiras letras (donarem → Donaren) vêm por prefixo
 *      em `trade_name_lower` / `name_lower`;
 *   3) tudo é pontuado no cliente (`rankByQuery`): precisam casar todas as palavras digitadas.
 *
 * @param {string} term
 * @param {number} limitN
 * @returns {Promise<Array<{id: string, data: Object, matchType: 'fuzzy'}>>}
 */
export function searchGlobalCatalogFuzzy(term, limitN = 30) {
    return searchWithFallback((src) => searchGlobalCatalogFuzzyIn(src, term, limitN));
}

async function searchGlobalCatalogFuzzyIn(src, term, limitN) {
    const tokens = tokenize(term).filter(t => t.length >= 3 && !/^\d+$/.test(t));
    if (!tokens.length) return [];
    const catalogRef = src.ref;
    const vocabulary = await loadVocabulary();

    // palavra mais longa = mais característica (as demais são conferidas no cliente)
    const main = [...tokens].sort((a, b) => b.length - a.length)[0];
    const words = queryWordVariants(main, vocabulary, 10);

    const queries = [
        getDocs(query(catalogRef, where(src.prefix + 'search_terms', 'array-contains-any', words), limit(FUZZY_FETCH))),
    ];
    for (const field of [src.prefix + 'trade_name_lower', src.prefix + 'name_lower']) {
        for (const key of prefixKeys(main, FUZZY_PREFIX).slice(0, 3)) {
            queries.push(getDocs(query(catalogRef, where(field, '>=', key), where(field, '<=', key + '\uf8ff'), limit(FUZZY_FETCH))));
        }
    }
    const snaps = await Promise.allSettled(queries);

    const byId = new Map();
    for (const r of snaps) {
        if (r.status !== 'fulfilled') continue;
        for (const it of readDocs(r.value, src, 'fuzzy')) if (!byId.has(it.id)) byId.set(it.id, it);
    }
    return rankByQuery([...byId.values()], term, (x) => medFields(x.data), { limit: limitN, minScore: FUZZY_MIN_SCORE })
        .map(r => r.item);
}
