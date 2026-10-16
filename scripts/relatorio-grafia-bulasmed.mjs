// Relatório (SOMENTE LEITURA) de grafia de marcas: compara cmed.trade_name dos perfis com o nome do BulasMed
// (data/bulasmed_nomes.json, gerado por scripts/gerar-bulasmed-modulo.py) e lista onde só mudam maiúsculas
// (siglas e maiúscula no meio da marca). Não grava nada no banco. Saída: CSV em relatorio-grafia-bulasmed.csv.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();
const { bulasmedKey } = await import('../public/src/utils/bulasmed.js');
const { formatBrandName } = await import('../public/src/utils/medicalName.js');
const nomes = JSON.parse(fs.readFileSync(new URL('../data/bulasmed_nomes.json', import.meta.url), 'utf8'));

const linhas = new Map();   // marca no cadastro -> { bulasmed, perfis }
let lidos = 0, last = null;
for (;;) {
    let q = db.collection('medication_profiles').orderBy('__name__').limit(500).select('cmed.trade_name');
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    if (snap.empty) break;
    for (const d of snap.docs) {
        lidos += 1;
        const marca = String(d.get('cmed.trade_name') ?? '').trim();
        if (!marca) continue;
        const bm = nomes[bulasmedKey(marca)];
        if (!bm) continue;
        const nosso = formatBrandName(marca);
        if (nosso === bm || nosso.toLowerCase() !== bm.toLowerCase()) continue;   // só diferenças de caixa
        // Só o que o BulasMed sabe e a regra não: sigla (2 a 5 letras em caixa alta) ou maiúscula no meio da palavra.
        // Title Case do BulasMed ("De", "Hidratado") é ruído e fica de fora.
        const a = nosso.split(/\s+/), b = bm.split(/\s+/);
        const util = a.length === b.length && b.some((w, i) => w !== a[i] && (/[a-z][A-Z]/.test(w) || /^[A-Z]{2,5}$/.test(w.replace(/[^A-Za-z]/g, ''))));
        if (!util) continue;
        const l = linhas.get(marca) || { bulasmed: bm, perfis: 0 };
        l.perfis += 1;
        linhas.set(marca, l);
    }
    last = snap.docs[snap.docs.length - 1];
    if (snap.size < 500) break;
}
const aspas = (t) => `"${String(t).replace(/"/g, '""')}"`;
const csv = ['marca_no_cadastro,marca_formatada_pelo_app,nome_no_bulasmed,perfis,aprovar'].concat(
    [...linhas].sort((a, b) => a[0].localeCompare(b[0])).map(([m, l]) => [aspas(m), aspas(formatBrandName(m)), aspas(l.bulasmed), l.perfis, ''].join(','))).join('\n');
fs.writeFileSync('relatorio-grafia-bulasmed.csv', '﻿' + csv + '\n');
console.log(`Perfis lidos: ${lidos} · marcas com grafia diferente do BulasMed: ${linhas.size}`);
for (const [m, l] of [...linhas].slice(0, 60)) console.log(`${formatBrandName(m)}  ->  ${l.bulasmed}  (${l.perfis})`);
