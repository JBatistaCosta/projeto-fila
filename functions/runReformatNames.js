'use strict';
/**
 * functions/runReformatNames.js
 * Re-aplica o formatador PT-BR melhorado em todos os medication_profiles e substance_groups.
 *
 * Campos atualizados por medication_profile:
 *   cmed.name, cmed.trade_name, cmed.manufacturer  → formatMedicalName()
 *   cmed.name_lower, cmed.trade_name_lower          → .toLowerCase()
 *   cmed.form_normalized                            → normalizeFormName(cmed.form)
 *
 * Campos atualizados por substance_group:
 *   display_name                                    → buildGroupDisplayName (recalculado)
 *
 * Uso:
 *   GOOGLE_APPLICATION_CREDENTIALS=functions/serviceAccountKey.json \
 *     node functions/runReformatNames.js
 *   node functions/runReformatNames.js --dryRun
 */

const admin = require('firebase-admin');
if (!admin.apps.length) {
    admin.initializeApp({
        projectId: 'fila-atendimento-472912',
        credential: admin.credential.applicationDefault(),
    });
}

const db = admin.firestore();
const { formatMedicalName, formatTradeName, normalizeFormName } = require('./cmedTransform.js');

const DRY_RUN = process.argv.includes('--dryRun');
const RUN_ID  = `reformat_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`;

/** Reconstrói display_name no mesmo padrão de buildGroupDisplayName */
function rebuildDisplayName(groupData) {
    const cmed = groupData.representative_cmed || {};
    const subs = Array.isArray(cmed.substances_detailed) ? cmed.substances_detailed : null;
    let subStr = '';
    if (subs && subs.length > 0) {
        subStr = subs.map(s => formatMedicalName(s.name || s.dcb || '')).filter(Boolean).join(' + ');
    } else {
        subStr = formatMedicalName(groupData.substance || groupData.display_name || '');
    }
    const conc = (groupData.concentration || '').replace(/(\d)\.(\d)/g, '$1,$2');
    const form = groupData.form || '';
    return [subStr, conc, form].filter(Boolean).join(' ');
}

async function reformatProfiles() {
    console.log('\n   ── medication_profiles ──');
    let lastDoc  = null;
    let processed = 0;
    let changed   = 0;

    while (true) {
        let q = db.collection('medication_profiles').orderBy('__name__').limit(500);
        if (lastDoc) q = q.startAfter(lastDoc);

        const snap = await q.get();
        if (snap.empty) break;

        const updates = [];

        for (const docSnap of snap.docs) {
            const data = docSnap.data();
            const cmed = data.cmed || {};

            const newName       = cmed.name       ? formatMedicalName(cmed.name)       : null;
            const newTrade      = cmed.trade_name  ? formatTradeName(cmed.trade_name)  : null;
            const newManuf      = cmed.manufacturer? formatMedicalName(cmed.manufacturer): null;
            const newFormNorm   = cmed.form        ? normalizeFormName(cmed.form)        : null;
            const newNameLower  = newName  ? newName.toLowerCase()  : null;
            const newTradeLower = newTrade ? newTrade.toLowerCase() : null;

            const delta = {};
            if (newName  && newName  !== cmed.name)        delta['cmed.name']        = newName;
            if (newTrade && newTrade !== cmed.trade_name)   delta['cmed.trade_name']   = newTrade;
            if (newManuf && newManuf !== cmed.manufacturer) delta['cmed.manufacturer'] = newManuf;
            if (newNameLower  !== undefined && newNameLower  !== cmed.name_lower)  delta['cmed.name_lower']  = newNameLower;
            if (newTradeLower !== undefined && newTradeLower !== cmed.trade_name_lower) delta['cmed.trade_name_lower'] = newTradeLower;
            if (newFormNorm && newFormNorm !== cmed.form_normalized) delta['cmed.form_normalized'] = newFormNorm;

            if (Object.keys(delta).length > 0) {
                updates.push({ ref: docSnap.ref, delta });
            }
        }

        if (!DRY_RUN && updates.length > 0) {
            const CHUNK = 400;
            for (let i = 0; i < updates.length; i += CHUNK) {
                const batch = db.batch();
                updates.slice(i, i + CHUNK).forEach(({ ref, delta }) => batch.update(ref, delta));
                await batch.commit();
            }
        }

        changed   += updates.length;
        processed += snap.docs.length;
        lastDoc    = snap.docs[snap.docs.length - 1];

        process.stdout.write(`   processados: ${processed} | alterados: ${changed}\r`);
        if (snap.docs.length < 500) break;
    }

    console.log(`\n   medication_profiles — ${processed} processados, ${changed} alterados`);
    return { processed, changed };
}

async function reformatGroups() {
    console.log('\n   ── substance_groups ──');
    let lastDoc  = null;
    let processed = 0;
    let changed   = 0;

    while (true) {
        let q = db.collection('substance_groups').orderBy('__name__').limit(500);
        if (lastDoc) q = q.startAfter(lastDoc);

        const snap = await q.get();
        if (snap.empty) break;

        const updates = [];

        for (const docSnap of snap.docs) {
            const data = docSnap.data();
            const newDisplayName = rebuildDisplayName(data);

            if (newDisplayName && newDisplayName !== data.display_name) {
                updates.push({ ref: docSnap.ref, delta: { display_name: newDisplayName } });
            }
        }

        if (!DRY_RUN && updates.length > 0) {
            const CHUNK = 400;
            for (let i = 0; i < updates.length; i += CHUNK) {
                const batch = db.batch();
                updates.slice(i, i + CHUNK).forEach(({ ref, delta }) => batch.update(ref, delta));
                await batch.commit();
            }
        }

        changed   += updates.length;
        processed += snap.docs.length;
        lastDoc    = snap.docs[snap.docs.length - 1];

        if (snap.docs.length < 500) break;
    }

    console.log(`   substance_groups — ${processed} processados, ${changed} alterados`);
    return { processed, changed };
}

async function main() {
    console.log(`\n✏️  Reformat Names${DRY_RUN ? ' (DRY RUN)' : ''}`);
    console.log(`   Run ID: ${RUN_ID}\n`);

    const startedAt = Date.now();

    const profResult  = await reformatProfiles();
    const groupResult = await reformatGroups();

    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`\n✅ Reformat concluído em ${elapsed}s`);
    console.log(`   Profiles : ${profResult.processed} processados, ${profResult.changed} alterados`);
    console.log(`   Groups   : ${groupResult.processed} processados, ${groupResult.changed} alterados`);
    if (DRY_RUN) console.log('\n   (dry run — nada escrito)');
}

main().catch(err => {
    console.error('❌ Erro fatal:', err);
    process.exit(1);
});
