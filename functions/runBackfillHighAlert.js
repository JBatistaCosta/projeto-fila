'use strict';
/**
 * functions/runBackfillHighAlert.js
 * Reavalia is_high_alert em TODOS os medication_profiles usando as regras
 * Firestore de `high_alert_rules` (com fallback para JSON estático).
 *
 * Atualiza por profile:
 *   cmed.is_high_alert             → boolean (resultado da avaliação)
 *   cmed.high_alert_matched_rules  → string[] (IDs das regras que dispararam)
 *   cmed.high_alert_evaluated_at   → timestamp
 *   cmed.high_alert_eval_run_id    → string  (ID deste batch run, para rastreabilidade)
 *
 * Uso:
 *   GOOGLE_APPLICATION_CREDENTIALS=functions/serviceAccountKey.json \
 *     node functions/runBackfillHighAlert.js
 *   node functions/runBackfillHighAlert.js --dryRun
 */

const admin = require('firebase-admin');
if (!admin.apps.length) {
    admin.initializeApp({
        projectId: 'fila-atendimento-472912',
        credential: admin.credential.applicationDefault(),
    });
}

const db = admin.firestore();
const FV = admin.firestore.FieldValue;
const { checkIsmpHighAlert, initHighAlertRules } = require('./cmedTransform.js');

const DRY_RUN = process.argv.includes('--dryRun');
const RUN_ID  = `ha_backfill_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`;

async function loadRulesFromFirestore() {
    const snap = await db.collection('high_alert_rules').get();
    if (snap.empty) {
        console.log('   ⚠ Nenhuma regra em high_alert_rules — usando JSON estático.');
        return null;
    }
    const rules = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    initHighAlertRules(rules);
    console.log(`   ✔ ${rules.length} regras carregadas do Firestore.`);
    return rules;
}

async function main() {
    console.log(`\n⚠️  Backfill High-Alert${DRY_RUN ? ' (DRY RUN)' : ''}`);
    console.log(`   Run ID: ${RUN_ID}\n`);

    const startedAt = Date.now();

    // 1. Carrega regras
    console.log('   Carregando regras de high_alert_rules…');
    await loadRulesFromFirestore();

    // 2. Lê todos medication_profiles em páginas
    console.log('\n   Lendo medication_profiles…');
    let lastDoc  = null;
    let processed = 0;
    let updated  = 0;
    let flagged  = 0;
    let cleared  = 0;
    const evaluatedAt = new Date();

    while (true) {
        let q = db.collection('medication_profiles')
            .orderBy('__name__').limit(500);
        if (lastDoc) q = q.startAfter(lastDoc);

        const snap = await q.get();
        if (snap.empty) break;

        const changes = [];

        for (const docSnap of snap.docs) {
            const data  = docSnap.data();
            const cmed  = data.cmed || {};

            const medForCheck = {
                name:               cmed.name || null,
                substances_detailed: cmed.substances_detailed || [],
                atc_code:           cmed.atc_code || null,
            };

            const result = checkIsmpHighAlert(medForCheck);

            const newIsHighAlert    = result.matched;
            const newMatchedRules   = result.matched_rules;
            const oldIsHighAlert    = !!cmed.is_high_alert;
            const oldMatchedRules   = cmed.high_alert_matched_rules || [];

            const rulesChanged = JSON.stringify([...newMatchedRules].sort()) !==
                                 JSON.stringify([...oldMatchedRules].sort());
            const flagChanged  = newIsHighAlert !== oldIsHighAlert;

            if (!flagChanged && !rulesChanged) continue;

            changes.push({
                ref: docSnap.ref,
                patch: {
                    'cmed.is_high_alert':            newIsHighAlert,
                    'cmed.high_alert_matched_rules': newMatchedRules,
                    'cmed.high_alert_evaluated_at':  evaluatedAt,
                    'cmed.high_alert_eval_run_id':   RUN_ID,
                    updated_at: FV.serverTimestamp(),
                },
            });

            if (newIsHighAlert && !oldIsHighAlert) flagged++;
            if (!newIsHighAlert && oldIsHighAlert) cleared++;
        }

        if (!DRY_RUN && changes.length > 0) {
            const batch = db.batch();
            changes.forEach(c => batch.update(c.ref, c.patch));
            await batch.commit();
        }

        updated  += changes.length;
        processed += snap.size;
        lastDoc   = snap.docs[snap.docs.length - 1];
        process.stdout.write(
            `\r   processados: ${processed} | alterados: ${updated} | ↑ ${flagged} marcados / ↓ ${cleared} desmarcados`
        );
    }

    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`\n\n✅ Backfill concluído em ${elapsed}s`);
    console.log(`   Total profiles: ${processed}`);
    console.log(`   Atualizados   : ${updated}`);
    console.log(`   → Marcados alto risco: ${flagged}`);
    console.log(`   → Desmarcados        : ${cleared}`);
    if (DRY_RUN) console.log('\n   (dry run — nada escrito)');
    process.exit(0);
}

main().catch(err => {
    console.error('\n❌ Erro:', err.message || err);
    process.exit(1);
});
