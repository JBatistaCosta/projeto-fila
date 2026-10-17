// SIMULAÇÃO (SOMENTE LEITURA) da lista de ativos das medicações do catálogo RegexMed (medication_profiles).
// Lê regexmed.name, aplica functions/ativos.js e gera CSVs para revisão. Não grava nada no banco.
//   simulacao-ativos.csv  → nome, ativos (com sal), tipo, íon, mEq por grama, regra, confiança, nº de perfis, coluna "aprovar"
//   eletrolitos.csv       → só os eletrólitos, para conferir massa molar e mEq
// Uso: node scripts/simular-ativos.mjs
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();
const { ativosDoNome, ativoDaParte, mEqPorGrama } = require('../functions/ativos.js');
const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const dcb = JSON.parse(fs.readFileSync(new URL('../functions/data/dcb.json', import.meta.url), 'utf8')).codes.map((c) => c.name);
const conhecidos = new Set();
for (const n of dcb) { conhecidos.add(semAcento(n)); const r = ativoDaParte(n); if (r.nome) conhecidos.add(semAcento(r.nome)); }

const nomes = new Map();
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

const aspas = (t) => `"${String(t ?? '').replace(/"/g, '""')}"`;
const linhas = [], eletro = [], porConf = {}, porTipo = {}, semSal = { com: 0, sem: 0 };
for (const [nome, perfis] of [...nomes].sort((a, b) => a[0].localeCompare(b[0], 'pt'))) {
  const r = ativosDoNome(nome, { conhecidos });
  porConf[r.confianca] = (porConf[r.confianca] || 0) + 1;
  const texto = r.ativos.map((a) => a.sal ? `${a.nome} [${a.sal}]` : a.nome).join(' | ');
  const tipos = [...new Set(r.ativos.map((a) => a.tipo))].join('+');
  porTipo[tipos || 'nenhum'] = (porTipo[tipos || 'nenhum'] || 0) + 1;
  if (r.ativos.some((a) => a.sal)) semSal.com += 1; else semSal.sem += 1;
  linhas.push([aspas(nome), aspas(texto), tipos, r.confianca, aspas(r.regra), perfis, ''].join(','));
  for (const a of r.ativos) if (a.tipo === 'eletrolito') eletro.push([aspas(nome), aspas(a.nome), a.hidratacao || '', a.ion || '', a.valencia || '', a.massa_molar ?? '', mEqPorGrama(a) ?? '', a.confianca, perfis].join(','));
}
fs.writeFileSync('simulacao-ativos.csv', '﻿' + ['nome_no_catalogo,ativos [sal],tipo,confianca,regra,perfis,aprovar'].concat(linhas).join('\n') + '\n');
fs.writeFileSync('eletrolitos.csv', '﻿' + ['nome_no_catalogo,composto,hidratacao,ion,valencia,massa_molar,mEq_por_g,confianca,perfis'].concat(eletro).join('\n') + '\n');
console.log('Por confiança:', JSON.stringify(porConf));
console.log('Por tipo:', JSON.stringify(porTipo));
console.log('Nomes com sal guardado:', semSal.com, '· sem sal:', semSal.sem);
console.log('Eletrólitos (linhas):', eletro.length);
