// functions/cmedReparse.js
//
// Callable Super Admin-only para re-rodar o parser estruturado v1 sobre
// medication_profiles existentes — popula cmed.parsed e coleta tokens
// desconhecidos em cmed_unknown_tokens para iteração do dicionário.
//
// Também exporta wrapper para IA (parsePresentationAi) que usa o pipeline
// existente de enrichMedicationProfile para gerar sugestões manualmente
// revisadas via pending_ai_review.

'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');
const logger = require('firebase-functions/logger');

const { parsePresentation, DICT_VERSION } = require('./cmedParser.js');

const ALLOWED_CORS_ORIGINS = [
    'https://fila-atendimento-472912.firebaseapp.com',
    'https://fila-atendimento-472912.web.app',
    /https:\/\/fila-atendimento-472912--[^.]+\.web\.app/,
    'https://sistema.regexmed.com.br',
    'https://regexmed.com.br',
    'http://localhost:5000',
    'http://localhost:3000',
];

// ─── Helpers ─────────────────────────────────────────────────────────────────
async function assertSuperAdmin(request, db) {
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    }
    const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
    if (!profileSnap.exists || profileSnap.data().isSuperAdmin !== true) {
        throw new HttpsError('permission-denied', 'Apenas Super Admins.');
    }
}

async function recordUnknownTokens(db, tokens, presentationSample) {
    if (!tokens || !tokens.length) return;
    const writes = tokens.map(async (tok) => {
        const ref = db.collection('cmed_unknown_tokens').doc(tok);
        const now = FieldValue.serverTimestamp();
        const snap = await ref.get();
        if (snap.exists) {
            const data = snap.data();
            const samples = Array.isArray(data.samples) ? data.samples : [];
            const update = {
                count: FieldValue.increment(1),
                last_seen: now,
            };
            // Adiciona sample só se ainda não temos 5 e o exemplo é diferente.
            if (samples.length < 5 && presentationSample && !samples.includes(presentationSample)) {
                update.samples = FieldValue.arrayUnion(presentationSample);
            }
            await ref.update(update);
        } else {
            await ref.set({
                token: tok,
                count: 1,
                samples: presentationSample ? [presentationSample] : [],
                first_seen: now,
                last_seen: now,
                resolved: false,
                resolution_note: null,
            });
        }
    });
    // Best-effort, em paralelo. Erros não bloqueiam o batch.
    await Promise.allSettled(writes);
}

// ─── Callable: reparseCmedPresentations ──────────────────────────────────────
// Re-roda parsePresentation sobre medication_profiles selecionados.
// Input: { filter: 'missing'|'low_confidence'|'all', batch_size?, runId? }
const reparseCmedPresentations = onCall(
    {
        region:         'southamerica-east1',
        cors:           ALLOWED_CORS_ORIGINS,
        timeoutSeconds: 540,
        memory:         '1GiB',
    },
    async (request) => {
        const db = getFirestore();
        await assertSuperAdmin(request, db);

        const {
            filter = 'missing',
            batch_size: batchSize = 200,
            runId: clientRunId,
        } = request.data || {};

        const runId = clientRunId || `cmedreparse_${Date.now()}`;
        const runRef = db.collection('etl_runs').doc(runId);

        // Cria/atualiza run doc
        await runRef.set({
            type:          'cmed_reparse',
            filter,
            dict_version:  DICT_VERSION,
            status:        'running',
            processed:     0,
            updated:       0,
            skipped:       0,
            errors:        0,
            low_confidence: 0,
            unknown_tokens_seen: 0,
            started_at:    FieldValue.serverTimestamp(),
            triggered_by:  request.auth.uid,
            cancel_requested: false,
        }, { merge: true });

        logger.info(`[cmedReparse] runId=${runId} filter=${filter} dict=${DICT_VERSION}`);

        let processed = 0, updated = 0, skipped = 0, errors = 0;
        let lowConfidence = 0, unknownTokensSeen = 0;
        let lastCursor = null;

        while (true) {
            // Re-lê estado para suportar cancel
            const runSnap = await runRef.get();
            if (runSnap.data()?.cancel_requested) {
                logger.info(`[cmedReparse] cancelado pelo usuário em ${processed} processados.`);
                await runRef.update({
                    status: 'cancelled',
                    finished_at: FieldValue.serverTimestamp(),
                    processed, updated, skipped, errors,
                    low_confidence: lowConfidence,
                    unknown_tokens_seen: unknownTokensSeen,
                });
                return { runId, status: 'cancelled', processed, updated };
            }

            let q = db.collection('medication_profiles').orderBy('__name__').limit(batchSize);
            if (lastCursor) q = q.startAfter(lastCursor);
            const snap = await q.get();
            if (snap.empty) break;

            const batch = db.batch();
            let batchWrites = 0;

            for (const doc of snap.docs) {
                processed++;
                const data = doc.data();
                const cmed = data.cmed || {};
                const presentation = cmed.presentation;
                const existingParsed = cmed.parsed;

                // Pula items conforme filtro
                if (filter === 'missing' && existingParsed) {
                    skipped++; continue;
                }
                if (filter === 'low_confidence' &&
                    existingParsed && existingParsed.extraction?.confidence >= 0.6) {
                    skipped++; continue;
                }
                // Em 'all', preserva overrides manuais
                if (existingParsed?.extraction?.method === 'manual_override') {
                    skipped++; continue;
                }

                if (!presentation || typeof presentation !== 'string') {
                    skipped++; continue;
                }

                try {
                    const parsed = parsePresentation(presentation);
                    const unknowns = parsed._unknown_tokens || [];
                    delete parsed._unknown_tokens;
                    parsed.extraction.extracted_at = Timestamp.now();
                    parsed.extraction.run_id = runId;

                    // Preserva overrides manuais por path se existirem
                    if (existingParsed?.manual_overrides) {
                        parsed.manual_overrides = existingParsed.manual_overrides;
                    }

                    if (parsed.extraction.confidence < 0.6) lowConfidence++;
                    if (unknowns.length) unknownTokensSeen += unknowns.length;

                    batch.update(doc.ref, { 'cmed.parsed': parsed });
                    batchWrites++;
                    updated++;

                    // Telemetria de tokens desconhecidos (best-effort, fora do batch)
                    if (unknowns.length) {
                        recordUnknownTokens(db, unknowns, presentation).catch(() => {});
                    }
                } catch (err) {
                    errors++;
                    logger.warn(`[cmedReparse] erro ${doc.id}: ${err.message}`);
                }
            }

            if (batchWrites > 0) {
                await batch.commit();
            }

            // Atualiza progresso a cada batch
            await runRef.update({
                processed, updated, skipped, errors,
                low_confidence: lowConfidence,
                unknown_tokens_seen: unknownTokensSeen,
                last_progress_at: FieldValue.serverTimestamp(),
            });

            lastCursor = snap.docs[snap.docs.length - 1];
            if (snap.size < batchSize) break;
        }

        await runRef.update({
            status:        'success',
            finished_at:   FieldValue.serverTimestamp(),
            processed, updated, skipped, errors,
            low_confidence: lowConfidence,
            unknown_tokens_seen: unknownTokensSeen,
        });

        logger.info(`[cmedReparse] concluído runId=${runId} processed=${processed} updated=${updated} low_conf=${lowConfidence}`);

        return {
            runId,
            status: 'success',
            processed, updated, skipped, errors,
            low_confidence: lowConfidence,
        };
    }
);

// ─── Callable: markUnknownTokenResolved ──────────────────────────────────────
// SA marca um token como resolvido (adicionado ao dicionário em nova versão).
const markUnknownTokenResolved = onCall(
    {
        region: 'southamerica-east1',
        cors:   ALLOWED_CORS_ORIGINS,
    },
    async (request) => {
        const db = getFirestore();
        await assertSuperAdmin(request, db);
        const { token, resolved = true, note = null } = request.data || {};
        if (!token || typeof token !== 'string') {
            throw new HttpsError('invalid-argument', 'token obrigatório.');
        }
        await db.collection('cmed_unknown_tokens').doc(token).update({
            resolved,
            resolution_note: note,
            resolved_at: resolved ? FieldValue.serverTimestamp() : null,
        });
        return { ok: true };
    }
);

module.exports = {
    reparseCmedPresentations,
    markUnknownTokenResolved,
};
