// Teste de navegador da página pública das calculadoras (calculadoras.html): sem login, sem Firebase, cada calculadora por endereço (#codigo).
// Como rodar: ver posologyBlocks.e2e.mjs (PW_CHROMIUM=... node tests/browser/calculadorasPublicas.e2e.mjs).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json' };
const PORT = 8772;
const srv = http.createServer((req, res) => {
  let url = req.url.split('?')[0]; if (/^\/c\//.test(url)) url = '/calculadoras.html';   // mesma regra do firebase.json
  const f = path.join(root, decodeURIComponent(url));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('nf'); }
  res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(PORT, r));
const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
const pg = await ctx.newPage();
const pedidos = []; pg.on('request', r => pedidos.push(r.url()));
await pg.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.)/, (route) => route.abort());
let ocultasNoBanco = ['apgar'];   // documento clinical_settings/publico simulado (REST do Firestore)
await ctx.route(/firestore\.googleapis\.com\/v1\/projects\/[^/]+\/databases\/\(default\)\/documents\/clinical_settings\/publico/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ fields: { ocultas: { arrayValue: { values: ocultasNoBanco.map((stringValue) => ({ stringValue })) } } } }) }));
const errors = []; pg.on('pageerror', e => errors.push(e.message));
pg.setDefaultTimeout(6000);
let n = 0; const step = (t) => console.log(`ok ${++n} - ${t}`);
const base = `http://localhost:${PORT}/calculadoras.html`;

// 1) lista aberta, sem login e sem Firebase
await pg.goto(base);
await pg.locator('#calc-busca').waitFor();
assert.match(await pg.title(), /Calculadoras clínicas/);
assert.ok(await pg.locator('[data-calc-abrir]').count() >= 10, 'lista de calculadoras');
assert.equal(pedidos.filter(u => /gstatic|firebase-/.test(u)).length, 0, 'sem o SDK do Firebase');
assert.equal(pedidos.filter(u => /firestore\.googleapis\.com/.test(u)).length, 1, 'só lê o documento público de calculadoras ocultas');
assert.equal(await pg.locator('#btn-sair').count(), 0, 'sem botão Sair (sem login)');
// calculadora oculta: some da lista; paginação funciona; link direto mostra aviso
await pg.fill('#calc-busca', 'apgar'); assert.equal(await pg.locator('[data-calc-abrir="apgar"]').count(), 0, 'apgar oculta não aparece');
await pg.fill('#calc-busca', '');
await pg.click('[data-pag="calc:2"]'); assert.match(await pg.locator('[data-pager="calc"]').innerText(), /página 2\//, 'paginação da lista pública');
step('lista abre sem login e sem o SDK do Firebase; oculta some; paginação funciona');

// 2) abrir pela lista muda o endereço; sem busca de paciente
await pg.fill('#calc-busca', 'oms'); await pg.click('[data-calc-abrir="crescimento-oms"]');
assert.equal(new URL(pg.url()).pathname, '/c/crescimento-oms');
assert.equal(await pg.locator('#calc-paciente').count(), 0, 'sem busca de paciente');
assert.match(await pg.title(), /Crescimento infantil/);
await pg.selectOption('[data-calc-campo="sexo"]', 'F');
await pg.fill('#calc-d-nascimento-txt', '01/01/2025'); await pg.fill('#calc-d-dataMedida-txt', '01/01/2026');
await pg.fill('[data-calc-campo="peso"]', '9');
assert.match(await pg.locator('#calc-resultado').innerText(), /Peso para a idade: z = /);
assert.ok(await pg.locator('#calc-resultado svg.calc-grafico').count() >= 2, 'gráficos');
step('abrir pela lista põe #codigo no endereço; resultado e gráficos funcionam; sem campo de paciente');

// 3) copiar link
await pg.click('#calc-copiar-link');
assert.equal(await pg.evaluate(() => navigator.clipboard.readText()), `http://localhost:${PORT}/c/crescimento-oms`);
step('Copiar link: endereço público da calculadora');

// 4) voltar do navegador leva à lista; link colado abre direto a calculadora
await pg.goBack(); await pg.locator('#calc-busca').waitFor();
assert.equal(await pg.locator('#calc-voltar').count(), 0);
const pg2 = await ctx.newPage(); pg2.on('pageerror', e => errors.push(e.message));
await pg2.route(/firestore\.googleapis\.com/, (route) => route.fulfill({ status: 404, body: '{}' }));   // documento ausente = todas visíveis
await pg2.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.)/, (route) => route.abort());
await pg2.goto(`http://localhost:${PORT}/c/curb65`);
await pg2.locator('#calc-campos').waitFor();
assert.match(await pg2.locator('section.card h2').innerText(), /CURB-65/i);
assert.ok((await pg2.locator('link[rel=stylesheet]').count()) > 0 && await pg2.evaluate(() => getComputedStyle(document.querySelector('header.top')).display === 'flex'), 'CSS carrega no link curto');
await pg.goto(`http://localhost:${PORT}/c/apgar`);
await pg.locator('#calc-busca').waitFor();
assert.match(await pg.locator('section.card .aviso').innerText(), /não está disponível ao público/, 'link de calculadora oculta avisa');
await pg2.goto(`${base}#curb65`);   // formato antigo continua valendo
await pg2.locator('#calc-campos').waitFor();
assert.match(await pg2.locator('section.card h2').innerText(), /CURB-65/i);
await pg2.goto(`http://localhost:${PORT}/c/codigo-que-nao-existe`);
await pg2.locator('#calc-busca').waitFor();
await pg2.click('[data-calc-abrir="curb65"]'); await pg2.click('#calc-voltar');
assert.equal(new URL(pg2.url()).pathname, '/calculadoras.html', 'Voltar volta ao endereço da lista');
step('Voltar do navegador, link direto (/c/curb65 e #curb65) e código inexistente caem na lista');

assert.deepEqual(errors, []);
await browser.close(); srv.close();
console.log(`${n} verificações ok`);
