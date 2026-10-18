// DIAGNÓSTICO (SOMENTE LEITURA): sais de sódio/potássio de fármacos nos ativos. Não grava nada.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();
let last = null, total = 0;
const porAtivo = {};
for (;;) {
    let q = db.collection('medication_profiles').orderBy('__name__').limit(1000).select('regexmed.ativos', 'regexmed.status');
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    if (snap.empty) break;
    for (const d of snap.docs) {
        total += 1;
        if (d.get('regexmed.status') === 'inactive') continue;
        for (const a of d.get('regexmed.ativos') || []) {
            if (a.tipo === 'eletrolito') continue;
            const t = `${a.sal || ''} ${a.forma_salina || ''}`;
            if (/s[oó]d|pot[aá]ss/i.test(t)) { const k = `${a.nome} | ${a.sal || ''} | ${a.hidratacao || ''}`; porAtivo[k] = (porAtivo[k] || 0) + 1; }
        }
    }
    last = snap.docs[snap.docs.length - 1];
    if (snap.size < 1000) break;
}
const e = Object.entries(porAtivo).sort((a, b) => b[1] - a[1]);
console.log(JSON.stringify({ total, distintos: e.length, perfis: e.reduce((s, x) => s + x[1], 0) }));
console.log('Sais:', JSON.stringify(e.slice(0, 120)));
fs.writeFileSync('relatorio-grafia-bulasmed.csv', 'ok\n');
