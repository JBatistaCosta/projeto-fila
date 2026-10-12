// Teste de navegador dos diálogos do ciclo de vida do QR (public/src/ui/CancelQrDialog.js): motivo do cancelamento,
// "excluir mesmo assim" e o selo/botão na lista de receitas. Sem Firebase.
// Como rodar: PW_CHROMIUM=... node tests/browser/cancelarQr.e2e.mjs   (SHOTS=<pasta> grava imagens)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const PORT = 8770;
const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body style="font-family:sans-serif;background:#e5e7eb;padding:20px">
<div id="lista"></div>
<script type="module">
 import { askCancelQrReason, askDeleteWithoutCancel, qrBadgeHtml } from '/src/ui/CancelQrDialog.js';
 window.ask = { motivo: askCancelQrReason, apagar: askDeleteWithoutCancel };
 const rx = [
   { date: '12/10/2026', time: '10:00', summary: 'Diazepam', documentos: [{ doc_id: 'a' }] },
   { date: '12/10/2026', time: '10:05', summary: 'Dipirona', documentos: [{ doc_id: 'b' }], qr_cancelado: { em: 'x', motivo: 'Erro <b>de dose</b>' } },
   { date: '12/10/2026', time: '10:10', summary: 'Receita antiga sem selo' },
 ];
 window.cancelPrescriptionQr = (i) => { window.cliques = (window.cliques || []).concat(i); };
 document.getElementById('lista').innerHTML = rx.map((p, i) => { const q = qrBadgeHtml(p, i); return '<div class="item" style="background:#fff;padding:8px;margin:6px 0;border-radius:8px">' + p.summary + ' ' + q.badge + ' ' + q.btn + '</div>'; }).join('');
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
const pg = await (await browser.newContext({ viewport: { width: 700, height: 520 } })).newPage();
const errors = []; pg.on('pageerror', e => errors.push(e.message));
await pg.goto(`http://localhost:${PORT}/test.html`); await pg.waitForFunction(() => window.ready);
const shot = async (name) => { if (process.env.SHOTS) await pg.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); };
let n = 0; const step = (t) => console.log(`ok ${++n} - ${t}`);

const items = pg.locator('.item');
assert.match(await items.nth(0).innerText(), /QR/);
assert.equal(await items.nth(0).locator('button').count(), 2); // assinar + cancelar QR
assert.match(await items.nth(1).innerText(), /QR cancelado/);
assert.equal(await items.nth(1).locator('button').count(), 0);
assert.equal(await items.nth(2).locator('button').count(), 0);
assert.ok(!(await items.nth(2).innerText()).includes('QR'));
assert.equal(await items.nth(1).locator('span').first().getAttribute('title'), 'QR cancelado: Erro &lt;b&gt;de dose&lt;/b&gt;'.replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
await shot('qr-lista');
await items.nth(0).locator('button[title^="Cancelar QR"]').click();
assert.deepEqual(await pg.evaluate(() => window.cliques), [0]);
step('lista: selo QR com botão de cancelar; "QR cancelado" sem botão; receita antiga sem selo; motivo escapado');

await pg.evaluate(() => { window.pm = window.ask.motivo(); });
await pg.locator('.cq-card textarea').waitFor();
await pg.locator('[data-cq="ok"]').click();
assert.match(await pg.locator('.cq-err').textContent(), /mínimo 5 caracteres/);
await pg.fill('.cq-card textarea', 'abc');
await pg.locator('[data-cq="ok"]').click();
assert.equal(await pg.locator('.cq-card').count(), 1);
await shot('qr-motivo');
await pg.fill('.cq-card textarea', '  Erro   de dose  ');
await pg.locator('[data-cq="ok"]').click();
assert.equal(await pg.evaluate(() => window.pm), 'Erro de dose');
assert.equal(await pg.locator('.cq-card').count(), 0);
step('motivo: exige 5+ caracteres, normaliza espaços e devolve o texto');

await pg.evaluate(() => { window.pm = window.ask.motivo(); });
await pg.locator('[data-cq="voltar"]').click();
assert.equal(await pg.evaluate(() => window.pm), null);
await pg.evaluate(() => { window.pm = window.ask.motivo(); });
await pg.keyboard.press('Escape');
assert.equal(await pg.evaluate(() => window.pm), null);
step('Voltar e Esc cancelam sem devolver motivo');

for (const [btn, esperado] of [['retry', 'retry'], ['delete', 'delete'], ['voltar', null]]) {
  await pg.evaluate(() => { window.pd = window.ask.apagar('Sem <i>conexão</i> com a internet.'); });
  await pg.locator('.cq-card').waitFor();
  if (btn === 'retry') { assert.match(await pg.locator('.cq-warn').textContent(), /continuará válido até a data de validade/); assert.ok((await pg.locator('.cq-card').innerHTML()).includes('&lt;i&gt;')); await shot('qr-excluir-offline'); }
  await pg.locator(`[data-cq="${btn}"]`).click();
  assert.equal(await pg.evaluate(() => window.pd), esperado);
}
step('excluir sem cancelar: avisa que o QR continua válido; devolve retry, delete ou null; texto escapado');

assert.deepEqual(errors, []);
await browser.close(); srv.close();
console.log(`\n${n} passos ok`);
