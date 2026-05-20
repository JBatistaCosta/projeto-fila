'use strict';
/**
 * functions/runSeedSubstances.js
 * Popula a coleção `substances/` a partir do DCB (Denominação Comum Brasileira).
 *
 * Cada substância DCB gera um documento `substances/dcb_{code}` com:
 *   - name_canonical  : nome em Title Case PT-BR correto (fonte DCB/ANVISA)
 *   - dcb_code        : código numérico DCB
 *   - aliases         : [nome.toUpperCase()] — variações CMED costumam vir em UPPER
 *   - is_high_alert   : determinado pelas regras Firestore (high_alert_rules)
 *   - high_alert_rule_ids
 *   - source          : 'dcb'
 *   - source_confidence: 1.0
 *
 * Uso:
 *   GOOGLE_APPLICATION_CREDENTIALS=functions/serviceAccountKey.json \
 *     node functions/runSeedSubstances.js
 *   node functions/runSeedSubstances.js --dryRun
 *   node functions/runSeedSubstances.js --force   # sobrescreve docs existentes
 */

const admin = require('firebase-admin');
if (!admin.apps.length) {
    admin.initializeApp({
        projectId: 'fila-atendimento-472912',
        credential: admin.credential.applicationDefault(),
    });
}

const db  = admin.firestore();
const FV  = admin.firestore.FieldValue;
const {
    checkIsmpHighAlert,
    initHighAlertRules,
    normalizeSearch,
} = require('./cmedTransform.js');

const DCB_DATA = require('./data/dcb.json');

const DRY_RUN = process.argv.includes('--dryRun');
const FORCE   = process.argv.includes('--force');
const RUN_ID  = `seed_substances_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`;

async function loadHighAlertRules() {
    const snap = await db.collection('high_alert_rules').where('active', '==', true).get();
    if (snap.empty) {
        console.log('   ⚠ Nenhuma regra ativa em high_alert_rules — usando JSON estático.');
        return null;
    }
    const rules = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    initHighAlertRules(rules);
    console.log(`   ✔ ${rules.length} regras carregadas do Firestore.`);
    return rules;
}

async function main() {
    console.log(`\n🧪 Seed Substances${DRY_RUN ? ' (DRY RUN)' : ''}${FORCE ? ' [--force]' : ''}`);
    console.log(`   Run ID: ${RUN_ID}\n`);

    const startedAt = Date.now();
    const codes = DCB_DATA.codes || [];
    if (codes.length === 0) {
        console.error('❌ dcb.json vazio ou sem campo "codes".');
        process.exit(1);
    }
    console.log(`   DCB entries: ${codes.length}`);

    // Carrega regras de alto risco
    console.log('\n   Carregando regras de high_alert_rules…');
    await loadHighAlertRules();

    const substancesCol = db.collection('substances');

    let created  = 0;
    let skipped  = 0;
    let highAlert = 0;
    let compound = 0;

    const BATCH_SIZE = 400;
    let batch = db.batch();
    let opsInBatch = 0;

    const now = new Date();

    for (const entry of codes) {
        if (!entry || !entry.code || !entry.name) continue;

        const substanceId = `dcb_${entry.code}`;
        const name = entry.name.trim();

        // Skip sem force se já existe
        if (!FORCE && !DRY_RUN) {
            const snap = await substancesCol.doc(substanceId).get();
            if (snap.exists) {
                skipped++;
                continue;
            }
        }

        const ismpResult = checkIsmpHighAlert({ name });
        const isHighAlert = ismpResult.matched;
        const isCompound  = /\s\+\s/.test(name);

        if (isHighAlert) highAlert++;
        if (isCompound)  compound++;

        const docData = {
            dcb_code:             entry.code,
            name_canonical:       name,
            name_lower:           normalizeSearch(name),
            aliases:              [name.toUpperCase()],
            atc_code:             null,
            therapeutic_class:    null,
            is_high_alert:        isHighAlert,
            high_alert_rule_ids:  ismpResult.matched_rules,
            is_compound:          isCompound,
            composition:          [],
            source:               'dcb',
            source_confidence:    1.0,
            edit_history:         [],
            created_at:           DRY_RUN ? now : FV.serverTimestamp(),
            updated_at:           DRY_RUN ? now : FV.serverTimestamp(),
        };

        if (DRY_RUN) {
            created++;
            continue;
        }

        batch.set(substancesCol.doc(substanceId), docData, { merge: !FORCE });
        opsInBatch++;
        created++;

        if (opsInBatch >= BATCH_SIZE) {
            await batch.commit();
            process.stdout.write(`   gravados: ${created} | skipped: ${skipped}\r`);
            batch = db.batch();
            opsInBatch = 0;
        }
    }

    // Commit do lote restante
    if (!DRY_RUN && opsInBatch > 0) {
        await batch.commit();
    }

    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`\n✅ Seed concluído em ${elapsed}s`);
    console.log(`   Total DCB entries : ${codes.length}`);
    console.log(`   Criados           : ${created}`);
    console.log(`   Ignorados (exist.): ${skipped}`);
    console.log(`   Alto risco        : ${highAlert}`);
    console.log(`   Compostos         : ${compound}`);
    if (DRY_RUN) console.log('\n   (dry run — nada escrito)');
}

main().catch(err => {
    console.error('❌ Erro fatal:', err);
    process.exit(1);
});
