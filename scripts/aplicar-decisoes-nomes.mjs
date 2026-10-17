// Aplica as decisões de revisão de nomes (regexmed.name_review) da versão CMED indicada.
// Uso: node scripts/aplicar-decisoes-nomes.mjs <versionId> [--aplicar]
// Sem --aplicar só mostra o que faria (nada é gravado).
//  - ids em USAR_MARCA_CMED: marca (trade_name) passa a ser a da CMED
//  - ids em USAR_NOME_CMED:  nome passa a ser o da CMED
//  - demais: mantém o do sistema e guarda name_review_dismissed (o sync não marca de novo esse nome)
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();
const FV = admin.firestore.FieldValue;

const V = process.argv[2];
const APLICAR = process.argv.includes('--aplicar');
if (!V) { console.error('Informe o versionId'); process.exit(1); }

const USAR_MARCA_CMED = new Set([ // Drosperinona → Drospirenona
    '1058307900018', '1058307900026', '1058307900042', '1058307900050', '1058307900069',
    '1181902600018', '1181902600026', '1181902600042', '1181902600050', '1181902600069',
]);
const USAR_NOME_CMED = new Set([ // Plusvac: "L de Carneiro" → "lã de Carneiro"
    '1172900090013', '1172900090021', '1172900090031', '1172900090048', '1172900090056',
    '1172900090064', '1172900090072', '1172900090080', '1172900090099',
]);
const pretty = (t) => (typeof t === 'string' && t.includes(';')) ? t.split(';').map(x => x.trim()).filter(Boolean).join(' – ') : (t ?? null);

const P = db.collection('medication_profiles');
const snap = await P.where('regexmed.name_review.seen_in_version', '==', V).get();
console.log(`Para revisar nesta versão: ${snap.size}`);
const ids = new Set(snap.docs.map(d => d.id));
for (const i of [...USAR_MARCA_CMED, ...USAR_NOME_CMED]) if (!ids.has(i)) { console.error('Falta na lista de revisão:', i); process.exit(1); }

let marca = 0, nome = 0, manter = 0;
let batch = db.batch(), n = 0;
for (const d of snap.docs) {
    const nr = d.get('regexmed.name_review');
    const patch = { 'regexmed.name_review': FV.delete() };
    if (USAR_MARCA_CMED.has(d.id)) {
        patch['regexmed.trade_name'] = pretty(nr.cmed_trade_name);
        patch['regexmed.name_review_dismissed'] = FV.delete();
        marca++;
    } else if (USAR_NOME_CMED.has(d.id)) {
        patch['regexmed.name'] = pretty(nr.cmed_name);
        patch['regexmed.name_review_dismissed'] = FV.delete();
        nome++;
    } else {
        patch['regexmed.name_review_dismissed'] = { cmed_name: nr.cmed_name ?? null, cmed_trade_name: nr.cmed_trade_name ?? null };
        manter++;
    }
    if (!APLICAR) continue;
    batch.update(d.ref, patch);
    if (++n === 400) { await batch.commit(); batch = db.batch(); n = 0; }
}
if (APLICAR && n) await batch.commit();
console.log(`${APLICAR ? 'APLICADO' : 'SIMULAÇÃO (nada gravado)'}: marca da CMED ${marca}, nome da CMED ${nome}, mantidos ${manter}`);
if (APLICAR) {
    const depois = await P.where('regexmed.name_review.seen_in_version', '==', V).get();
    console.log(`Restam para revisar: ${depois.size}`);
}
