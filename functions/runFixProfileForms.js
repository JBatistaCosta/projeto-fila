'use strict';
/**
 * functions/runFixProfileForms.js
 * Re-deriva cmed.form de cmed.presentation para TODOS medication_profiles,
 * incluindo profiles órfãos (EANs não presentes na versão ativa).
 *
 * Usa reprocessRegexFields com os campos cmed.* do profile.
 * Atualiza cmed.form + cmed.parsed + cmed.concentration quando mudam.
 * Depois re-calcula substance_group_id e atualiza substance_groups.
 *
 * Uso:
 *   node functions/runFixProfileForms.js
 *   node functions/runFixProfileForms.js --batch=200 --dryRun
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
const { buildGroupId, buildGroupDisplayName } = require('./medicationProfiles.js');

// ── args ──────────────────────────────────────────────────────────────────────
const batchArg  = process.argv.find(a => a.startsWith('--batch='));
const BATCH     = batchArg ? parseInt(batchArg.split('=')[1], 10) : 300;
const DRY_RUN   = process.argv.includes('--dryRun');

const FV = admin.firestore.FieldValue;

function arraysEqual(a, b) {
    if (a.length !== b.length) return false;
    const sa = new Set(a);
    return b.every(x => sa.has(x));
}

async function main() {
    console.log(`\n🔧 Fix Profile Forms${DRY_RUN ? ' (DRY RUN)' : ''}`);
    console.log(`   batch: ${BATCH}\n`);

    const runId = `fix_forms_${Date.now()}`;
    const runRef = db.collection('etl_runs').doc(runId);

    if (!DRY_RUN) {
        await runRef.set({
            type: 'fix_profile_forms',
            status: 'running',
            processed: 0,
            updated: 0,
            errors: 0,
            started_at: FV.serverTimestamp(),
        });
    }

    let lastDoc = null;
    let processed = 0;
    let updated = 0;
    let errors = 0;
    const groupUpdates = new Map(); // groupId → { substance, concentration, form, member_count }
    const startedAt = Date.now();

    while (true) {
        let q = db.collection('medication_profiles').orderBy('__name__').limit(BATCH);
        if (lastDoc) q = q.startAfter(lastDoc);
        const snap = await q.get();
        if (snap.empty) break;

        const writeBatch = db.batch();
        let batchWrites = 0;

        for (const docSnap of snap.docs) {
            processed++;
            const data = docSnap.data();
            const cmed = data.cmed || {};

            if (!cmed.presentation) { continue; }

            try {
                // Monta input para reprocessRegexFields usando cmed.*
                const medData = {
                    presentation:        cmed.presentation,
                    name:                cmed.name || data.substance || '',
                    trade_name:          cmed.trade_name || '',
                    default_manufacturer: cmed.manufacturer || '',
                    registro_anvisa:     cmed.registro_anvisa || '',
                    ean_list:            cmed.ean_list || [],
                    // Preserva campos que não precisamos recalcular
                    therapeutic_class:   cmed.therapeutic_class || null,
                    is_high_alert:       cmed.is_high_alert || false,
                    base_cost:           cmed.base_cost ?? null,
                };

                const reprocessed = reprocessRegexFields(medData);

                // Verifica se algo relevante mudou → só escreve se necessário
                const formChanged   = reprocessed.form !== cmed.form;
                const concChanged   = reprocessed.concentration !== cmed.concentration;
                const termsChanged  = !arraysEqual(reprocessed.search_terms || [], cmed.search_terms || []);
                const lowerChanged  = !cmed.name_lower || !cmed.trade_name_lower;
                const needsUpdate   = formChanged || concChanged || termsChanged || lowerChanged;

                if (!needsUpdate) continue;

                if (DRY_RUN) {
                    if (formChanged) {
                        console.log(`  [DRY] ${docSnap.id.slice(0,12)} | ${cmed.presentation?.slice(0,40)}`);
                        console.log(`        form: "${cmed.form}" → "${reprocessed.form}"`);
                    }
                    updated++;
                    continue;
                }

                // Calcula novo groupId baseado no form recalculado
                const newCmed = { ...cmed, ...reprocessed };
                const newGroupId = buildGroupId ? buildGroupId(newCmed) : null;
                const oldGroupId = data.substance_group_id || null;

                const patch = {
                    'cmed.form':               reprocessed.form || cmed.form,
                    'cmed.concentration':      reprocessed.concentration || cmed.concentration,
                    'cmed.parsed':             reprocessed.parsed,
                    'cmed.regex_confidence':   reprocessed.regex_confidence,
                    'cmed.ai_required':        reprocessed.ai_required,
                    'cmed.search_terms':       reprocessed.search_terms || [],
                    'cmed.name_lower':         reprocessed.name_lower || (cmed.name || '').toLowerCase(),
                    'cmed.trade_name_lower':   reprocessed.trade_name_lower || (cmed.trade_name || '').toLowerCase(),
                    updated_at: FV.serverTimestamp(),
                };

                if (newGroupId && newGroupId !== oldGroupId) {
                    patch.substance_group_id = newGroupId;
                    // Registra para atualizar substance_groups depois
                    if (!groupUpdates.has(newGroupId)) {
                        groupUpdates.set(newGroupId, {
                            substance:     newCmed.name || '',
                            concentration: reprocessed.concentration || cmed.concentration || '',
                            form:          reprocessed.form || cmed.form || '',
                            label:         buildGroupDisplayName ? buildGroupDisplayName(newCmed) : newGroupId,
                            member_count:  0,
                        });
                    }
                    groupUpdates.get(newGroupId).member_count++;
                }

                writeBatch.update(docSnap.ref, patch);
                batchWrites++;
                updated++;

            } catch (e) {
                errors++;
                if (errors <= 5) console.error(`  ⚠ Erro em ${docSnap.id}:`, e.message);
            }
        }

        if (!DRY_RUN && batchWrites > 0) {
            await writeBatch.commit();
        }

        lastDoc = snap.docs[snap.docs.length - 1];
        const elapsed = ((Date.now() - startedAt) / 1000).toFixed(0);
        process.stdout.write(
            `\r   Processados: ${processed} | Atualizados: ${updated} | Erros: ${errors} | ${elapsed}s   `
        );

        if (!DRY_RUN && processed % (BATCH * 5) === 0) {
            await runRef.update({ processed, updated, errors });
        }
    }

    // Atualiza substance_groups afetados
    if (!DRY_RUN && groupUpdates.size > 0) {
        console.log(`\n\n   Atualizando ${groupUpdates.size} substance_groups…`);
        const gBatch = db.batch();
        for (const [groupId, gData] of groupUpdates.entries()) {
            gBatch.set(db.collection('substance_groups').doc(groupId), {
                substance:    gData.substance,
                concentration: gData.concentration,
                form:          gData.form,
                label:         gData.label,
                member_count:  gData.member_count,
                updated_at:   FV.serverTimestamp(),
            }, { merge: true });
        }
        await gBatch.commit();
    }

    const totalElapsed = ((Date.now() - startedAt) / 1000).toFixed(1);

    if (!DRY_RUN) {
        await runRef.update({
            status: 'completed',
            processed, updated, errors,
            completed_at: FV.serverTimestamp(),
        });
    }

    console.log(`\n\n✅ Fix Profile Forms concluído em ${totalElapsed}s`);
    console.log(`   Processados: ${processed}`);
    console.log(`   Atualizados: ${updated}`);
    console.log(`   Erros:       ${errors}`);
    if (DRY_RUN) console.log('\n   (dry run — nenhuma escrita realizada)');
    process.exit(0);
}

main().catch(err => {
    console.error('\n❌ Erro:', err.message || err);
    process.exit(1);
});
