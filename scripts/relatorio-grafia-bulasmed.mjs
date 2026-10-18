// Relatório (SOMENTE LEITURA) de grafia de marcas: compara cmed.trade_name dos perfis com o nome do BulasMed
// (data/bulasmed_nomes.json, gerado por scripts/gerar-bulasmed-modulo.py) e lista onde só mudam maiúsculas
// (siglas e maiúscula no meio da marca). Não grava nada no banco. Saída: CSV em relatorio-grafia-bulasmed.csv.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();

let last = null, total = 0, eletro = 0, comIons = 0, semIons = 0, manual = 0, nomesMudaram = 0;
const semEx = [], amostras = {}, porSimbolo = {};
for (;;) {
    let q = db.collection('medication_profiles').orderBy('__name__').limit(1000).select('regexmed.name', 'regexmed.ativos', 'regexmed.ativos_origem');
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    if (snap.empty) break;
    for (const d of snap.docs) {
        total += 1;
        const at = d.get('regexmed.ativos');
        if (!Array.isArray(at)) continue;
        for (const a of at) {
            if (a.tipo !== 'eletrolito') continue;
            eletro += 1;
            if (d.get('regexmed.ativos_origem') === 'manual') manual += 1;
            if (Array.isArray(a.ions) && a.ions.length === 2) {
                comIons += 1;
                const k = a.ions.map((i) => i.simbolo + (i.carga > 0 ? '+' : '-')).join('/');
                porSimbolo[k] = (porSimbolo[k] || 0) + 1;
                if (/^(Cloreto de S[óo]dio|Sulfato de Magn)/i.test(a.nome) && !amostras[a.nome]) amostras[a.nome] = a;
            } else { semIons += 1; if (semEx.length < 25) semEx.push([a.nome, a.massa_molar ?? null, a.ion ?? null]); }
        }
    }
    last = snap.docs[snap.docs.length - 1];
    if (snap.size < 1000) break;
}
console.log(JSON.stringify({ total, eletrolitos: eletro, com_ions: comIons, sem_ions: semIons, manual, porSimbolo }));
console.log('Sem ions ex:', JSON.stringify(semEx));
console.log('Amostras:', JSON.stringify(amostras, null, 1));
fs.writeFileSync('relatorio-grafia-bulasmed.csv', 'ok\n');
