/**
 * scripts/cobertura-bulas.mjs
 * RELATÓRIO (só leitura, nada é gravado): quantas bulas há em bula_texts e quantos perfis do catálogo CMED
 * (medication_profiles) já têm bula guardada, têm bula só no índice do BulasMed (falta coletar) ou não têm bula.
 * Usa o mesmo pareamento do lote (índice BulasMed + variantes por apresentação).
 * Uso: node scripts/cobertura-bulas.mjs [--saida cobertura-bulas.md]
 */
import { createRequire } from 'module';
import { parseArgs } from 'util';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { values: a } = parseArgs({ options: { saida: { type: 'string', default: 'cobertura-bulas.md' } }, strict: false });
const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();
const { bulasmedUrlPorApresentacao } = await import('../public/src/utils/bulasmed.js');
const { bulaIdFromUrl } = await import('../public/src/utils/bulaLookup.js');
const { BULASMED_INDEX, BULASMED_PREFIXO } = await import('../public/src/data/bulasmedIndex.js');
const { BULASMED_VARIANTES } = await import('../public/src/data/bulasmedVariantes.js');

// bulas guardadas (id + apelidos)
const guardadas = new Set(); let nBulas = 0, last = null;
for (;;) {
    let q = db.collection('bula_texts').orderBy('__name__').limit(500).select('aliases');
    if (last) q = q.startAfter(last);
    const s = await q.get(); if (s.empty) break;
    for (const d of s.docs) { nBulas++; guardadas.add(d.id); (d.get('aliases') || []).forEach((x) => guardadas.add(x)); }
    last = s.docs[s.docs.length - 1]; if (s.size < 500) break;
}

// perfis do catálogo
let nPerfis = 0, comAnvisa = 0, comAnvisaSemBulasmed = 0, comTexto = 0, soIndice = 0, semBula = 0; last = null;
const semBulaPorNome = new Map(); const bulasUsadas = new Set(); const faltamTexto = new Map(); const urlDe = new Map();
for (;;) {
    let q = db.collection('medication_profiles').orderBy('__name__').limit(500).select('cmed.name', 'cmed.trade_name', 'cmed.product_type', 'cmed.presentation', 'cmed.concentration', 'cmed.form', 'cmed.registro_anvisa');
    if (last) q = q.startAfter(last);
    const s = await q.get(); if (s.empty) break;
    for (const d of s.docs) {
        nPerfis++; const c = d.get('cmed') || {};
        const nomes = c.product_type === 'generico' ? [c.name, c.trade_name] : [c.trade_name, c.name];
        const dica = [c.presentation, c.concentration, c.form, c.name].filter(Boolean).join(' ');
        const url = bulasmedUrlPorApresentacao(BULASMED_INDEX, BULASMED_VARIANTES, BULASMED_PREFIXO, nomes, dica);
        const id = url && bulaIdFromUrl(url, BULASMED_PREFIXO);
        const reg = String(c.registro_anvisa ?? '').replace(/\D/g, '');
        const temAnvisa = reg.length >= 9 && guardadas.has(`anvisa_reg_${reg.slice(0, 9)}`);
        if (temAnvisa) comAnvisa++;
        if (temAnvisa && !(id && guardadas.has(id))) comAnvisaSemBulasmed++;
        if (id && guardadas.has(id)) { comTexto++; bulasUsadas.add(id); }
        else if (id) { soIndice++; (faltamTexto.get(id) || faltamTexto.set(id, []).get(id)).push(String(c.trade_name || c.name || '?')); urlDe.set(id, url); }
        else { semBula++; const n = String(c.name || c.trade_name || '?').toUpperCase(); semBulaPorNome.set(n, (semBulaPorNome.get(n) || 0) + 1); }
    }
    last = s.docs[s.docs.length - 1]; if (s.size < 500) break;
}
// por que cada bula "faltante" não está guardada: o documento existe com outro estado? foi marcada 404?
const motivos = { sem_documento: 0, documento_existe_mas_vazio: 0, sumiu_do_site_404: 0, outro: 0 }; const linhasFalta = [];
for (const [id, nomes] of faltamTexto) {
    const snap = await db.collection('bula_texts').doc(id).get();
    let m = 'sem_documento';
    if (snap.exists) { const d = snap.data(); m = d.recollect_status === 'sumiu_do_site_404' ? 'sumiu_do_site_404' : (!d.sections || !d.sections.length) ? 'documento_existe_mas_vazio' : 'outro'; }
    motivos[m] = (motivos[m] || 0) + 1;
    linhasFalta.push(`${id}\t${m}\t${nomes.length}\t${nomes[0]}\t${urlDe.get(id)}`);
}
writeFileSync('bulas-faltando.tsv', 'id\tmotivo\tperfis\texemplo\turl\n' + linhasFalta.join('\n') + '\n');
writeFileSync('substancias-sem-bula.tsv', 'substancia\tperfis\n' + [...semBulaPorNome.entries()].sort((x, y) => y[1] - x[1]).map(([n, k]) => `${n}\t${k}`).join('\n') + '\n');
const pct = (n) => `${((n / Math.max(nPerfis, 1)) * 100).toFixed(1).replace('.', ',')}%`;
const top = [...semBulaPorNome.entries()].sort((x, y) => y[1] - x[1]).slice(0, 40);
const md = [
    '# Cobertura de bulas × catálogo CMED (só leitura)',
    '',
    `- Bulas guardadas (bula_texts): **${nBulas}** (índice BulasMed: ${BULASMED_INDEX.length ?? Object.keys(BULASMED_INDEX).length})`,
    `- Perfis do catálogo CMED: **${nPerfis}**`,
    `- Perfis com bula guardada: **${comTexto}** (${pct(comTexto)}), usando ${bulasUsadas.size} bulas diferentes`,
    `- Perfis com bula no índice mas ainda sem texto guardado (falta coletar ou deu 404): **${soIndice}** (${pct(soIndice)})`,
    `- Perfis com bula da ANVISA (PDF importado, ligada pelo registro): **${comAnvisa}** (${pct(comAnvisa)}); destes, **${comAnvisaSemBulasmed}** não tinham bula do BulasMed`,
    `- Bulas DIFERENTES que faltam guardar (várias apresentações dividem a mesma bula): **${faltamTexto.size}**`,
    `- Perfis sem bula no índice do BulasMed: **${semBula}** (${pct(semBula)})`,
    '',
    `- Motivo das bulas do índice que faltam: ${Object.entries(motivos).map(([k, v]) => `${k}=${v}`).join(', ')} (lista completa em bulas-faltando.tsv; substâncias sem bula em substancias-sem-bula.tsv)`,
    '',
    '## Bulas do índice que faltam guardar (até 60; id → exemplo de perfil)',
    ...[...faltamTexto.entries()].slice(0, 60).map(([i, n]) => `- ${i} → ${n[0]} (${n.length} perfis)`),
    '',
    '## Nomes sem bula no índice (os 40 com mais perfis)',
    ...top.map(([n, k]) => `- ${n}: ${k} perfis`),
    '',
].join('\n');
writeFileSync(a.saida, md);
console.log(md.split('\n').slice(0, 12).join('\n'));
