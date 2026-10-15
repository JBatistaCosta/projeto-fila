// functions/bulaBatchLinks.js
//
// Rotina em lote que guarda SÓ O LINK da bula profissional da Anvisa em
// medication_profiles/{id}.product_specific.bula_anvisa_url (sem baixar PDF,
// sem Storage, sem IA). Reaproveita _findDoc de fetchBulaAnvisa.js.
//
// Cuidados com a Anvisa (API pública, não documentada):
//   - poucos perfis por execução (BATCH_LIMIT) e pausa entre chamadas;
//   - para ao primeiro bloqueio (HTTP 403/429) para não insistir;
//   - quem não tem bula fica marcado (bula_batch.status) e só é tentado de novo
//     depois de RETRY_NOT_FOUND_DAYS.

'use strict';

const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");
const logger = require("firebase-functions/logger");
const { _findDoc } = require("./fetchBulaAnvisa.js");

const BATCH_LIMIT = 50;
const DELAY_MS = 1500;
const RETRY_NOT_FOUND_DAYS = 30;
const SCAN_LIMIT = 2000;

const onlyDigits = (v) => String(v || '').replace(/[^0-9]/g, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Decide se um perfil precisa de busca. Pura, para poder testar.
function needsBulaLink(profile, now = new Date()) {
    const registro = onlyDigits(profile?.cmed?.registro_anvisa);
    if (!registro) return false;
    if (profile?.product_specific?.bula_anvisa_url) return false;
    const b = profile?.bula_batch;
    if (b?.status === 'not_found' && b.checked_at?.toDate) {
        const days = (now - b.checked_at.toDate()) / 86400000;
        if (days < RETRY_NOT_FOUND_DAYS) return false;
    }
    return true;
}

function isBlocked(err) {
    return /HTTP (403|429)\b/.test(err?.message || '');
}

// Núcleo: escolhe candidatos, consulta a Anvisa e grava o link.
// `findDoc` e `sleepFn` são injetáveis para teste.
async function runBatch({
    db = getFirestore(), limit = BATCH_LIMIT, dryRun = false,
    findDoc = _findDoc, delayMs = DELAY_MS, sleepFn = sleep, now = new Date(),
} = {}) {
    const report = { scanned: 0, candidates: 0, linked: 0, not_found: 0, errors: 0, blocked: false, dryRun, samples: [] };

    const snap = await db.collection('medication_profiles').limit(SCAN_LIMIT).get();
    const candidates = [];
    snap.forEach((d) => {
        report.scanned++;
        if (candidates.length < limit && needsBulaLink(d.data(), now)) candidates.push(d);
    });
    report.candidates = candidates.length;
    if (dryRun) {
        report.samples = candidates.slice(0, 10).map((d) => d.id);
        return report;
    }

    for (const d of candidates) {
        const cmed = d.data().cmed || {};
        const registro = onlyDigits(cmed.registro_anvisa);
        const nome = cmed.trade_name || cmed.name || '';
        try {
            const found = await findDoc(registro, nome, d.id);
            if (!found) {
                await d.ref.update({ 'bula_batch.status': 'not_found', 'bula_batch.checked_at': FieldValue.serverTimestamp() });
                report.not_found++;
            } else {
                const nomeExib = `Bula Profissional ANVISA — ${found.nomeProd}${found.dataPubl ? ` (${found.dataPubl})` : ''}`;
                await d.ref.update({
                    'product_specific.bula_anvisa_url': found.pdfUrl,
                    'product_specific.bula_anvisa_name': nomeExib,
                    'product_specific.bula_anvisa_fetched_at': FieldValue.serverTimestamp(),
                    'bula_batch.status': 'linked',
                    'bula_batch.checked_at': FieldValue.serverTimestamp(),
                });
                report.linked++;
            }
        } catch (err) {
            report.errors++;
            logger.warn(`[BulaBatch] ${d.id}: ${err.message}`);
            if (isBlocked(err)) { report.blocked = true; break; }
        }
        await sleepFn(delayMs);
    }

    await db.collection('bula_batch_reports').add({ ...report, created_at: FieldValue.serverTimestamp() }).catch(() => {});
    logger.info('[BulaBatch] relatório', report);
    return report;
}

// Todo dia às 03:00 (Brasília): até BATCH_LIMIT perfis por execução.
const bulaBatchLinksDaily = onSchedule(
    { schedule: '0 3 * * *', timeZone: 'America/Sao_Paulo', region: 'us-central1', timeoutSeconds: 540, memory: '512MiB' },
    async () => { await runBatch(); }
);

// Disparo manual por SuperAdmin. dryRun=true só lista quem seria consultado.
const runBulaBatchLinks = onCall(
    { region: 'us-central1', timeoutSeconds: 540, memory: '512MiB' },
    async (req) => {
        if (!req.auth) throw new HttpsError('unauthenticated', 'Login necessário.');
        const db = getFirestore();
        const prof = await db.collection('user_profiles').doc(req.auth.uid).get();
        if (prof.data()?.isSuperAdmin !== true) {
            throw new HttpsError('permission-denied', 'Apenas SuperAdmin.');
        }
        const { dryRun = true, limit = 10 } = req.data || {};
        return runBatch({ db, dryRun: dryRun !== false, limit: Math.min(Number(limit) || 10, BATCH_LIMIT) });
    }
);

module.exports = { bulaBatchLinksDaily, runBulaBatchLinks, runBatch, needsBulaLink };
