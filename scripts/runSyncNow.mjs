/**
 * scripts/runSyncNow.mjs
 * Executa syncMedicationProfiles diretamente via Admin SDK (sem HTTP auth).
 * Usa Application Default Credentials do Firebase CLI.
 *
 * Uso:
 *   node scripts/runSyncNow.mjs
 *   node scripts/runSyncNow.mjs --versionId cmed_site_v_20260513_1430
 */

import { createRequire } from 'module';
import { parseArgs } from 'util';

const require = createRequire(import.meta.url);

// ── args ──────────────────────────────────────────────────────────────────────
const { values: args } = parseArgs({
    options: { versionId: { type: 'string' } },
    strict: false,
});
if (!args.versionId) args.versionId = null;

// ── Firebase Admin init ───────────────────────────────────────────────────────
const admin = require('firebase-admin');

if (!admin.apps.length) {
    admin.initializeApp({
        projectId: 'fila-atendimento-472912',
        credential: admin.credential.applicationDefault(),
    });
}

// ── Importa runSync do módulo de profiles ─────────────────────────────────────
// (usa require porque medicationProfiles.js é CommonJS)
const { runSync } = require('../functions/medicationProfiles.js');

// ── Executa ───────────────────────────────────────────────────────────────────
const runId = `sync_cli_${Date.now()}`;
console.log(`\n🔄 Iniciando Sync Profiles…`);
console.log(`   runId:     ${runId}`);
console.log(`   versionId: ${args.versionId || '(versão ativa)'}\n`);

const startedAt = Date.now();

try {
    const result = await runSync({
        versionId:   args.versionId || null,
        runId,
        triggeredBy: 'cli-manual',
    });

    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`\n✅ Sync concluído em ${elapsed}s`);
    console.log(`   Processados: ${result.processed ?? '—'}`);
    console.log(`   Grupos:      ${result.groups_seen ?? '—'}`);
    console.log(`   Erros:       ${result.errors ?? 0}`);
    console.log(`   Status:      ${result.status ?? 'ok'}\n`);
    process.exit(0);
} catch (err) {
    console.error('\n❌ Erro no Sync:', err.message || err);
    process.exit(1);
}
