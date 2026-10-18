// DIAGNÓSTICO (SOMENTE LEITURA): confere active_catalog e regexmed.sais_ions. Não grava nada.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();
const cat = await db.collection('active_catalog').get();
const porKind = {}, porTipo = {};
for (const d of cat.docs) { const x = d.data(); porKind[x.kind] = (porKind[x.kind] || 0) + 1; if (x.kind === 'ativo') porTipo[x.tipo] = (porTipo[x.tipo] || 0) + 1; }
console.log('catalogo:', cat.size, JSON.stringify(porKind), JSON.stringify(porTipo));
for (const id of ['a_dipirona', 'a_ceftriaxona', 'x_amoxicilina__clavulanato', 'x_hesperidina__diosmina', 'a_cloreto_de_sodio']) { const s = await db.collection('active_catalog').doc(id).get(); console.log(id, s.exists ? JSON.stringify(s.data(), (k, v) => (v && v._seconds ? 'ts' : v)) : 'NAO EXISTE'); }
let last = null, total = 0, comSais = 0, comCalc = 0, comAtivos = 0; const ex = [], itens = {};
for (;;) {
    let q = db.collection('medication_profiles').orderBy('__name__').limit(1000).select('regexmed.sais_ions', 'regexmed.calculo', 'regexmed.ativos', 'regexmed.name', 'cmed.presentation');
    if (last) q = q.startAfter(last);
    const snap = await q.get(); if (snap.empty) break;
    for (const d of snap.docs) {
        total++;
        if (d.get('regexmed.ativos')) comAtivos++;
        if (d.get('regexmed.calculo')) comCalc++;
        const s = d.get('regexmed.sais_ions');
        if (s) { comSais++; for (const i of s.itens) itens[i.nome] = (itens[i.nome] || 0) + 1; if (ex.length < 400) ex.push([d.get('regexmed.name'), d.get('cmed.presentation'), s]); }
    }
    last = snap.docs[snap.docs.length - 1]; if (snap.size < 1000) break;
}
console.log('perfis', total, 'com ativos', comAtivos, 'com calculo', comCalc, 'com sais_ions', comSais);
console.log('itens:', JSON.stringify(Object.entries(itens).sort((a, b) => b[1] - a[1])));
const pick = (re) => ex.filter((e) => re.test(e[0])).slice(0, 2);
for (const e of [...pick(/ceftriaxona/i), ...pick(/amoxicilina/i), ...pick(/piperacilina/i), ...pick(/ampicilina/i), ...pick(/pantoprazol/i)]) console.log(JSON.stringify([e[0], e[1], e[2].total, e[2].itens.map((i) => [i.nome, i.dose_g, i.mEq_embalagem])]));
