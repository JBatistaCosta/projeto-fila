'use strict';
/**
 * functions/runCleanGroups.js
 * Limpeza de substance_groups:
 *   1. Remove campo `label` redundante (stale snake_case)
 *   2. Remove campo `group_id` redundante (igual ao doc id)
 *   3. Garante enrichment_status='pending' quando ausente
 *   4. Normaliza substance: "A;b" → "A + B" (separador + Title Case na 2ª palavra)
 *      e re-gera display_name a partir do substance normalizado
 *
 * Uso:
 *   node functions/runCleanGroups.js
 *   node functions/runCleanGroups.js --dryRun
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

function toPtBrDecimal(s) {
    if (s == null) return s;
    return String(s).replace(/(\d)\.(\d)/g, '$1,$2');
}

/** Capitaliza apenas a 1ª letra de cada palavra (preservando hífens). */
function titleCase(s) {
    if (!s) return s;
    return s.toLowerCase().replace(/\b([a-záàâãéêíóôõúç])/g, (m) => m.toUpperCase());
}

/**
 * Normaliza substance:
 *  - "Vildagliptina;cloridrato De Metformina" → "Vildagliptina + Cloridrato De Metformina"
 *  - "A + b" → "A + B"
 *  - mantém substâncias únicas intactas (só title case)
 */
function normalizeSubstance(s) {
    if (!s) return s;
    // Aceita ";" ou "+" como separador
    const parts = String(s).split(/\s*[;+]\s*/).filter(Boolean);
    return parts.map(p => titleCase(p.trim())).join(' + ');
}

function buildDisplayName(g) {
    const substance = (g.substance || '').trim();
    const conc      = toPtBrDecimal((g.concentration || '').trim());
    const form      = (g.form || '').trim();
    return [substance, conc, form].filter(Boolean).join(' ');
}

/**
 * Para grupos compostos, o campo `substance` pode ter só a 1ª substância
 * (ex: "Dexametasona" para o grupo "dexametasona_clotrimazol__..."),
 * mas o display_name antigo continha o composto completo
 * ("Dexametasona + Clotrimazol Xmg/g + Ymg/g Creme").
 *
 * Esta função reconstrói o composto desfazendo o display_name antigo
 * via .endsWith(form) e .endsWith(conc).
 */
function extractCompoundSubstance(displayName, conc, form) {
    if (!displayName) return null;
    let s = String(displayName).trim();

    if (form) {
        const suffix = ' ' + form;
        if (s.endsWith(suffix)) s = s.slice(0, -suffix.length).trim();
    }
    // Tenta com a concentração em ambos os formatos (com ponto e com vírgula PT-BR)
    if (conc) {
        const concPt    = toPtBrDecimal(conc);
        const concDot   = String(conc).replace(/,/g, '.');
        for (const c of [concPt, concDot, conc]) {
            const suffix = ' ' + c;
            if (s.endsWith(suffix)) { s = s.slice(0, -suffix.length).trim(); break; }
        }
    }
    return s || null;
}

async function main() {
    console.log(`\n🧹 Clean substance_groups${DRY_RUN ? ' (DRY RUN)' : ''}\n`);

    const startedAt = Date.now();
    const snap = await db.collection('substance_groups').get();
    console.log(`   ${snap.size} groups encontrados.\n`);

    const updates = [];
    const stats = {
        removeLabel:    0,
        removeGroupId:  0,
        setEnrichment:  0,
        normalizeSub:   0,
        regenName:      0,
    };

    for (const docSnap of snap.docs) {
        const data = docSnap.data();
        const patch = {};
        let changed = false;

        // (1) Remove `label` se for igual ao doc id (stale snake_case)
        if (data.label !== undefined) {
            patch.label = FV.delete();
            stats.removeLabel++;
            changed = true;
        }
        // (2) Remove `group_id` (sempre redundante)
        if (data.group_id !== undefined) {
            patch.group_id = FV.delete();
            stats.removeGroupId++;
            changed = true;
        }
        // (3) enrichment_status default
        if (!data.enrichment_status) {
            patch.enrichment_status = 'pending';
            stats.setEnrichment++;
            changed = true;
        }
        // (4a) Detecta grupo composto: display_name antigo pode ter mais substâncias
        //     do que o campo `substance` (que pode ter ficado simplificado).
        const extracted = extractCompoundSubstance(data.display_name, data.concentration, data.form);
        let candidateSubstance = data.substance;
        if (extracted && /[+;]/.test(extracted) && !/[+;]/.test(data.substance || '')) {
            // display_name antigo tem composto, mas substance ficou simples → recupera composto
            candidateSubstance = extracted;
        }

        // (4b) Normaliza substance (";" → " + " + Title Case)
        const normalizedSub = normalizeSubstance(candidateSubstance);
        if (normalizedSub && normalizedSub !== data.substance) {
            patch.substance = normalizedSub;
            stats.normalizeSub++;
            changed = true;
        }
        // Re-gera display_name (sempre, para refletir o substance normalizado e conc PT-BR)
        const newName = buildDisplayName({
            ...data,
            substance: patch.substance ?? data.substance,
        });
        if (newName && newName !== data.display_name) {
            patch.display_name = newName;
            stats.regenName++;
            changed = true;
        }

        if (changed) {
            patch.updated_at = FV.serverTimestamp();
            updates.push({ ref: docSnap.ref, patch, sample: { id: docSnap.id, old: data, new: patch } });
        }
    }

    console.log(`   Mudanças por categoria:`);
    Object.entries(stats).forEach(([k, n]) => console.log(`     ${k.padEnd(20)} : ${n}`));
    console.log(`   Total de docs a atualizar: ${updates.length}\n`);

    if (DRY_RUN) {
        console.log('   Preview (5 primeiros):');
        updates.slice(0, 5).forEach(u => {
            console.log(`\n     ID: ${u.sample.id.slice(0,70)}`);
            for (const [k, v] of Object.entries(u.patch)) {
                if (k === 'updated_at') continue;
                const oldVal = u.sample.old[k];
                const newVal = v?._methodName === 'deleteField' ? '<DELETE>' : v;
                console.log(`       ${k}: ${JSON.stringify(oldVal)?.slice(0,60)} → ${JSON.stringify(newVal)?.slice(0,60)}`);
            }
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
    console.log(`\n\n✅ Cleanup concluído em ${elapsed}s — ${updates.length} groups atualizados.`);
    process.exit(0);
}

main().catch(err => {
    console.error('\n❌ Erro:', err.message || err);
    process.exit(1);
});
