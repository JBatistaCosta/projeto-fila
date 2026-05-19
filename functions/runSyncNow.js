'use strict';
/**
 * functions/runSyncNow.js — execução manual do Sync Profiles via Admin SDK.
 * Roda dentro de functions/ para resolver firebase-admin da mesma forma que a CF.
 *
 * Uso:
 *   node functions/runSyncNow.js
 *   node functions/runSyncNow.js --versionId cmed_site_v_20260513_1430
 */

// ── Firebase Admin init ───────────────────────────────────────────────────────
const admin = require('firebase-admin');
if (!admin.apps.length) {
    admin.initializeApp({
        projectId: 'fila-atendimento-472912',
        credential: admin.credential.applicationDefault(),
    });
}

// ── runSync do módulo de profiles ─────────────────────────────────────────────
const { runSync } = require('./medicationProfiles.js');

// ── args simples ─────────────────────────────────────────────────────────────
const versionArg = process.argv.find(a => a.startsWith('--versionId='));
const versionId  = versionArg ? versionArg.split('=')[1] : null;

// ── Executa ───────────────────────────────────────────────────────────────────
const runId = `sync_cli_${Date.now()}`;
console.log('\n🔄 Iniciando Sync Profiles…');
console.log(`   runId:     ${runId}`);
console.log(`   versionId: ${versionId || '(versão ativa)'}\n`);

const startedAt = Date.now();

runSync({ versionId, runId, triggeredBy: 'cli-manual' })
    .then(result => {
        const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
        console.log(`\n✅ Sync concluído em ${elapsed}s`);
        console.log(`   Processados: ${result.processed ?? '—'}`);
        console.log(`   Grupos:      ${result.groups_seen ?? '—'}`);
        console.log(`   Erros:       ${result.errors ?? 0}`);
        process.exit(0);
    })
    .catch(err => {
        console.error('\n❌ Erro no Sync:', err.message || err);
        process.exit(1);
    });
