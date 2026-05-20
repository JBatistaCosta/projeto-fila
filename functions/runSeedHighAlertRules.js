'use strict';
/**
 * functions/runSeedHighAlertRules.js
 * Migra ismp_high_alert.json → coleção Firestore `high_alert_rules`.
 *
 * Cada regra recebe um doc id canônico:
 *   - substâncias  : "sub_<slug_sem_acento>"  (ex: sub_adrenalina)
 *   - prefixos ATC : "atc_<prefixo_lower>"    (ex: atc_b01a)
 *
 * Uso:
 *   GOOGLE_APPLICATION_CREDENTIALS=functions/serviceAccountKey.json \
 *     node functions/runSeedHighAlertRules.js
 *   node functions/runSeedHighAlertRules.js --dryRun
 *   node functions/runSeedHighAlertRules.js --force   # sobrescreve regras existentes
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

const DRY_RUN = process.argv.includes('--dryRun');
const FORCE   = process.argv.includes('--force');

const ISMP = require('./data/ismp_high_alert.json');

const SOURCE      = 'ISMP-Brasil 2024';
const SOURCE_URL  = 'https://www.ismp-brasil.org/site/wp-content/uploads/2023/02/MPP_atualizacao_2023.pdf';
const CURATED_AT  = ISMP._curated_at || '2026-05-17';

function slug(s) {
    return String(s).toLowerCase()
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
}

async function main() {
    console.log(`\n⚠️  Seed High-Alert Rules${DRY_RUN ? ' (DRY RUN)' : ''}${FORCE ? ' (--force)' : ''}`);
    console.log(`   Fonte: ${SOURCE}\n`);

    const rules = [];

    // ── Substâncias ──────────────────────────────────────────────────────────
    for (const sub of (ISMP.substances || [])) {
        const id = `sub_${slug(sub)}`;
        rules.push({
            id,
            data: {
                rule_type:   'substance',
                pattern:     sub,          // lowercase, sem acentos (para matching)
                label:       sub,          // exibição humana (pode ter maiúsculas depois)
                source:      SOURCE,
                source_url:  SOURCE_URL,
                curated_at:  CURATED_AT,
                active:      true,
                rationale:   '',
                edit_history: [],
            },
        });
    }

    // ── Prefixos ATC ─────────────────────────────────────────────────────────
    const ATC_RATIONALE = {
        'B01A':  'Anticoagulantes — alto risco de hemorragia',
        'C01A':  'Glicosídeos cardíacos (ex: digoxina) — janela terapêutica estreita',
        'L01':   'Antineoplásicos — citotóxicos com risco de overdose fatal',
        'N01A':  'Anestésicos gerais — risco de depressão respiratória',
        'N02A':  'Opioides — alto risco de depressão respiratória e dependência',
        'N05CD': 'Benzodiazepínicos — risco de sedação excessiva e quedas',
        'V03AB': 'Antídotos — incluem substâncias de manejo crítico',
    };

    for (const prefix of (ISMP.atc_prefixes_high_alert || [])) {
        const id = `atc_${prefix.toLowerCase()}`;
        rules.push({
            id,
            data: {
                rule_type:   'atc_prefix',
                pattern:     prefix,       // ex: "B01A"
                label:       prefix,
                source:      SOURCE,
                source_url:  SOURCE_URL,
                curated_at:  CURATED_AT,
                active:      true,
                rationale:   ATC_RATIONALE[prefix] || '',
                edit_history: [],
            },
        });
    }

    console.log(`   ${rules.length} regras preparadas (${ISMP.substances?.length || 0} substâncias + ${ISMP.atc_prefixes_high_alert?.length || 0} prefixos ATC)`);

    if (DRY_RUN) {
        console.log('\n   Preview (5 primeiros):');
        rules.slice(0, 5).forEach(r => {
            console.log(`     ${r.id.padEnd(30)} ${r.data.rule_type.padEnd(12)} ${r.data.pattern}`);
        });
        console.log('\n   (dry run — nada escrito)');
        process.exit(0);
    }

    // ── Verifica quais já existem ─────────────────────────────────────────────
    const colRef = db.collection('high_alert_rules');
    let skipped = 0;
    let created = 0;
    let updated = 0;

    for (let i = 0; i < rules.length; i += 400) {
        const chunk = rules.slice(i, i + 400);
        const batch = db.batch();

        for (const rule of chunk) {
            const ref = colRef.doc(rule.id);

            if (!FORCE) {
                // Verifica se já existe
                const existing = await ref.get();
                if (existing.exists) {
                    skipped++;
                    continue;
                }
            }

            const isNew = !(await ref.get()).exists;
            batch.set(ref, {
                ...rule.data,
                created_at: isNew ? FV.serverTimestamp() : (await ref.get()).data()?.created_at || FV.serverTimestamp(),
                updated_at: FV.serverTimestamp(),
            }, { merge: true });

            if (isNew) created++; else updated++;
        }

        await batch.commit();
        process.stdout.write(`\r   processados: ${Math.min(i + 400, rules.length)}/${rules.length}`);
    }

    console.log(`\n\n✅ Seed concluído:`);
    console.log(`   Criados : ${created}`);
    console.log(`   Atualizados: ${updated}`);
    console.log(`   Pulados (já existiam): ${skipped}`);
    console.log(`\n   Próximos passos:`);
    console.log(`   1. node functions/runBackfillHighAlert.js --dryRun`);
    console.log(`   2. node functions/runBackfillHighAlert.js`);
    process.exit(0);
}

main().catch(err => {
    console.error('\n❌ Erro:', err.message || err);
    process.exit(1);
});
