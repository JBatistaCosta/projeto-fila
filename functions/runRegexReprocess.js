'use strict';
/**
 * functions/runRegexReprocess.js — Regex Reprocess via Admin SDK (sem auth check).
 * Re-calcula form, concentration, parsed, search_terms em catalog_versions/{v}/medications.
 *
 * Uso:
 *   node functions/runRegexReprocess.js
 *   node functions/runRegexReprocess.js --versionId cmed_site_v_20260509_0000
 *   node functions/runRegexReprocess.js --versionId cmed_site_v_20260509_0000 --batch 500
 */

const admin = require('firebase-admin');
if (!admin.apps.length) {
    admin.initializeApp({
        projectId: 'fila-atendimento-472912',
        credential: admin.credential.applicationDefault(),
    });
}

const db = admin.firestore();
const { reprocessRegexFields } = require('./cmedTransform.js');

// ── args ──────────────────────────────────────────────────────────────────────
const versionArg = process.argv.find(a => a.startsWith('--versionId='));
const batchArg   = process.argv.find(a => a.startsWith('--batch='));
let versionId    = versionArg ? versionArg.split('=')[1] : null;
const BATCH_SIZE = batchArg  ? parseInt(batchArg.split('=')[1], 10) : 500;

async function getActiveVersionId() {
    const snap = await db.collection('system_config').doc('active_catalog_version').get();
    if (!snap.exists) throw new Error('system_config/active_catalog_version não encontrado');
    return snap.data().version_id;
}

async function main() {
    if (!versionId) {
        versionId = await getActiveVersionId();
        console.log(`   versionId: ${versionId} (ativa)`);
    } else {
        console.log(`   versionId: ${versionId}`);
    }

    const runId = `regex_cli_${Date.now()}`;
    console.log(`\n🔁 Regex Reprocess iniciado`);
    console.log(`   runId:     ${runId}`);
    console.log(`   batch:     ${BATCH_SIZE}\n`);

    const runRef = db.collection('etl_runs').doc(runId);
    await runRef.set({
        type:       'regex_reprocess',
        version_id: versionId,
        status:     'running',
        processed:  0,
        updated:    0,
        errors:     0,
        started_at: admin.firestore.FieldValue.serverTimestamp(),
        triggered_by: 'cli-manual',
    });

    const medsCol = db.collection('catalog_versions').doc(versionId).collection('medications');
    let lastDoc   = null;
    let processed = 0;
    let updated   = 0;
    let errors    = 0;
    const startedAt = Date.now();

    while (true) {
        let q = medsCol.orderBy('__name__').limit(BATCH_SIZE);
        if (lastDoc) q = q.startAfter(lastDoc);
        const snap = await q.get();
        if (snap.empty) break;

        const batch = db.batch();
        let batchCount = 0;

        for (const docSnap of snap.docs) {
            try {
                const medData  = docSnap.data();
                const updated_ = reprocessRegexFields(medData);
                if (updated_ && Object.keys(updated_).length > 0) {
                    batch.update(docSnap.ref, {
                        ...updated_,
                        regex_reprocessed_at: admin.firestore.FieldValue.serverTimestamp(),
                    });
                    batchCount++;
                }
            } catch (e) {
                errors++;
                console.error(`   ⚠ Erro em ${docSnap.id}:`, e.message);
            }
            processed++;
        }

        if (batchCount > 0) {
            await batch.commit();
            updated += batchCount;
        }

        lastDoc = snap.docs[snap.docs.length - 1];

        const elapsed = ((Date.now() - startedAt) / 1000).toFixed(0);
        process.stdout.write(`\r   Processados: ${processed} | Atualizados: ${updated} | Erros: ${errors} | ${elapsed}s`);

        // Atualiza tracking a cada batch
        await runRef.update({ processed, updated, errors });
    }

    const totalElapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
    await runRef.update({
        status:       'completed',
        processed,
        updated,
        errors,
        completed_at: admin.firestore.FieldValue.serverTimestamp(),
    });

    console.log(`\n\n✅ Regex Reprocess concluído em ${totalElapsed}s`);
    console.log(`   Processados: ${processed}`);
    console.log(`   Atualizados: ${updated}`);
    console.log(`   Erros:       ${errors}`);
    process.exit(0);
}

main().catch(err => {
    console.error('\n❌ Erro no Regex Reprocess:', err.message || err);
    process.exit(1);
});
