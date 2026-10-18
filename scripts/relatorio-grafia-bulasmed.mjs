// DIAGNÓSTICO (SOMENTE LEITURA): conta regexmed.calculo (Etapa A) e mostra exemplos. Não grava nada.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();

let last = null, total = 0, comCalc = 0, comAtivos = 0, comKcal = 0;
const porBase = {}, ex = [], porNome = {};
for (;;) {
    let q = db.collection('medication_profiles').orderBy('__name__').limit(1000).select('regexmed.name', 'regexmed.ativos', 'regexmed.calculo', 'cmed.presentation');
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    if (snap.empty) break;
    for (const d of snap.docs) {
        total += 1;
        if (Array.isArray(d.get('regexmed.ativos'))) comAtivos += 1;
        const c = d.get('regexmed.calculo');
        if (!c) continue;
        comCalc += 1;
        if (c.kcal_por_L !== null) comKcal += 1;
        porBase[c.base] = (porBase[c.base] || 0) + 1;
        const nome = d.get('regexmed.name');
        porNome[nome] = (porNome[nome] || 0) + 1;
        if (ex.length < 400) ex.push([nome, d.get('cmed.presentation'), c.volume_mL, c.kcal_por_L, c.kcal_por_embalagem, c.osmolaridade_mOsm_L, JSON.stringify(c.mEq_por_L), c.base]);
    }
    last = snap.docs[snap.docs.length - 1];
    if (snap.size < 1000) break;
}
console.log(JSON.stringify({ total, com_ativos: comAtivos, com_calculo: comCalc, com_kcal: comKcal, porBase }));
console.log('Por nome (top):', JSON.stringify(Object.entries(porNome).sort((a, b) => b[1] - a[1]).slice(0, 25)));
const pick = (re, n) => ex.filter((e) => re.test(e[0])).slice(0, n);
console.log('Glicose:', JSON.stringify(pick(/^Glicose$/i, 4)));
console.log('Fisiológico:', JSON.stringify(pick(/^Cloreto De S[óo]dio$/i, 4)));
console.log('Glicofisiológico:', JSON.stringify(ex.filter((e) => /solucao_padrao/.test(e[7])).slice(0, 6)));
console.log('Extremos osm:', JSON.stringify(ex.slice().sort((a, b) => b[5] - a[5]).slice(0, 5)));
fs.writeFileSync('relatorio-grafia-bulasmed.csv', 'ok\n');
