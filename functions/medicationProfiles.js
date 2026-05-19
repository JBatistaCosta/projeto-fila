// functions/medicationProfiles.js
// Camada de enriquecimento clínico sobre o catálogo CMED.
//
// Coleções:
//   - medication_profiles/{medId}    → espelho CMED + product_specific
//   - substance_groups/{groupId}     → clínico compartilhado (princípio + dose + forma)
//   - ai_usage_logs/{logId}          → auditoria de chamadas IA
//
// Estratégia de sync (espelho com override):
//   - Campos cmed.* SÃO sobrescritos pelo CMED (são a fonte de verdade regulatória)
//   - Campos product_specific.* e substance_groups.clinical/treatment_protocols
//     NUNCA são tocados pelo sync (preservados via merge:true em paths específicos)

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const logger = require("firebase-functions/logger");

// ─────────────────────────────────────────────────────────────────────────────
// Helpers de normalização
// ─────────────────────────────────────────────────────────────────────────────

/** Remove acentos, lowercase, mantém só [a-z0-9]. */
function normalizeKey(s) {
    if (!s) return '';
    return String(s)
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

/**
 * Gera o groupId determinístico a partir dos campos do CMED.
 * Para associações fixas (>1 substância), concatena nomes ordenados.
 *
 * Ex.: { name: "Paracetamol", concentration: "500mg", form: "comprimido" }
 *      → "paracetamol__500mg__comprimido"
 *      { name: "Sulfametoxazol + Trimetoprima", concentration: "400+80mg", form: "comprimido" }
 *      → "sulfametoxazol_trimetoprima__400_80mg__comprimido"
 */
function buildGroupId(cmedDoc) {
    // substância: prioriza substances_detailed[].name; fallback para name (DCB)
    let substancePart = '';
    const subs = Array.isArray(cmedDoc.substances_detailed) ? cmedDoc.substances_detailed : null;
    if (subs && subs.length > 0) {
        substancePart = subs
            .map(s => normalizeKey(s.name || s.dcb || ''))
            .filter(Boolean)
            .sort()
            .join('_');
    } else {
        substancePart = normalizeKey(cmedDoc.name || '');
    }

    // Concentração: remove espaços antes de normalizar para que "500 mg" == "500mg"
    const concRaw = String(cmedDoc.concentration || '').replace(/\s+/g, '');
    const concPart = normalizeKey(concRaw);
    const formPart = normalizeKey(cmedDoc.form || '');

    if (!substancePart || !formPart) return null; // sem dado mínimo, sem grupo
    return `${substancePart}__${concPart || 'sem_concentracao'}__${formPart}`;
}

/** Converte "0.5mg/mL" → "0,5mg/mL" (decimal PT-BR). */
function toPtBrDecimal(s) {
    if (s == null) return s;
    return String(s).replace(/(\d)\.(\d)/g, '$1,$2');
}

function buildGroupDisplayName(cmedDoc) {
    const subs = Array.isArray(cmedDoc.substances_detailed) ? cmedDoc.substances_detailed : null;
    let subStr = '';
    if (subs && subs.length > 0) {
        subStr = subs.map(s => s.name || s.dcb || '').filter(Boolean).join(' + ');
    } else {
        subStr = cmedDoc.name || '';
    }
    const conc = toPtBrDecimal(cmedDoc.concentration || '');
    const form = cmedDoc.form || '';
    return [subStr, conc, form].filter(Boolean).join(' ');
}

/**
 * Constrói o sub-documento `cmed` que será espelhado no medication_profile.
 * Campos selecionados — apenas o que é regulatório/farmacêutico imutável pela edição clínica.
 */
function buildCmedMirror(cmedDoc, sourceVersionId, sourceVersionNumber) {
    return {
        name:               cmedDoc.name ?? null,
        trade_name:         cmedDoc.trade_name ?? null,
        manufacturer:       cmedDoc.default_manufacturer ?? cmedDoc.manufacturer ?? null,
        registro_anvisa:    cmedDoc.registro_anvisa ?? null,
        ean_list:           Array.isArray(cmedDoc.ean_list) ? cmedDoc.ean_list : [],
        form:               cmedDoc.form ?? null,
        concentration:      cmedDoc.concentration ?? null,
        presentation:       cmedDoc.presentation ?? null,
        atc_code:           cmedDoc.atc_code ?? null,
        therapeutic_class:  cmedDoc.therapeutic_class ?? null,
        control_type:       cmedDoc.control_type ?? null,
        is_high_alert:      cmedDoc.is_high_alert === true,
        hospital_only:      cmedDoc.hospital_only === true,
        product_type:          cmedDoc.product_type ?? null,
        base_cost:          cmedDoc.base_cost ?? null,
        govt_max_price:     cmedDoc.govt_max_price ?? null,
        substances_detailed: cmedDoc.substances_detailed ?? null,
        parsed:                cmedDoc.parsed ?? null,
        packaging_acronyms:    cmedDoc.packaging_acronyms ?? null,
        packaging_expanded:    cmedDoc.packaging_expanded ?? null,
        // Espelhados para suportar busca por tokens no Catálogo Enriquecido (array-contains)
        name_lower:            cmedDoc.name_lower ?? (cmedDoc.name || '').toLowerCase(),
        trade_name_lower:      cmedDoc.trade_name_lower ?? (cmedDoc.trade_name || '').toLowerCase(),
        search_terms:          Array.isArray(cmedDoc.search_terms) ? cmedDoc.search_terms : [],
        source_version_id:     sourceVersionId,
        source_version_number: sourceVersionNumber ?? null,
        last_synced_at:        FieldValue.serverTimestamp(),
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// Resolução da versão ativa
// ─────────────────────────────────────────────────────────────────────────────

async function resolveActiveVersion(db) {
    const cfgSnap = await db.collection('system_config').doc('active_catalog_version').get();
    if (!cfgSnap.exists) {
        throw new HttpsError('failed-precondition', 'system_config/active_catalog_version não encontrado.');
    }
    const cfg = cfgSnap.data();
    const versionId = cfg.version_id;
    if (!versionId) {
        throw new HttpsError('failed-precondition', 'active_catalog_version sem version_id.');
    }
    return { versionId, versionNumber: cfg.version_number ?? null };
}

// ─────────────────────────────────────────────────────────────────────────────
// Sync principal — invocável por callable OU pela trigger onCmedFileUpload
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Sincroniza catalog_versions/{versionId}/medications → medication_profiles + substance_groups.
 *
 * Idempotente: re-rodar não duplica grupos nem perde campos enriquecidos.
 *
 * @param {object} opts
 * @param {string} [opts.versionId]   se omitido, usa active_catalog_version
 * @param {string} [opts.runId]       id do etl_runs; gerado se omitido
 * @param {string} [opts.triggeredBy] uid ou 'auto:onCmedFileUpload'
 * @returns {Promise<{runId, versionId, processed, groups, errors}>}
 */
async function runSync({ versionId, runId, triggeredBy } = {}) {
    const db = getFirestore();
    let resolvedVersionNumber = null;

    if (!versionId) {
        const v = await resolveActiveVersion(db);
        versionId = v.versionId;
        resolvedVersionNumber = v.versionNumber;
    } else {
        // tenta ler version_number da própria versão para registrar no profile
        // Verifica se a versão é do tipo 'gov' — se for, pula o sync completamente
        const vSnap = await db.collection('catalog_versions').doc(versionId).get();
        if (vSnap.exists) {
            const vData = vSnap.data();
            resolvedVersionNumber = vData.version_number ?? vData.version ?? null;
            if (vData.catalog_type === 'gov') {
                logger.info(`[ProfilesSync] Versão ${versionId} é do tipo 'gov' — sync de profiles DESABILITADO.`);
                runId = runId || `profsync_skip_gov_${Date.now()}`;
                await db.collection('etl_runs').doc(runId).set({
                    type:         'profiles_sync',
                    version_id:   versionId,
                    catalog_type: 'gov',
                    status:       'skipped',
                    skipped_reason: 'gov_catalog_isolated',
                    triggered_by: triggeredBy || null,
                    processed:    0,
                    started_at:   FieldValue.serverTimestamp(),
                    completed_at: FieldValue.serverTimestamp(),
                }, { merge: true });
                return { runId, versionId, skipped: 'gov_catalog', processed: 0, groups: 0, errors: 0 };
            }
        }
    }

    runId = runId || `profsync_${Date.now()}`;
    const runRef = db.collection('etl_runs').doc(runId);
    await runRef.set({
        type:         'profiles_sync',
        version_id:   versionId,
        status:       'running',
        triggered_by: triggeredBy || null,
        processed:    0,
        groups_created: 0,
        groups_seen:    0,
        errors:       0,
        started_at:   FieldValue.serverTimestamp(),
    }, { merge: true });

    const medsCol = db.collection('catalog_versions').doc(versionId).collection('medications');

    // Stream paginado para suportar 24k+ docs sem estourar memória
    const PAGE = 500;
    let lastDoc = null;
    let processed = 0;
    let errors = 0;
    const seenGroups = new Set();        // groupIds tocados nesta corrida
    const groupCounters = new Map();     // groupId → quantos profiles desta corrida apontam pra ele

    while (true) {
        let q = medsCol.orderBy('__name__').limit(PAGE);
        if (lastDoc) q = q.startAfter(lastDoc);
        const snap = await q.get();
        if (snap.empty) break;

        // Verifica cancel
        const runState = await runRef.get();
        if (runState.exists && runState.data().cancel_requested === true) {
            await runRef.update({ status: 'cancelled', completed_at: FieldValue.serverTimestamp() });
            logger.info(`[ProfilesSync] Cancelado em ${processed} processados.`);
            return { runId, versionId, processed, groups: seenGroups.size, errors, cancelled: true };
        }

        const batch = db.batch();
        const groupBatch = db.batch();
        let batchOps = 0;
        let groupOps = 0;

        for (const docSnap of snap.docs) {
            try {
                const cmed = docSnap.data();
                const medId = docSnap.id;
                const groupId = buildGroupId(cmed);

                // Profile (sempre escrito; merge preserva enriquecidos)
                const profileRef = db.collection('medication_profiles').doc(medId);
                const profilePatch = {
                    med_id: medId,
                    cmed: buildCmedMirror(cmed, versionId, resolvedVersionNumber),
                    substance_group_id: groupId,
                    updated_at: FieldValue.serverTimestamp(),
                };
                // created_at só na primeira gravação (Firestore não tem 'set if not exists' direto;
                // usamos serverTimestamp via merge, que se não existir vira created_at)
                profilePatch.created_at_first_seen = FieldValue.serverTimestamp();
                batch.set(profileRef, profilePatch, { merge: true });
                batchOps++;

                if (groupId) {
                    if (!seenGroups.has(groupId)) {
                        seenGroups.add(groupId);
                        // Upsert "metadata" do grupo (sem mexer em clinical/treatment_protocols)
                        const groupRef = db.collection('substance_groups').doc(groupId);
                        const subs = Array.isArray(cmed.substances_detailed) ? cmed.substances_detailed : [];
                        const isAssociation = subs.length > 1;
                        // substance: para associações, junta todas com " + ". Para única, usa name.
                        const substanceField = isAssociation
                            ? subs.map(s => s.name).filter(Boolean).join(' + ')
                            : (subs[0]?.name ?? cmed.name ?? null);
                        groupBatch.set(groupRef, {
                            // group_id removido: é redundante com o doc id
                            display_name: buildGroupDisplayName(cmed),
                            substance: substanceField,
                            is_association: isAssociation,
                            associated_substances: isAssociation ? subs.map(s => s.name).filter(Boolean) : [],
                            concentration: toPtBrDecimal(cmed.concentration ?? null),
                            form: cmed.form ?? null,
                            updated_at: FieldValue.serverTimestamp(),
                            // member_count será recalculado no fim
                            // enrichment_status: setado em runRecountGroups/runCleanGroups (não aqui
                            //   pra não sobrescrever 'complete'/'partial' definido pelo usuário)
                        }, { merge: true });
                        groupOps++;
                    }
                    groupCounters.set(groupId, (groupCounters.get(groupId) || 0) + 1);
                }

                processed++;
            } catch (err) {
                errors++;
                logger.warn(`[ProfilesSync] Erro em ${docSnap.id}:`, err.message);
            }
        }

        if (batchOps > 0) await batch.commit();
        if (groupOps > 0) await groupBatch.commit();

        lastDoc = snap.docs[snap.docs.length - 1];

        await runRef.update({
            processed,
            groups_seen: seenGroups.size,
            errors,
        });

        if (snap.size < PAGE) break;
    }

    // Atualiza member_count exato (acumulado nesta corrida)
    // Em chunks de 400 para respeitar batch limit
    const groupEntries = Array.from(groupCounters.entries());
    let groupsCommitted = 0;
    for (let i = 0; i < groupEntries.length; i += 400) {
        const slice = groupEntries.slice(i, i + 400);
        const batch = db.batch();
        for (const [groupId, count] of slice) {
            batch.update(
                db.collection('substance_groups').doc(groupId),
                { member_count: count }
            );
        }
        await batch.commit();
        groupsCommitted += slice.length;
    }

    await runRef.update({
        status:        'completed',
        processed,
        groups_seen:   seenGroups.size,
        groups_created: groupsCommitted,
        errors,
        completed_at:  FieldValue.serverTimestamp(),
    });

    logger.info(`[ProfilesSync] Concluído — ${processed} profiles, ${seenGroups.size} grupos, ${errors} erros.`);
    return { runId, versionId, processed, groups: seenGroups.size, errors };
}

// ─────────────────────────────────────────────────────────────────────────────
// Callable HTTP — invocada do Super Admin
// ─────────────────────────────────────────────────────────────────────────────

const ALLOWED_CORS_ORIGINS = [
    'https://fila-atendimento-472912.firebaseapp.com',
    'https://fila-atendimento-472912.web.app',
    /https:\/\/fila-atendimento-472912--[^.]+\.web\.app/,
    'https://sistema.regexmed.com.br',
    'https://regexmed.com.br',
    'http://localhost:5000',
    'http://localhost:3000',
];

const syncMedicationProfiles = onCall(
    {
        region:        'southamerica-east1',
        cors:          ALLOWED_CORS_ORIGINS,
        timeoutSeconds: 540,    // até 9 min
        memory:        '1GiB',
    },
    async (request) => {
        if (!request.auth) {
            throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
        }
        const db = getFirestore();
        const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
        if (!profileSnap.exists || profileSnap.data().isSuperAdmin !== true) {
            throw new HttpsError('permission-denied', 'Apenas SuperAdmins podem sincronizar perfis.');
        }

        const { versionId, runId } = request.data || {};
        try {
            const result = await runSync({
                versionId: versionId || null,
                runId:     runId || null,
                triggeredBy: `user:${request.auth.uid}`,
            });
            return result;
        } catch (err) {
            logger.error('[syncMedicationProfiles] Falha:', err);
            if (err instanceof HttpsError) throw err;
            throw new HttpsError('internal', err.message || 'Erro desconhecido na sync.');
        }
    }
);

module.exports = {
    syncMedicationProfiles,
    runSync,           // exportado para uso interno (auto-sync após onCmedFileUpload)
    buildGroupId,
    buildCmedMirror,
    normalizeKey,
};
