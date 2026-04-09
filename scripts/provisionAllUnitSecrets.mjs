/**
 * provisionAllUnitSecrets.mjs
 *
 * Provisiona chaves AES-256 de criptografia para TODAS as unidades (institutions)
 * que ainda não possuem um documento em `unit_secrets/{unitId}`.
 *
 * ─ IDEMPOTENTE ────────────────────────────────────────────────────────────────
 *  Unidades que JÁ possuem chave são puladas (NÃO são rotacionadas).
 *  Pode ser executado múltiplas vezes com segurança.
 *
 * ─ REQUISITOS ─────────────────────────────────────────────────────────────────
 *  1. Node.js 18+ (ESM nativo)
 *  2. Credenciais Admin SDK. Escolha UMA das opções:
 *     a) Variável de ambiente GOOGLE_APPLICATION_CREDENTIALS apontando para o
 *        arquivo JSON da service-account do Firebase (Console → Configurações
 *        do Projeto → Contas de Serviço → Gerar nova chave privada).
 *     b) Rodar em ambiente já autenticado: `gcloud auth application-default login`
 *  3. Dependência: firebase-admin  (já instalada em functions/node_modules)
 *
 * ─ USO ────────────────────────────────────────────────────────────────────────
 *  Dry run (apenas mostra o que faria, sem escrever):
 *    node scripts/provisionAllUnitSecrets.mjs --dry-run
 *
 *  Provisionar tudo que falta:
 *    node scripts/provisionAllUnitSecrets.mjs
 *
 *  Provisionar apenas uma unidade específica:
 *    node scripts/provisionAllUnitSecrets.mjs --unit C2UTpsgGaSHg6LVq7GfK
 *
 *  FORÇAR rotação de TODAS as unidades (⚠ invalida TODOS os QR Codes antigos):
 *    node scripts/provisionAllUnitSecrets.mjs --rotate-all
 *
 *  Rotacionar apenas uma unidade específica:
 *    node scripts/provisionAllUnitSecrets.mjs --unit C2UTpsgGaSHg6LVq7GfK --rotate
 *
 * ─ SAÍDA ──────────────────────────────────────────────────────────────────────
 *  Para cada unidade: [provisioned] | [skipped-exists] | [rotated] | [dry-run]
 *  Final: resumo com contagens.
 *
 * ─ SEGURANÇA ──────────────────────────────────────────────────────────────────
 *  • A chave gerada NÃO é impressa no terminal (só o fato de ter sido gravada).
 *  • unit_secrets é coleção privada (regras Firestore: allow: if false).
 *  • Apenas Admin SDK (este script ou Cloud Functions) pode lê-la/gravá-la.
 */

import admin from 'firebase-admin';
import crypto from 'node:crypto';
import process from 'node:process';

// ── Parse argumentos ─────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const DRY_RUN    = args.includes('--dry-run');
const ROTATE_ALL = args.includes('--rotate-all');
const ROTATE_ONE = args.includes('--rotate');
const unitIdx    = args.indexOf('--unit');
const ONLY_UNIT  = unitIdx >= 0 ? args[unitIdx + 1] : null;

if (ROTATE_ALL && ONLY_UNIT) {
    console.error('❌ --rotate-all e --unit são mutuamente exclusivos.');
    process.exit(1);
}

// ── Inicialização Admin SDK ──────────────────────────────────────────────────
try {
    admin.initializeApp({
        // Usa GOOGLE_APPLICATION_CREDENTIALS ou ADC automaticamente
        projectId: 'fila-atendimento-472912',
    });
} catch (e) {
    console.error('❌ Falha ao inicializar Firebase Admin SDK:', e.message);
    console.error('   Verifique GOOGLE_APPLICATION_CREDENTIALS ou rode:');
    console.error('   gcloud auth application-default login');
    process.exit(1);
}

const db = admin.firestore();

// ── Gerador de chave AES-256 ─────────────────────────────────────────────────
const genKey = () => crypto.randomBytes(32).toString('hex');

// ── Core: processa uma unidade ───────────────────────────────────────────────
async function processUnit(unitId, { forceRotate = false } = {}) {
    const ref = db.collection('unit_secrets').doc(unitId);
    const snap = await ref.get();
    const exists = snap.exists;

    if (exists && !forceRotate) {
        console.log(`  ⏭️  [skipped-exists] ${unitId}`);
        return 'skipped';
    }

    if (DRY_RUN) {
        console.log(`  🟡 [dry-run] ${unitId} (${exists ? 'rotaria' : 'provisionaria'})`);
        return exists ? 'would-rotate' : 'would-provision';
    }

    const payload = {
        encryption_key: genKey(),
        created_at: exists ? snap.data().created_at : admin.firestore.FieldValue.serverTimestamp(),
        created_by: exists ? snap.data().created_by : 'bootstrap-script',
        rotated_at: exists ? admin.firestore.FieldValue.serverTimestamp() : null,
    };

    await ref.set(payload, { merge: false });

    if (exists) {
        console.log(`  🔄 [rotated]     ${unitId}`);
        return 'rotated';
    } else {
        console.log(`  ✅ [provisioned] ${unitId}`);
        return 'provisioned';
    }
}

// ── Main ─────────────────────────────────────────────────────────────────────
(async () => {
    const tag = DRY_RUN ? ' (DRY RUN — nada será escrito)' : '';
    console.log(`🔐 Provisionamento de unit_secrets${tag}`);
    console.log('──────────────────────────────────────────');

    const counts = { provisioned: 0, rotated: 0, skipped: 0, 'would-provision': 0, 'would-rotate': 0 };

    if (ONLY_UNIT) {
        // Valida que a unidade existe
        const instSnap = await db.collection('institutions').doc(ONLY_UNIT).get();
        if (!instSnap.exists) {
            console.error(`❌ Institution não encontrada: ${ONLY_UNIT}`);
            process.exit(2);
        }
        console.log(`🎯 Unidade alvo: ${ONLY_UNIT}${ROTATE_ONE ? ' (ROTAÇÃO FORÇADA)' : ''}`);
        const r = await processUnit(ONLY_UNIT, { forceRotate: ROTATE_ONE });
        counts[r] = (counts[r] || 0) + 1;
    } else {
        const instSnap = await db.collection('institutions').get();
        console.log(`📦 ${instSnap.size} instituições encontradas${ROTATE_ALL ? ' (ROTAÇÃO DE TODAS)' : ''}`);
        for (const inst of instSnap.docs) {
            const r = await processUnit(inst.id, { forceRotate: ROTATE_ALL });
            counts[r] = (counts[r] || 0) + 1;
        }
    }

    console.log('──────────────────────────────────────────');
    console.log('📊 Resumo:');
    for (const [k, v] of Object.entries(counts)) {
        if (v > 0) console.log(`   ${k}: ${v}`);
    }
    console.log('✅ Concluído.');
    process.exit(0);
})().catch((e) => {
    console.error('❌ Erro:', e.message);
    console.error(e.stack);
    process.exit(3);
});
