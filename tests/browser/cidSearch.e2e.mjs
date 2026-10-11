// Teste de navegador do campo de pesquisa de CID-10 do item da receita (ui/CidSearch.js).
// Usa o HTML real de PrescriptionView; a busca é simulada (sem Firebase).
// Como rodar: ver posologyBlocks.e2e.mjs (PW_CHROMIUM=... node tests/browser/cidSearch.e2e.mjs; SHOTS=<pasta> grava imagens).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const PORT = 8768;
const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<link rel="stylesheet" href="/css/style.css"><link rel="stylesheet" href="/css/global.css"></head><body class="bg-gray-200"><div id="app"></div>
<script type="module">
 import { PrescriptionView } from '/src/ui/PrescriptionView.js';
 import { bindCidSearch } from '/src/ui/CidSearch.js';
 const app = document.getElementById('app');
 app.innerHTML = PrescriptionView.getModalHTML({ id: 'p1', name: 'Maria', gender: 'Feminino', cpf: '', weight: '', address: '', birthdate: '' }, '', []);
 window.calls = [];
 const CATALOG = [{ code: 'E29.1', name: 'Hipofunção testicular' }, { code: 'E29.0', name: 'Hiperfunção testicular' }, { code: 'J18.9', name: 'Pneumonia não especificada' }];
 window.diag = [{ code: 'J18.9', name: 'Pneumonia não especificada' }];
 window.cid = bindCidSearch(app, {
   search: async (t) => { window.calls.push(t); await new Promise(r => setTimeout(r, 30)); if (t === 'erro') throw new Error('x'); const n = t.toLowerCase(); return CATALOG.filter(c => c.code.toLowerCase().startsWith(n) || c.name.toLowerCase().includes(n)); },
   getSuggestions: () => window.diag,
 });
 window.ready = true;
</script></body></html>`;
const srv = http.createServer((req, res) => {
  if (req.url === '/test.html') { res.setHeader('content-type', 'text/html'); return res.end(html); }
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('nf'); }
  res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(PORT, r));
const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
const pg = await (await browser.newContext({ viewport: { width: 1100, height: 900 } })).newPage();
const errors = []; pg.on('pageerror', e => errors.push(e.message));
pg.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(r.status() + ' ' + r.url()); });
await pg.goto(`http://localhost:${PORT}/test.html`); await pg.waitForFunction(() => window.ready);
const shot = async (name) => { if (process.env.SHOTS) { await pg.waitForTimeout(250); await pg.locator('#input-med-cid').locator('xpath=ancestor::div[contains(@class,"md:col-span-9")][1]').screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); } };
const val = () => pg.evaluate(() => window.cid.getValue());
let n = 0; const step = (t) => console.log(`ok ${++n} - ${t}`);

assert.equal(await val(), null);
assert.match(await pg.locator('#med-cid-suggest').textContent(), /Do atendimento:.*J18\.9/);
step('atalho do diagnóstico do atendimento aparece');

await pg.fill('#input-med-cid', 'ab');
await pg.waitForTimeout(450);
assert.equal(await pg.evaluate(() => window.calls.length), 0);
step('menos de 3 letras não busca');

await pg.fill('#input-med-cid', 'testicular');
await pg.locator('#med-cid-dropdown div', { hasText: 'E29.1' }).waitFor();
assert.equal(await pg.locator('#med-cid-dropdown > div').count(), 2);
await shot('cid-lista');
step('busca por palavra mostra a lista');

await pg.locator('#med-cid-dropdown div', { hasText: 'E29.1' }).click();
assert.deepEqual(await val(), { code: 'E29.1', name: 'Hipofunção testicular' });
assert.ok(await pg.locator('#input-med-cid').isHidden());
assert.match(await pg.locator('#med-cid-chip').textContent(), /E29\.1\s*Hipofunção testicular/);
await shot('cid-escolhido');
step('escolher na lista vira chip e valor');

await pg.locator('[data-cid-clear]').click();
assert.equal(await val(), null);
assert.ok(await pg.locator('#input-med-cid').isVisible());
step('✕ remove o chip');

await pg.locator('[data-cid-sug]').click();
assert.deepEqual(await val(), { code: 'J18.9', name: 'Pneumonia não especificada' });
step('atalho do atendimento seleciona o CID');

await pg.evaluate(() => window.cid.clear());
await pg.fill('#input-med-cid', 'e29.1');
await pg.waitForTimeout(450);
assert.deepEqual(await val(), { code: 'E29.1', name: '' });
step('código completo digitado vale mesmo sem escolher (sem nome)');

await pg.fill('#input-med-cid', 'xyz');
assert.equal(await val(), null);
assert.equal(await pg.evaluate(() => window.cid.text()), 'xyz');
step('texto digitado sem escolha não vira CID (o modal avisa)');

await pg.fill('#input-med-cid', 'erro');
await pg.locator('#med-cid-dropdown', { hasText: 'Não foi possível buscar' }).waitFor();
step('erro de busca mostra aviso e não quebra');

assert.deepEqual(errors, [], 'erros no navegador: ' + errors.join('; '));
await browser.close(); srv.close();
console.log(`\n${n} passos ok`);
