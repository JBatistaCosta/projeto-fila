// src/services/medicationProfileService.js
// Wrapper Firestore para a camada de enriquecimento clínico.
// Coleções: medication_profiles, substance_groups, ai_usage_logs.

import { app, db, auth, storage, functions } from '../config/firebase.js';
import {
    doc, getDoc, getDocs, setDoc, updateDoc, collection, query, where,
    orderBy, limit, startAfter, startAt, endAt, serverTimestamp, arrayUnion, deleteField,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { httpsCallable, getFunctions } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";

// fetchBulaAnvisa está deployada em us-central1 (não southamerica-east1)
const functionsUsCentral = getFunctions(app, 'us-central1');
import { ref as storageRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js";

const PAGE_SIZE = 50;

// ── Helpers de path ──────────────────────────────────────────────────────────
const profilesCol = () => collection(db, 'medication_profiles');
const groupsCol   = () => collection(db, 'substance_groups');
const logsCol     = () => collection(db, 'ai_usage_logs');
const aiSettingsRef = () => doc(db, 'system_config', 'ai_settings');

// ─────────────────────────────────────────────────────────────────────────────
// Profiles
// ─────────────────────────────────────────────────────────────────────────────

export async function getProfile(medId) {
    const snap = await getDoc(doc(profilesCol(), medId));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/** Listagem paginada com filtros simples. Cursor = último doc da página anterior. */
export async function listProfiles({ filters = {}, cursor = null, pageSize = PAGE_SIZE } = {}) {
    // ── Busca por texto (princípio ativo OU nome comercial) ────────────────
    // Estratégia: 3 queries paralelas (name_lower, trade_name_lower, search_terms)
    // + dedupe. Necessário porque Firestore não suporta OR nativo entre campos.
    if (filters.substancePrefix) {
        const q = String(filters.substancePrefix).toLowerCase().trim();
        if (!q) {
            // segue para a query padrão
        } else {
            const end = q + '';

            const byName = query(profilesCol(),
                orderBy('cmed.name_lower'),
                startAt(q), endAt(end),
                limit(pageSize)
            );
            const byTrade = query(profilesCol(),
                orderBy('cmed.trade_name_lower'),
                startAt(q), endAt(end),
                limit(pageSize)
            );
            // array-contains: matches tokens individuais (ex: "ondansetrona" em "Cloridrato De Ondansetrona")
            const byTerms = query(profilesCol(),
                where('cmed.search_terms', 'array-contains', q),
                limit(pageSize)
            );

            const [s1, s2, s3] = await Promise.all([
                getDocs(byName).catch(() => ({ docs: [] })),
                getDocs(byTrade).catch(() => ({ docs: [] })),
                getDocs(byTerms).catch(() => ({ docs: [] })),
            ]);

            const seen = new Map();
            [...s1.docs, ...s2.docs, ...s3.docs].forEach(d => {
                if (!seen.has(d.id)) seen.set(d.id, { id: d.id, ...d.data() });
            });
            const items = Array.from(seen.values()).slice(0, pageSize);
            return { items, cursor: null, hasMore: false };
        }
    }

    const constraints = [];
    if (filters.enrichmentStatus) {
        constraints.push(where('enrichment_status', '==', filters.enrichmentStatus));
    }
    if (filters.therapeuticClass) {
        constraints.push(where('cmed.therapeutic_class', '==', filters.therapeuticClass));
    }
    if (filters.controlType) {
        constraints.push(where('cmed.control_type', '==', filters.controlType));
    }
    if (filters.substanceGroupId) {
        constraints.push(where('substance_group_id', '==', filters.substanceGroupId));
    }
    constraints.push(orderBy('updated_at', 'desc'));
    if (cursor) constraints.push(startAfter(cursor));
    constraints.push(limit(pageSize));

    const snap = await getDocs(query(profilesCol(), ...constraints));
    return {
        items: snap.docs.map(d => ({ id: d.id, ...d.data() })),
        cursor: snap.docs[snap.docs.length - 1] || null,
        hasMore: snap.size === pageSize,
    };
}

/**
 * Lê o profile + substance_group e retorna a "view mesclada" para a UI.
 * Resolve overrides em product_specific.clinical_override que vencem o grupo.
 */
export async function getProfileMerged(medId) {
    const profile = await getProfile(medId);
    if (!profile) return null;
    let group = null;
    if (profile.substance_group_id) {
        group = await getSubstanceGroup(profile.substance_group_id);
    }
    const groupClinical   = group?.clinical || {};
    const overrideClinical = profile.product_specific?.clinical_override || {};
    const mergedClinical   = { ...groupClinical, ...overrideClinical };

    return {
        profile,
        group,
        merged: {
            clinical: mergedClinical,
            treatment_protocols: group?.treatment_protocols || [],
        },
    };
}

/**
 * Persiste mudanças no profile (apenas product_specific* e references*).
 * Adiciona entrada em edit_history com user e timestamp.
 */
export async function updateProfile(medId, patch, { fieldsChanged = [], note = null } = {}) {
    const userUid = auth.currentUser?.uid || null;
    const userName = auth.currentUser?.displayName || auth.currentUser?.email || 'desconhecido';
    const cleaned = { ...patch, updated_at: serverTimestamp() };
    cleaned.edit_history = arrayUnion({
        user_uid: userUid,
        user_name: userName,
        at: new Date(),  // serverTimestamp() não funciona dentro de arrayUnion
        fields: fieldsChanged,
        note: note || null,
    });
    await setDoc(doc(profilesCol(), medId), cleaned, { merge: true });
}

/**
 * Ativos por componente (regexmed.ativos) editados à mão. `ativos_origem: 'manual'` impede o Sync de sobrescrever.
 * `ativos` já vem validado por montarAtivos (utils/ativosManual.js).
 */
export async function salvarAtivosManual(medId, ativos) {
    await updateProfile(medId, {
        regexmed: { ativos, ativos_origem: 'manual', ativos_confianca: 'manual' },
    }, { fieldsChanged: ['regexmed.ativos'], note: 'ativos editados manualmente' });
}

/** Devolve os ativos ao automático: apaga o que está gravado e o próximo Sync recalcula pela regra. */
export async function voltarAtivosAutomatico(medId) {
    await updateProfile(medId, {
        regexmed: { ativos: deleteField(), ativos_origem: deleteField(), ativos_confianca: deleteField() },
    }, { fieldsChanged: ['regexmed.ativos'], note: 'ativos devolvidos ao automático' });
}

/** Faz upload da bula PDF para Cloud Storage e atualiza o profile. */
export async function uploadBula(medId, file) {
    if (!file) throw new Error('Arquivo obrigatório.');
    if (file.type !== 'application/pdf') throw new Error('Apenas PDF é aceito.');
    if (file.size > 10 * 1024 * 1024) throw new Error('Tamanho máximo 10MB.');

    const fileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `bulas/${medId}/${Date.now()}_${fileName}`;
    const ref  = storageRef(storage, path);
    await uploadBytes(ref, file, { contentType: 'application/pdf' });
    const url = await getDownloadURL(ref);

    await updateProfile(medId, {
        product_specific: {
            bula_url:         url,
            bula_uploaded_at: serverTimestamp(),
            bula_filename:    fileName,
        },
    }, { fieldsChanged: ['product_specific.bula_url'] });

    return { url, filename: fileName };
}

// ─────────────────────────────────────────────────────────────────────────────
// Substance Groups
// ─────────────────────────────────────────────────────────────────────────────

export async function getSubstanceGroup(groupId) {
    const snap = await getDoc(doc(groupsCol(), groupId));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function listSubstanceGroups({ filters = {}, cursor = null, pageSize = PAGE_SIZE } = {}) {
    const constraints = [];
    if (filters.enrichmentStatus) {
        constraints.push(where('enrichment_status', '==', filters.enrichmentStatus));
    }
    if (filters.substancePrefix) {
        // requer índice; usa orderBy substance + range para prefix-search
        constraints.push(orderBy('substance'));
        constraints.push(startAt(filters.substancePrefix));
        constraints.push(endAt(filters.substancePrefix + ''));
    } else {
        constraints.push(orderBy('member_count', 'desc'));
    }
    if (cursor) constraints.push(startAfter(cursor));
    constraints.push(limit(pageSize));

    const snap = await getDocs(query(groupsCol(), ...constraints));
    return {
        items: snap.docs.map(d => ({ id: d.id, ...d.data() })),
        cursor: snap.docs[snap.docs.length - 1] || null,
        hasMore: snap.size === pageSize,
    };
}

export async function updateSubstanceGroup(groupId, patch, { fieldsChanged = [], note = null } = {}) {
    const userUid = auth.currentUser?.uid || null;
    const userName = auth.currentUser?.displayName || auth.currentUser?.email || 'desconhecido';
    const cleaned = { ...patch, updated_at: serverTimestamp() };
    cleaned.edit_history = arrayUnion({
        user_uid: userUid,
        user_name: userName,
        at: new Date(),
        fields: fieldsChanged,
        note: note || null,
    });
    await setDoc(doc(groupsCol(), groupId), cleaned, { merge: true });
}

// ─────────────────────────────────────────────────────────────────────────────
// Referências (product-level ou group-level)
// ─────────────────────────────────────────────────────────────────────────────

export async function addReference(target, id, ref) {
    const target_doc = target === 'group'
        ? doc(groupsCol(), id)
        : doc(profilesCol(), id);
    await updateDoc(target_doc, {
        references: arrayUnion({
            id: ref.id || `ref_${Date.now()}`,
            citation: ref.citation || '',
            source:   ref.source || 'Outro',
            url:      ref.url || null,
            year:     ref.year || null,
            fields_covered: Array.isArray(ref.fields_covered) ? ref.fields_covered : [],
            created_at: new Date(),
        }),
        updated_at: serverTimestamp(),
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// AI Settings
// ─────────────────────────────────────────────────────────────────────────────

export async function getAiSettings() {
    const snap = await getDoc(aiSettingsRef());
    return snap.exists() ? snap.data() : null;
}

export async function updateAiSettings(patch) {
    await setDoc(aiSettingsRef(), { ...patch, updated_at: serverTimestamp() }, { merge: true });
}

// ─────────────────────────────────────────────────────────────────────────────
// Callables
// ─────────────────────────────────────────────────────────────────────────────

const _syncCallable    = httpsCallable(functions, 'syncMedicationProfiles', { timeout: 10_000 });
const _enrichCallable  = httpsCallable(functions, 'enrichMedicationProfile');
const _batchCallable   = httpsCallable(functions, 'enrichBatch');
const _saveCallable    = httpsCallable(functions, 'saveAiSuggestions');

/**
 * Fire-and-forget: cria o doc de tracking, dispara a CF com timeout curto
 * (CF continua rodando ~3 min no backend) e retorna { runId } imediatamente.
 * Use watchBatchRun(runId, cb) para monitorar o progresso em tempo real.
 */
export async function syncProfilesStart({ versionId = null } = {}) {
    const runId = `profsync_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    // Pré-cria doc para o watchBatchRun começar a escutar antes da CF responder
    await setDoc(doc(db, 'etl_runs', runId), {
        type:       'profiles_sync',
        version_id: versionId,
        status:     'pending',
        created_at: serverTimestamp(),
    });

    // Dispara sem aguardar — browser-side timeout é esperado
    _syncCallable({ versionId, runId }).catch(err => {
        console.warn('[syncProfilesStart] Browser timeout (CF continua no backend):', err.message);
    });

    return { runId };
}

/** @deprecated Use syncProfilesStart() + watchBatchRun() — este bloqueia ~176s */
export async function syncProfiles({ versionId = null, runId = null } = {}) {
    const result = await _syncCallable({ versionId, runId });
    return result.data;
}

/**
 * Pede sugestão IA para um campo (ou conjunto pequeno de campos) de um alvo.
 * Não persiste — UI revisa e aprova depois via saveAiSuggestions.
 */
export async function enrichField(target, id, fields, { provider = 'auto', bulaText = null } = {}) {
    const result = await _enrichCallable({ target, id, fields, provider, bulaText });
    return result.data;
}

/**
 * Inicia um job em lote escalonado. Retorna { runId } imediatamente — UI pode
 * escutar etl_runs/{runId} para progresso real-time.
 */
export async function enrichBatchStart(targets, stages, { provider = 'auto' } = {}) {
    const result = await _batchCallable({ targets, stages, provider });
    return result.data;
}

/** Promove sugestões aprovadas para campos definitivos. */
export async function saveAiSuggestions(target, id, suggestions, { reject_paths = [], references_to_add = [], source = 'manual_ai' } = {}) {
    const result = await _saveCallable({ target, id, suggestions, reject_paths, references_to_add, source });
    return result.data;
}

/**
 * Lista todos os documentos (profiles e groups) com pending_ai_review_count > 0,
 * ordenado por updated_at desc. Retorna { items: [{collection, id, data}] }.
 */
export async function listPendingReview({ pageSize = 50, cursor = null } = {}) {
    const query_ = (await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js"));
    const { query, where, orderBy, limit, startAfter, getDocs, collection } = query_;

    const fetchFrom = async (collName) => {
        const constraints = [
            where('pending_ai_review_count', '>', 0),
            orderBy('pending_ai_review_count', 'desc'),
            orderBy('updated_at', 'desc'),
            limit(pageSize),
        ];
        if (cursor && cursor.collection === collName) constraints.push(startAfter(cursor.doc));
        const snap = await getDocs(query(collection(db, collName), ...constraints));
        return snap.docs.map(d => ({ collection: collName, id: d.id, data: d.data(), _docSnap: d }));
    };

    const [profiles, groups] = await Promise.all([
        fetchFrom('medication_profiles'),
        fetchFrom('substance_groups'),
    ]);
    return { profiles, groups };
}

/** Sinaliza cancelamento de um job de lote. */
export async function cancelBatchRun(runId) {
    await setDoc(doc(db, 'etl_runs', runId), { cancel_requested: true }, { merge: true });
}

/** Listener real-time em etl_runs/{runId}. Retorna unsubscribe. */
export function watchBatchRun(runId, callback) {
    // import dinâmico de onSnapshot para não inflar o bundle inicial
    return import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js").then(({ onSnapshot, doc: docFn }) => {
        return onSnapshot(docFn(db, 'etl_runs', runId), (snap) => {
            callback(snap.exists() ? { id: snap.id, ...snap.data() } : null);
        });
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// AI Usage logs
// ─────────────────────────────────────────────────────────────────────────────

export async function getAiUsageSummary({ days = 30 } = {}) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const snap = await getDocs(query(
        logsCol(),
        where('at', '>=', since),
        orderBy('at', 'desc'),
        limit(500),
    ));
    const byProvider = new Map();
    let totalBrl = 0;
    snap.forEach(d => {
        const r = d.data();
        const p = r.provider || 'unknown';
        const cur = byProvider.get(p) || { calls: 0, cost_brl: 0, errors: 0 };
        cur.calls++;
        cur.cost_brl += Number(r.cost_brl_estimated || 0);
        if (r.status === 'error') cur.errors++;
        byProvider.set(p, cur);
        totalBrl += Number(r.cost_brl_estimated || 0);
    });
    return {
        totalBrl: Number(totalBrl.toFixed(4)),
        byProvider: Object.fromEntries(byProvider),
        sampleSize: snap.size,
        sinceIso: since.toISOString(),
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// Parser estruturado de Apresentação (cmed.parsed)
// ─────────────────────────────────────────────────────────────────────────────

import { parsePresentation as parseFront, applyOverrides } from '../utils/presentationParser.js';

/**
 * Retorna o objeto `parsed` para um profile, com overrides aplicados.
 * Se o profile não tem `cmed.parsed`, usa o parser front como fallback
 * (não persiste). Se tem, aplica `manual_overrides` por path.
 */
export function getParsedPresentation(profile) {
    const cmed = profile?.cmed || {};
    if (cmed.parsed) {
        return applyOverrides(cmed.parsed);
    }
    if (cmed.presentation) {
        return parseFront(cmed.presentation);
    }
    return null;
}

/**
 * Grava override manual em `cmed.parsed.manual_overrides.{fieldPath}` e marca
 * o método de extração como 'manual_override' (impede reparse automático de
 * sobrescrever).
 */
export async function saveCmedParsedOverride(medId, fieldPath, value, note = null) {
    if (!auth.currentUser) throw new Error('Não autenticado.');
    const ref = doc(db, 'medication_profiles', medId);
    const payload = {
        cmed: {
            parsed: {
                manual_overrides: {
                    [fieldPath]: {
                        value,
                        user_uid:   auth.currentUser.uid,
                        user_email: auth.currentUser.email || null,
                        at:         serverTimestamp(),
                        note,
                    },
                },
                extraction: { method: 'manual_override' },
            },
        },
    };
    await setDoc(ref, payload, { merge: true });
}

/**
 * Remove um override manual específico — volta a usar o valor regex/IA.
 */
export async function clearCmedParsedOverride(medId, fieldPath) {
    if (!auth.currentUser) throw new Error('Não autenticado.');
    const ref = doc(db, 'medication_profiles', medId);
    const snap = await getDoc(ref);
    const cur = snap.data()?.cmed?.parsed?.manual_overrides || {};
    const next = { ...cur };
    delete next[fieldPath];
    await updateDoc(ref, { 'cmed.parsed.manual_overrides': next });
}

/**
 * Dispara o reparse de Apresentação em lote (Super Admin). Retorna runId
 * para watchBatchRun().
 */
export async function reparseCmedStart({ filter = 'missing', batchSize = 200 } = {}) {
    const runId = `cmedreparse_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const fn = httpsCallable(functions, 'reparseCmedPresentations');
    const result = await fn({ filter, batch_size: batchSize, runId });
    return { runId, ...(result.data || {}) };
}

/**
 * Lista tokens desconhecidos detectados pela telemetria do parser, ordenados
 * por frequência decrescente. Filtrável por resolved.
 */
export async function listUnknownTokens({ resolved = false, pageSize = 50 } = {}) {
    const colRef = collection(db, 'cmed_unknown_tokens');
    const q = query(colRef,
        where('resolved', '==', resolved),
        orderBy('count', 'desc'),
        limit(pageSize),
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/**
 * Marca um token desconhecido como resolvido (adicionado ao dicionário).
 */
export async function markUnknownTokenResolved(token, { resolved = true, note = null } = {}) {
    const fn = httpsCallable(functions, 'markUnknownTokenResolved');
    const result = await fn({ token, resolved, note });
    return result.data;
}

// Lote de links de bulas (functions-bulas, us-central1). Só SuperAdmin.
export async function runBulaBatchLinks({ dryRun = true, limit = 10 } = {}) {
    const fn = httpsCallable(functionsUsCentral, 'runBulaBatchLinks', { timeout: 540000 });
    const res = await fn({ dryRun, limit });
    return res.data;
}

/**
 * Lê UMA bula no BulasMed (a url vem do índice) e manda a IA extrair os campos clínicos.
 * O resultado fica em bula_extraction para revisão humana; o texto da bula não é guardado.
 */
export async function extractBulaFromBulasMed(medId, url) {
    const fn = httpsCallable(functions, 'extractBulaFromBulasMed', { timeout: 310000 });
    const result = await fn({ medId, url });
    return result.data;
}

/**
 * Baixa a bula profissional ANVISA, faz upload para Storage e dispara extração
 * IA automaticamente. Retorna { found, url, anvisaUrl, filename, message, ... }
 */
export async function fetchBulaAnvisaOnDemand(medId) {
    const fn = httpsCallable(functionsUsCentral, 'fetchBulaAnvisa', { timeout: 310000 });
    const result = await fn({ medId, linkOnly: false });
    return result.data;
}

/**
 * Obtém apenas a URL direta do PDF mais recente no Bulário ANVISA — sem
 * download nem Storage. Salva em product_specific.bula_anvisa_url.
 * Retorna { found, url, filename, message, ... }
 */
export async function linkBulaAnvisa(medId) {
    const fn = httpsCallable(functionsUsCentral, 'fetchBulaAnvisa', { timeout: 90000 });
    const result = await fn({ medId, linkOnly: true });
    return result.data;
}

/**
 * Constrói o link estático para o Bulário Eletrônico ANVISA a partir do nome
 * do produto — sem nenhuma chamada de backend. A busca por número de registro
 * dá erro no site da Anvisa; a por nome lista as bulas (paciente e profissional).
 */
export function anvisaBularioUrl(nome) {
    const termo = String(nome || '').trim();
    return termo
        ? `https://consultas.anvisa.gov.br/#/bulario/q/?nomeProduto=${encodeURIComponent(termo)}`
        : null;
}

// ─────────────────────────────────────────────────────────────────────────────
// High-Alert Rules (coleção `high_alert_rules`)
// ─────────────────────────────────────────────────────────────────────────────

const rulesCol = () => collection(db, 'high_alert_rules');
const overridesCol = () => collection(db, 'medication_safety_overrides');

/** Lista todas as regras de alto risco. */
export async function listHighAlertRules({ activeOnly = false } = {}) {
    const constraints = [];
    if (activeOnly) constraints.push(where('active', '==', true));
    constraints.push(orderBy('rule_type'), orderBy('pattern'));
    const snap = await getDocs(query(rulesCol(), ...constraints));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/** Cria ou atualiza uma regra de alto risco. */
export async function saveHighAlertRule(ruleId, data) {
    if (!auth.currentUser) throw new Error('Não autenticado.');
    const ref = ruleId ? doc(rulesCol(), ruleId) : doc(rulesCol());
    const existing = await getDoc(ref);
    const histEntry = {
        at:        new Date(),
        user_uid:  auth.currentUser.uid,
        user_name: auth.currentUser.displayName || auth.currentUser.email || 'desconhecido',
        action:    existing.exists ? 'edit' : 'create',
    };
    await setDoc(ref, {
        ...data,
        updated_at:   serverTimestamp(),
        created_at:   existing.exists ? (existing.data().created_at || serverTimestamp()) : serverTimestamp(),
        edit_history: arrayUnion(histEntry),
    }, { merge: true });
    return ref.id;
}

/** Ativa ou desativa uma regra. */
export async function toggleHighAlertRule(ruleId, active) {
    if (!auth.currentUser) throw new Error('Não autenticado.');
    const ref = doc(rulesCol(), ruleId);
    await setDoc(ref, {
        active,
        updated_at: serverTimestamp(),
        edit_history: arrayUnion({
            at:        new Date(),
            user_uid:  auth.currentUser.uid,
            user_name: auth.currentUser.displayName || auth.currentUser.email || 'desconhecido',
            action:    active ? 'activate' : 'deactivate',
        }),
    }, { merge: true });
}

/**
 * Lista profiles com cmed.is_high_alert === true (paginado).
 * Opcionalmente filtra por matched_rule_id.
 */
export async function listHighAlertProfiles({ matchedRule = null, cursor = null, pageSize = PAGE_SIZE } = {}) {
    const constraints = [where('cmed.is_high_alert', '==', true)];
    if (matchedRule) {
        constraints.push(where('cmed.high_alert_matched_rules', 'array-contains', matchedRule));
    }
    constraints.push(orderBy('cmed.name_lower'));
    if (cursor) constraints.push(startAfter(cursor));
    constraints.push(limit(pageSize));

    const snap = await getDocs(query(profilesCol(), ...constraints));
    return {
        items:   snap.docs.map(d => ({ id: d.id, ...d.data() })),
        cursor:  snap.docs[snap.docs.length - 1] || null,
        hasMore: snap.size === pageSize,
    };
}

/** Lista overrides de segurança de um profile. */
export async function listSafetyOverrides(medId) {
    const snap = await getDocs(query(
        overridesCol(),
        where('med_id', '==', medId),
        orderBy('created_at', 'desc'),
    ));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/**
 * Aplica override de segurança via Cloud Function.
 * @param {string} medId
 * @param {Object} opts
 * @param {boolean}  opts.is_high_alert_override  true = forçar alto risco; false = forçar NÃO alto risco
 * @param {string}   opts.reason                  Justificativa obrigatória
 */
export async function applySafetyOverride(medId, { is_high_alert_override, reason }) {
    const fn = httpsCallable(functions, 'applySafetyOverride');
    const result = await fn({ medId, is_high_alert_override, reason });
    return result.data;
}

// ─────────────────────────────────────────────────────────────────────────────
// Substances (coleção canônica de substâncias)
// ─────────────────────────────────────────────────────────────────────────────

const substancesCol = () => collection(db, 'substances');

/**
 * Lista substâncias com filtros e paginação.
 * @param {Object} opts
 * @param {string|null} opts.source       'dcb' | 'derived_cmed' | 'manual' | null (todos)
 * @param {boolean|null} opts.isHighAlert true | false | null (todos)
 * @param {string|null} opts.search       Busca por name_lower (prefix)
 * @param {*|null}      opts.cursor       Cursor de paginação (último doc do lote anterior)
 * @param {number}      opts.pageSize
 */
export async function listSubstances({ source = null, isHighAlert = null, search = null, cursor = null, pageSize = PAGE_SIZE } = {}) {
    const constraints = [];
    if (source)               constraints.push(where('source', '==', source));
    if (isHighAlert !== null) constraints.push(where('is_high_alert', '==', isHighAlert));
    if (search) {
        const term = search.trim().toLowerCase();
        constraints.push(where('name_lower', '>=', term));
        constraints.push(where('name_lower', '<=', term + ''));
    }
    constraints.push(orderBy('name_lower'));
    if (cursor) constraints.push(startAfter(cursor));
    constraints.push(limit(pageSize));

    const snap = await getDocs(query(substancesCol(), ...constraints));
    return {
        items:   snap.docs.map(d => ({ id: d.id, ...d.data() })),
        cursor:  snap.docs[snap.docs.length - 1] || null,
        hasMore: snap.size === pageSize,
    };
}

/** Busca uma substância pelo ID. */
export async function getSubstance(substanceId) {
    const snap = await getDoc(doc(substancesCol(), substanceId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...snap.data() };
}

/**
 * Atualiza campos editáveis de uma substância.
 * @param {string} substanceId
 * @param {Object} fields  { name_canonical, is_compound, source, ... }
 */
export async function updateSubstance(substanceId, fields) {
    if (!auth.currentUser) throw new Error('Não autenticado.');
    const ref = doc(substancesCol(), substanceId);
    const historyEntry = {
        at:        new Date(),
        user_uid:  auth.currentUser.uid,
        user_name: auth.currentUser.displayName || auth.currentUser.email || 'desconhecido',
        fields:    Object.keys(fields),
    };
    await setDoc(ref, {
        ...fields,
        name_lower:   fields.name_canonical ? fields.name_canonical.toLowerCase() : undefined,
        updated_at:   serverTimestamp(),
        edit_history: arrayUnion(historyEntry),
    }, { merge: true });
}

/**
 * Adiciona um alias a uma substância.
 * @param {string} substanceId
 * @param {string} alias  String em qualquer case (será normalizada para UPPER)
 */
export async function addSubstanceAlias(substanceId, alias) {
    if (!auth.currentUser) throw new Error('Não autenticado.');
    const ref = doc(substancesCol(), substanceId);
    const historyEntry = {
        at:        new Date(),
        user_uid:  auth.currentUser.uid,
        user_name: auth.currentUser.displayName || auth.currentUser.email || 'desconhecido',
        action:    'add_alias',
        alias:     alias.toUpperCase(),
    };
    await setDoc(ref, {
        aliases:      arrayUnion(alias.toUpperCase()),
        updated_at:   serverTimestamp(),
        edit_history: arrayUnion(historyEntry),
    }, { merge: true });
}

/**
 * Remove um alias de uma substância.
 * @param {string} substanceId
 * @param {string} alias
 */
export async function removeSubstanceAlias(substanceId, alias) {
    if (!auth.currentUser) throw new Error('Não autenticado.');
    const ref = doc(substancesCol(), substanceId);
    const { arrayRemove } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js");
    const historyEntry = {
        at:        new Date(),
        user_uid:  auth.currentUser.uid,
        user_name: auth.currentUser.displayName || auth.currentUser.email || 'desconhecido',
        action:    'remove_alias',
        alias:     alias.toUpperCase(),
    };
    await setDoc(ref, {
        aliases:      arrayRemove(alias.toUpperCase()),
        updated_at:   serverTimestamp(),
        edit_history: arrayUnion(historyEntry),
    }, { merge: true });
}

/**
 * Aprova uma substância derivada (source: 'derived_cmed') como canônica (source: 'manual').
 * @param {string} substanceId
 */
export async function approveSubstanceAsCanonical(substanceId) {
    return updateSubstance(substanceId, { source: 'manual' });
}

// ─── DCB Update ───────────────────────────────────────────────────────────────

/**
 * Chama a CF `updateDcbData` para upsert em massa de entradas DCB na coleção substances/.
 * @param {{ entries: Array<{code:string, name:string}>, force?: boolean }} opts
 * @returns {Promise<{ processed: number, created: number, updated: number, skipped: number }>}
 */
export async function updateDcbData({ entries, force = false } = {}) {
    const fn = httpsCallable(functions, 'updateDcbData', { timeout: 120_000 });
    const res = await fn({ entries, force });
    return res.data;
}
