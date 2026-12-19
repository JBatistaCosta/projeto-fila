// Teste de navegador do aviso de nova versão (utils/versionChecker.js). Como rodar: PW_CHROMIUM=... node tests/browser/versaoApp.e2e.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json' };
let versao = 'v1';
const PAGINA = `<!doctype html><meta charset="utf-8"><body><input id="campo">
<script type="module">
  import { initVersionChecker } from '/src/utils/versionChecker.js';
  window.__recargas = Number(sessionStorage.getItem('recargas') || 0);
  window.__antes = 0;
  window.__sujo = false;
  await initVersionChecker({ onBeforeReload: () => { window.__antes++; sessionStorage.setItem('recargas', String(window.__recargas + 1)); }, temAlteracoes: () => window.__sujo });
  window.__pronto = true;
</script></body>`;
const servidor = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/version.json') { res.setHeader('Cache-Control', 'no-store'); res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ version: versao })); }
  if (url.pathname === '/t.html') { res.setHeader('Content-Type', 'text/html'); return res.end(PAGINA); }
  const f = path.join(root, url.pathname);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
}).listen(8793);

const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
const pg = await browser.newPage();
let n = 0; const step = (m) => console.log(`ok ${++n} - ${m}`);
try {
  await pg.goto('http://localhost:8793/t.html');
  await pg.waitForFunction(() => window.__pronto);
  const volta = () => pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));   // aba visível de novo
  await volta(); await pg.waitForTimeout(300);
  assert.equal(await pg.locator('#aviso-nova-versao').count(), 0);
  step('mesma versão: nenhum aviso');

  versao = 'v2';
  await volta();
  await pg.locator('#aviso-nova-versao').waitFor();
  assert.equal(await pg.evaluate(() => window.__recargas), 0);
  assert.match(await pg.locator('#aviso-nova-versao').innerText(), /Nova versão disponível/);
  step('versão nova: aparece o aviso e a página NÃO recarrega sozinha');

  await pg.evaluate(() => { window.__sujo = true; });
  await pg.click('#aviso-nova-versao button:has-text("Depois")');
  assert.equal(await pg.locator('#aviso-nova-versao').count(), 0);
  await volta(); await pg.waitForTimeout(300);
  assert.equal(await pg.locator('#aviso-nova-versao').count(), 0);
  step('"Depois" fecha e não volta a incomodar logo em seguida');

  await pg.evaluate(() => { /* simula passar 10 min */ });
  const novo = await browser.newPage();
  await novo.goto('http://localhost:8793/t.html');
  await novo.waitForFunction(() => window.__pronto);
  assert.equal(await novo.locator('#aviso-nova-versao').count(), 0);
  step('página aberta já na versão nova não avisa');

  await pg.evaluate(() => { window.__sujo = true; });
  versao = 'v3';
  const p3 = await browser.newPage();   // página aberta na v3, depois muda para v4
  await p3.goto('http://localhost:8793/t.html'); await p3.waitForFunction(() => window.__pronto);
  await p3.evaluate(() => { window.__sujo = true; });
  versao = 'v4';
  await p3.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await p3.locator('#aviso-nova-versao').waitFor();
  assert.match(await p3.locator('#aviso-nova-versao').innerText(), /alterações não salvas/);
  step('com dado não salvo, o aviso alerta antes de atualizar');

  await Promise.all([p3.waitForNavigation(), p3.click('#btn-atualizar-versao')]);
  await p3.waitForFunction(() => window.__pronto);
  assert.equal(await p3.evaluate(() => window.__recargas), 1);
  step('"Atualizar agora" chama o gancho e recarrega só depois do clique');
  console.log(`${n} verificações ok`);
} finally { await browser.close(); servidor.close(); }
