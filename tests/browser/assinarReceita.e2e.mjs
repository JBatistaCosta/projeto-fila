// Teste de navegador do diálogo de assinatura digital (public/src/ui/SignDocumentsDialog.js) com ações simuladas.
// Como rodar: PW_CHROMIUM=... node tests/browser/assinarReceita.e2e.mjs   (SHOTS=<pasta> grava imagens)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const PORT = 8771;
const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body style="font-family:sans-serif;background:#e5e7eb">
<script type="module">
 import { openSignDocumentsDialog } from '/src/ui/SignDocumentsDialog.js';
 window.log = [];
 const actions = {
   baixarPdf: async (id) => { window.log.push('baixar:' + id); return { ok: true }; },
   baixarAssinado: async (id) => { window.log.push('baixar-assinado:' + id); return { ok: true }; },
   enviarPdf: async (id, f) => { window.log.push('enviar:' + id + ':' + f.name); return id === 'doc2' ? { ok: false, message: 'Certificado fora da cadeia confiável.' } : { ok: true, data: { signatario: 'DRA ANA' } }; },
   iniciarNuvem: async (id) => id === 'doc2' ? { ok: false, message: 'Assinatura em nuvem ainda não configurada.' } : { ok: true, data: { sessao: 'S9', provedores: [{ produto: 'VIDaaS', provedor: 'Valid', endpoint: 'https://x/c1' }, { produto: '<img src=x onerror=window.xss=1>', provedor: 'Z', endpoint: 'https://x/c2' }] } },
   abrirProvedor: (p) => { window.log.push('abrir:' + JSON.stringify(p)); },
 };
 window.abrir = () => { window.resultado = null; openSignDocumentsDialog([{ doc_id: 'doc1', grupo: 'simples', codigoCurto: 'K7M4-2QXP-9TZB' }, { doc_id: 'doc2', grupo: 'notifB', codigoCurto: 'AAAA-BBBB-CCCC', assinado: false }], actions, { rotulo: (g) => g === 'notifB' ? 'Notificação B' : 'Receita simples' }).then(r => { window.resultado = r; }); };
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
const pg = await (await browser.newContext({ viewport: { width: 700, height: 700 } })).newPage();
const errors = []; pg.on('pageerror', e => errors.push(e.message));
await pg.goto(`http://localhost:${PORT}/test.html`); await pg.waitForFunction(() => window.ready);
const shot = async (name) => { if (process.env.SHOTS) await pg.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); };
let n = 0; const step = (t) => console.log(`ok ${++n} - ${t}`);

await pg.evaluate(() => window.abrir());
const d1 = pg.locator('[data-doc="doc1"]'); const d2 = pg.locator('[data-doc="doc2"]');
assert.match(await d1.innerText(), /Receita simples/);
assert.match(await d2.innerText(), /Notificação B/);
assert.equal(await d1.locator('[data-sd="tag"]').isHidden(), true);
assert.match(await pg.locator('.sd-note').innerText(), /não guarda seu certificado/);
await shot('assinar-dialogo'); step('mostra os documentos e o aviso de que o certificado não é guardado');

await d1.locator('[data-sd="baixar"]').click();
await pg.waitForFunction(() => window.log.includes('baixar:doc1'));
step('baixar PDF chama a ação do documento certo');

await d1.locator('[data-sd="arquivo"]').setInputFiles({ name: 'rec.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
await pg.waitForFunction(() => window.log.includes('enviar:doc1:rec.pdf'));
await pg.waitForFunction(() => !document.querySelector('[data-doc="doc1"] [data-sd="tag"]').hidden);
assert.match(await d1.locator('[data-sd="msg"]').innerText(), /DRA ANA/);
assert.equal(await d1.locator('[data-sd="baixar-assinado"]').isVisible(), true);
step('enviar PDF assinado aprovado marca como assinado');

await d2.locator('[data-sd="arquivo"]').setInputFiles({ name: 'ruim.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
await pg.waitForFunction(() => /fora da cadeia/.test(document.querySelector('[data-doc="doc2"] [data-sd="msg"]').textContent));
assert.equal(await d2.locator('[data-sd="tag"]').isHidden(), true);
assert.equal(await d2.locator('[data-sd="msg"]').getAttribute('class'), 'sd-msg err');
step('PDF recusado mostra o motivo e não marca como assinado');

await d2.locator('[data-sd="nuvem"]').click();
await pg.waitForFunction(() => /não configurada/.test(document.querySelector('[data-doc="doc2"] [data-sd="msg"]').textContent));
step('nuvem não configurada mostra a mensagem');

await d1.locator('[data-sd="nuvem"]').click();
await pg.waitForSelector('[data-doc="doc1"] [data-sd="provedor"]');
assert.equal(await d1.locator('[data-sd="provedor"]').count(), 2);
assert.equal(await pg.evaluate(() => window.xss), undefined);
await shot('assinar-provedores');
await d1.locator('[data-sd="provedor"]').first().click();
const abrir = await pg.evaluate(() => window.log.find(l => l.startsWith('abrir:')));
assert.deepEqual(JSON.parse(abrir.slice(6)), { docId: 'doc1', sessao: 'S9', endpoint: 'https://x/c1' });
step('lista provedores (texto escapado) e abre o escolhido com a sessão');

await pg.locator('[data-sd="fechar"]').click();
await pg.waitForFunction(() => window.resultado !== null);
assert.deepEqual(await pg.evaluate(() => window.resultado), ['doc1']);
assert.equal(await pg.locator('.sd-overlay').count(), 0);
step('fechar devolve os documentos assinados');

assert.deepEqual(errors, []);
await browser.close(); srv.close();
console.log(`# ${n} passos ok`);
