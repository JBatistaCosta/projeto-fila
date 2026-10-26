// SIMULAÇÃO (SOMENTE LEITURA) do ativo principal das substâncias do catálogo RegexMed (medication_profiles).
// Lê regexmed.name, aplica as regras de public/src/utils/ativoPrincipal.js e gera dois CSVs para revisão:
//   simulacao-ativo-principal.csv  → nome, ativos, regra, confiança, nº de perfis (coluna "aprovar" em branco)
//   prefixos-de-sal.csv            → cada palavra de sal/contra-íon/adjetivo vista nos nomes, com contagem
// Não grava nada no banco. Uso: node scripts/simular-ativo-principal.mjs
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();
const { ativoPrincipal, ativoDaParte, PREFIXOS_SAL, CONTRAIONS } = await import('../public/src/utils/ativoPrincipal.js');
const dcb = JSON.parse(fs.readFileSync(new URL('../functions/data/dcb.json', import.meta.url), 'utf8')).codes.map((c) => c.name);
const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const conhecidos = new Set();
for (const n of dcb) { conhecidos.add(semAcento(n)); const r = ativoDaParte(n); if (r.ativo) conhecidos.add(semAcento(r.ativo)); }

const nomes = new Map();   // nome -> nº de perfis
let lidos = 0, last = null;
for (;;) {
    let q = db.collection('medication_profiles').orderBy('__name__').limit(1000).select('regexmed.name', 'regexmed.status');
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    if (snap.empty) break;
    for (const d of snap.docs) {
        lidos += 1;
        if (d.get('regexmed.status') === 'inactive') continue;
        const nome = String(d.get('regexmed.name') ?? '').trim();
        if (nome) nomes.set(nome, (nomes.get(nome) || 0) + 1);
    }
    last = snap.docs[snap.docs.length - 1];
    if (snap.size < 1000) break;
}
console.log(`Perfis lidos: ${lidos} · nomes distintos (ativos): ${nomes.size}`);

const aspas = (t) => `"${String(t).replace(/"/g, '""')}"`;
const linhas = [], porConf = {}, porRegra = {}, palavras = new Map();
for (const [nome, perfis] of [...nomes].sort((a, b) => a[0].localeCompare(b[0], 'pt'))) {
    const r = ativoPrincipal(nome, { conhecidos });
    porConf[r.confianca] = (porConf[r.confianca] || 0) + 1;
    const regraBase = r.regra.replace(/^associacao: /, 'associação: ');
    porRegra[regraBase] = (porRegra[regraBase] || 0) + 1;
    linhas.push([aspas(nome), aspas(r.ativos.join(' | ')), aspas(r.regra), r.confianca, perfis, ''].join(','));
    // palavras de sal vistas (primeira palavra se for prefixo; última se for contra-íon/adjetivo)
    for (const parte of nome.split(/\s+[–—-]\s+/)) {
        const ws = parte.split(/\s+/);
        const k0 = semAcento(ws[0]), kf = semAcento(ws[ws.length - 1]);
        const marca = (w, tipo) => { const key = `${tipo}|${semAcento(w)}`; palavras.set(key, (palavras.get(key) || 0) + 1); };
        if (ws.length >= 3 && /^(de|da|do)$/.test(semAcento(ws[1])) && PREFIXOS_SAL.has(k0)) marca(ws[0], 'prefixo_conhecido');
        else if (ws.length >= 3 && /^(de|da|do)$/.test(semAcento(ws[1])) && /(ato|eto|ito|drato|ido)$/.test(k0)) marca(ws[0], 'POSSIVEL_prefixo_novo');
        if (ws.length >= 3 && CONTRAIONS.has(kf)) marca(ws[ws.length - 1], 'contra_ion');
        if (ws.length >= 2 && /(ico|ica|oso)$/.test(kf)) marca(ws[ws.length - 1], 'POSSIVEL_adjetivo_no_fim');
    }
}
fs.writeFileSync('simulacao-ativo-principal.csv', '﻿' + ['nome_no_catalogo,ativo_principal,regra,confianca,perfis,aprovar'].concat(linhas).join('\n') + '\n');
const csvP = ['tipo,palavra,nomes,mantem,observacao'].concat([...palavras].sort((a, b) => b[1] - a[1]).map(([k, n]) => { const [tipo, w] = k.split('|'); return [tipo, w, n, '', ''].join(','); }));
fs.writeFileSync('prefixos-de-sal.csv', '﻿' + csvP.join('\n') + '\n');

console.log('\nPor confiança:', JSON.stringify(porConf));
console.log('\nPor regra (top 25):');
for (const [r, n] of Object.entries(porRegra).sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(String(n).padStart(6), r);
console.log('\nPalavras de sal possivelmente novas (a revisar):');
for (const [k, n] of [...palavras].filter(([k]) => k.startsWith('POSSIVEL')).sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(String(n).padStart(6), k);
