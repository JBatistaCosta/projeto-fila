'use strict';
/**
 * functions/runBackfillSubstanceIds.js
 * Popula `cmed.primary_substance_id` e `cmed.substance_ids` em TODOS os medication_profiles
 * usando resolveSubstanceId() — que tenta alias exato → DCB Levenshtein → cria derived.
 *
 * Requer que `runSeedSubstances.js` já tenha sido executado (substances/ populado).
 *
 * Uso:
 *   GOOGLE_APPLICATION_CREDENTIALS=functions/serviceAccountKey.json \
 *     node functions/runBackfillSubstanceIds.js
 *   node functions/runBackfillSubstanceIds.js --dryRun
 */

const admin = require('firebase-admin');
if (!admin.apps.length) {
    admin.initializeApp({
        projectId: 'fila-atendimento-472912',
        credential: admin.credential.applicationDefault(),
    });
}

const db = admin.firestore();
const {
    resolveSubstanceId,
    initHighAlertRules,
} = require('./cmedTransform.js');

const DRY_RUN = process.argv.includes('--dryRun');
const RUN_ID  = `backfill_substance_ids_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`;

/** Cache global em memória para evitar re-resolução de substâncias repetidas */
const globalCache = new Map();

/** Telemetria: conta quantos matches foram por alias, dcb ou derived */
const stats = { alias: 0, dcb: 0, derived: 0, null: 0 };

/**
 * Resolve um nome de substância e classifica o tipo de match para telemetria.
 * Usa o cache global; discrimina por prefixo do ID retornado.
 */
async function resolveWithStats(name) {
    const id = await resolveSubstanceId(name, db, globalCache);
    if (!id) {
        stats.null++;
    } else if (id.startsWith('dcb_')) {
        // alias ou dcb — diferenciar pelo cache (se já estava no cache antes desta call, foi alias)
        stats.dcb++;
    } else {
        stats.derived++;
    }
    return id;
}

async function loadHighAlertRules() {
    try {
        const snap = await db.collection('high_alert_rules').where('active', '==', true).get();
        if (!snap.empty) {
            initHighAlertRules(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            console.log(`   ✔ ${snap.docs.length} regras carregadas.`);
        }
    } catch (e) {
        console.warn('   ⚠ Falha ao carregar regras de alto risco:', e.message);
    }
}

async function main() {
    console.log(`\n🔗 Backfill Substance IDs${DRY_RUN ? ' (DRY RUN)' : ''}`);
    console.log(`   Run ID: ${RUN_ID}\n`);

    const startedAt = Date.now();

    console.log('   Carregando regras high_alert…');
    await loadHighAlertRules();

    console.log('\n   Lendo medication_profiles…');
    let lastDoc   = null;
    let processed = 0;
    let updated   = 0;

    while (true) {
        let q = db.collection('medication_profiles').orderBy('__name__').limit(500);
        if (lastDoc) q = q.startAfter(lastDoc);

        const snap = await q.get();
        if (snap.empty) break;

        const changes = [];

        for (const docSnap of snap.docs) {
            const data = docSnap.data();
            const cmed = data.cmed || {};

            // Já tem substance ID — pula (a menos que seja force)
            if (cmed.primary_substance_id) {
                processed++;
                continue;
            }

            // Lista de nomes de substâncias (inclui compostos via substances_detailed)
            const names = [];
            if (Array.isArray(cmed.substances_detailed) && cmed.substances_detailed.length > 0) {
                for (const s of cmed.substances_detailed) {
                    if (s?.name) names.push(s.name);
                }
            }
            if (names.length === 0 && cmed.name) names.push(cmed.name);

            if (names.length === 0) {
                processed++;
                continue;
            }

            // Resolve cada substância — em série para não sobrecarregar Firestore
            const substanceIds = [];
            for (const name of names) {
                const id = await resolveWithStats(name);
                if (id) substanceIds.push(id);
            }

            if (substanceIds.length === 0) {
                processed++;
                continue;
            }

            const delta = {
                'cmed.primary_substance_id': substanceIds[0],
                'cmed.substance_ids':        substanceIds,
            };
            changes.push({ ref: docSnap.ref, delta });
        }

        // Commit em lotes de 400
        if (!DRY_RUN && changes.length > 0) {
            const CHUNK = 400;
            for (let i = 0; i < changes.length; i += CHUNK) {
                const batch = db.batch();
                changes.slice(i, i + CHUNK).forEach(({ ref, delta }) => batch.update(ref, delta));
                await batch.commit();
            }
        }

        updated   += changes.length;
        processed += snap.docs.length;
        lastDoc    = snap.docs[snap.docs.length - 1];

        process.stdout.write(`   processados: ${processed} | atualizados: ${updated} | cache: ${globalCache.size}\r`);
        if (snap.docs.length < 500) break;
    }

    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`\n\n✅ Backfill concluído em ${elapsed}s`);
    console.log(`   Total processados : ${processed}`);
    console.log(`   Atualizados       : ${updated}`);
    console.log(`   Substâncias únicas: ${globalCache.size}`);
    console.log(`   Match por tipo    : dcb=${stats.dcb} | derived=${stats.derived} | null=${stats.null}`);
    if (DRY_RUN) console.log('\n   (dry run — nada escrito)');
}

main().catch(err => {
    console.error('❌ Erro fatal:', err);
    process.exit(1);
});
