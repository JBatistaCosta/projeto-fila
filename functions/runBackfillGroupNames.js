'use strict';
/**
 * functions/runBackfillGroupNames.js
 * Backfill de display_name em TODOS substance_groups que não têm o campo,
 * derivado de substance/concentration/form. Também normaliza concentration
 * para formato PT-BR (vírgula decimal).
 *
 * Uso:
 *   node functions/runBackfillGroupNames.js
 *   node functions/runBackfillGroupNames.js --dryRun
 *   node functions/runBackfillGroupNames.js --force   # sobrescreve display_name existente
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

const DRY_RUN = process.argv.includes('--dryRun');
const FORCE   = process.argv.includes('--force');

/**
 * Converte decimais "0.5mg/mL" → "0,5mg/mL" (PT-BR).
 * Só toca em pontos cercados por dígitos.
 */
function toPtBrDecimal(s) {
    if (s == null) return s;
    return String(s).replace(/(\d)\.(\d)/g, '$1,$2');
}

/**
 * Monta display_name human-readable a partir dos campos canônicos.
 * Ex: { substance: "Cloridrato De Ondansetrona", concentration: "4mg", form: "Comprimido Orodispersível" }
 *     → "Cloridrato De Ondansetrona 4mg Comprimido Orodispersível"
 */
function buildDisplayName(g) {
    const substance = (g.substance || '').trim();
    const conc      = toPtBrDecimal((g.concentration || '').trim());
    const form      = (g.form || '').trim();
    return [substance, conc, form].filter(Boolean).join(' ');
}

async function main() {
    console.log(`\n🏷  Backfill display_name em substance_groups${DRY_RUN ? ' (DRY RUN)' : ''}`);
    console.log(`   force: ${FORCE}\n`);

    const startedAt = Date.now();
    const snap = await db.collection('substance_groups').get();
    console.log(`   ${snap.size} groups encontrados.`);

    const updates = [];
    for (const docSnap of snap.docs) {
        const data = docSnap.data();
        const newName = buildDisplayName(data);
        if (!newName) continue;

        const newConc = toPtBrDecimal(data.concentration);

        const nameChanged = FORCE || !data.display_name || data.display_name !== newName;
        const concChanged = data.concentration !== newConc;

        if (!nameChanged && !concChanged) continue;

        const patch = { updated_at: FV.serverTimestamp() };
        if (nameChanged) patch.display_name = newName;
        if (concChanged) patch.concentration = newConc;

        updates.push({ ref: docSnap.ref, patch, oldName: data.display_name || docSnap.id });
    }

    console.log(`   Mudanças: ${updates.length}`);

    if (DRY_RUN) {
        console.log('\n   Preview (10 primeiros):');
        updates.slice(0, 10).forEach(u => {
            console.log(`     "${u.oldName.slice(0,55)}" → "${u.patch.display_name?.slice(0,55) || '(sem mudança no nome)'}"`);
            if (u.patch.concentration) console.log(`       conc: → "${u.patch.concentration}"`);
        });
        console.log('\n   (dry run — nada escrito)');
        process.exit(0);
    }

    // Aplica em batches de 400
    let written = 0;
    for (let i = 0; i < updates.length; i += 400) {
        const batch = db.batch();
        updates.slice(i, i + 400).forEach(u => batch.update(u.ref, u.patch));
        await batch.commit();
        written += Math.min(400, updates.length - i);
        process.stdout.write(`\r   escritos: ${written}/${updates.length}`);
    }

    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`\n\n✅ Backfill concluído em ${elapsed}s — ${updates.length} groups atualizados.`);
    process.exit(0);
}

main().catch(err => {
    console.error('\n❌ Erro:', err.message || err);
    process.exit(1);
});
