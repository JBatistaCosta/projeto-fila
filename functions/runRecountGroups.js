'use strict';
/**
 * functions/runRecountGroups.js
 * Recalcula member_count de TODOS substance_groups baseado em medication_profiles.
 * Corrige groups órfãos (que perderam todos os membros e ficaram com count stale).
 *
 * Uso:
 *   node functions/runRecountGroups.js
 *   node functions/runRecountGroups.js --dryRun
 *   node functions/runRecountGroups.js --deleteEmpty   # remove groups com 0 membros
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

const DRY_RUN      = process.argv.includes('--dryRun');
const DELETE_EMPTY = process.argv.includes('--deleteEmpty');

async function main() {
    console.log(`\n🔢 Recount Substance Groups${DRY_RUN ? ' (DRY RUN)' : ''}`);
    console.log(`   deleteEmpty: ${DELETE_EMPTY}\n`);

    const startedAt = Date.now();

    // 1. Conta profiles por substance_group_id
    console.log('   Lendo medication_profiles…');
    const counts = new Map();   // groupId → number
    let lastDoc = null;
    let processed = 0;
    while (true) {
        let q = db.collection('medication_profiles')
            .orderBy('__name__').limit(500);
        if (lastDoc) q = q.startAfter(lastDoc);
        const snap = await q.get();
        if (snap.empty) break;

        snap.docs.forEach(d => {
            const gid = d.data().substance_group_id;
            if (gid) counts.set(gid, (counts.get(gid) || 0) + 1);
        });
        processed += snap.size;
        lastDoc = snap.docs[snap.docs.length - 1];
        process.stdout.write(`\r   profiles lidos: ${processed} | groups distintos: ${counts.size}`);
    }
    console.log();

    // 2. Lê todos substance_groups existentes
    console.log('\n   Lendo substance_groups existentes…');
    const groupSnap = await db.collection('substance_groups').get();
    console.log(`   ${groupSnap.size} groups encontrados.`);

    // 3. Decide updates
    const updates = [];   // { ref, action: 'update'|'delete', newCount }
    const seenGroupIds = new Set();

    for (const docSnap of groupSnap.docs) {
        const id = docSnap.id;
        const oldCount = docSnap.data().member_count || 0;
        const newCount = counts.get(id) || 0;
        seenGroupIds.add(id);

        if (newCount === oldCount) continue;

        if (newCount === 0 && DELETE_EMPTY) {
            updates.push({ ref: docSnap.ref, action: 'delete', newCount, oldCount });
        } else {
            updates.push({ ref: docSnap.ref, action: 'update', newCount, oldCount });
        }
    }

    // 4. Groups que existem em profiles mas NÃO em substance_groups (precisam ser criados)
    for (const [gid, count] of counts.entries()) {
        if (!seenGroupIds.has(gid)) {
            updates.push({
                ref: db.collection('substance_groups').doc(gid),
                action: 'create',
                newCount: count,
                oldCount: 0,
            });
        }
    }

    console.log(`\n   Mudanças a aplicar: ${updates.length}`);
    const byAction = updates.reduce((acc, u) => { acc[u.action] = (acc[u.action] || 0) + 1; return acc; }, {});
    Object.entries(byAction).forEach(([a, n]) => console.log(`     ${a}: ${n}`));

    if (DRY_RUN) {
        console.log('\n   Top 10 mudanças (preview):');
        updates.slice(0, 10).forEach(u => {
            console.log(`     ${u.action.padEnd(6)} ${u.ref.id.slice(0,60).padEnd(62)} ${u.oldCount} → ${u.newCount}`);
        });
        console.log('\n   (dry run — nada escrito)');
        process.exit(0);
    }

    // 5. Aplica em batches de 400
    console.log('\n   Aplicando mudanças…');
    let written = 0;
    for (let i = 0; i < updates.length; i += 400) {
        const batch = db.batch();
        const chunk = updates.slice(i, i + 400);
        for (const u of chunk) {
            if (u.action === 'delete') {
                batch.delete(u.ref);
            } else if (u.action === 'create') {
                // Pega substance/conc/form do primeiro profile do grupo
                const sample = await db.collection('medication_profiles')
                    .where('substance_group_id', '==', u.ref.id).limit(1).get();
                if (!sample.empty) {
                    const cmed = sample.docs[0].data().cmed || {};
                    const conc = (cmed.concentration || '').replace(/(\d)\.(\d)/g, '$1,$2');
                    // Para associações, junta todas as substâncias com " + "
                    const subs = Array.isArray(cmed.substances_detailed) ? cmed.substances_detailed : [];
                    const isAssociation = subs.length > 1;
                    const substance = isAssociation
                        ? subs.map(s => s.name).filter(Boolean).join(' + ')
                        : (cmed.name || '');
                    const form = cmed.form || '';
                    batch.set(u.ref, {
                        substance,
                        concentration: conc,
                        form,
                        is_association: isAssociation,
                        associated_substances: isAssociation ? subs.map(s => s.name).filter(Boolean) : [],
                        display_name:  [substance, conc, form].filter(Boolean).join(' '),
                        member_count:  u.newCount,
                        enrichment_status: 'pending',
                        created_at:    FV.serverTimestamp(),
                        updated_at:    FV.serverTimestamp(),
                    });
                }
            } else {
                batch.update(u.ref, {
                    member_count: u.newCount,
                    updated_at:   FV.serverTimestamp(),
                });
            }
        }
        await batch.commit();
        written += chunk.length;
        process.stdout.write(`\r   escritos: ${written}/${updates.length}`);
    }

    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`\n\n✅ Recount concluído em ${elapsed}s`);
    console.log(`   Updates: ${byAction.update || 0}`);
    console.log(`   Creates: ${byAction.create || 0}`);
    console.log(`   Deletes: ${byAction.delete || 0}`);
    process.exit(0);
}

main().catch(err => {
    console.error('\n❌ Erro:', err.message || err);
    process.exit(1);
});
