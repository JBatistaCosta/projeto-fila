/**
 * scripts/podar-indice-bulasmed.mjs
 * Atualiza o índice do BulasMed ao SITE NOVO (dez/2026): lê o sitemap público (permitido pelo robots.txt; 2 pedidos) e tira de
 * `public/src/data/bulasmedIndex.js` e `bulasmedVariantes.js` as bulas que não existem mais no site (davam 404). Não inventa chaves
 * novas: só remove. Os endereços antigos que restam continuam valendo (o site redireciona e o leitor segue).
 * Uso: node scripts/podar-indice-bulasmed.mjs [--aplicar]   (sem --aplicar só mostra o que sairia)
 * Relatório das que sumiram: data/bulasmed_sumidas.json
 */
import { writeFileSync } from 'node:fs';
const UA = 'projeto-fila-indice (uso interno, 2 pedidos)';
const APLICAR = process.argv.includes('--aplicar');
const slugsDoSite = new Set();
for (const n of [1, 2]) {
    const xml = await (await fetch(`https://www.bulas.med.br/sitemaps/bulas-${n}.xml`, { headers: { 'User-Agent': UA } })).text();
    for (const m of xml.matchAll(/<loc>https:\/\/www\.bulas\.med\.br\/bula\/([^<]+)<\/loc>/g)) slugsDoSite.add(m[1].replace(/-profissional$/, ''));
    await new Promise((r) => setTimeout(r, 3000));
}
if (slugsDoSite.size < 5000) throw new Error(`Sitemap pequeno demais (${slugsDoSite.size}); não vou podar nada.`);
const { BULASMED_INDEX, BULASMED_PREFIXO } = await import('../public/src/data/bulasmedIndex.js');
const { BULASMED_VARIANTES } = await import('../public/src/data/bulasmedVariantes.js');
const slugDe = (resto) => (/^\d+\/(.+)\.htm$/.exec(resto) || [])[1];
const vivo = (resto) => slugsDoSite.has(slugDe(resto));

const indice = {}, sumidas = [];
for (const [k, r] of Object.entries(BULASMED_INDEX)) { if (vivo(r)) indice[k] = r; else sumidas.push({ chave: k, resto: r }); }
const variantes = {};
for (const [k, lista] of Object.entries(BULASMED_VARIANTES)) {
    const ok = lista.filter(([r]) => vivo(r));
    if (ok.length > 1) variantes[k] = ok;                 // com 1 só deixa de ser "variante"; a bula padrão do índice cobre
}
console.log(`Sitemap: ${slugsDoSite.size} bulas. Índice: ${Object.keys(BULASMED_INDEX).length} → ${Object.keys(indice).length} chaves (saem ${sumidas.length}). Variantes: ${Object.keys(BULASMED_VARIANTES).length} → ${Object.keys(variantes).length}.`);
if (!APLICAR) process.exit(0);
const cab = (t) => `// GERADO por scripts/gerar-bulasmed-modulo.py e podado por scripts/podar-indice-bulasmed.mjs — não editar à mão.\n// ${t}\n`;
writeFileSync('public/src/data/bulasmedIndex.js', cab('Índice público do BulasMed (nome normalizado -> final do endereço da bula). Referência secundária.') + `export const BULASMED_PREFIXO = '${BULASMED_PREFIXO}';\nexport const BULASMED_INDEX = ${JSON.stringify(indice)};\n`);
writeFileSync('public/src/data/bulasmedVariantes.js', cab('Nomes do BulasMed com mais de uma bula por apresentação: nome normalizado -> [[final do endereço, apresentação], ...].') + `export const BULASMED_VARIANTES = ${JSON.stringify(variantes)};\n`);
writeFileSync('data/bulasmed_sumidas.json', JSON.stringify(sumidas, null, 0));
console.log('Arquivos gravados.');
