// Teste de navegador da assinatura com certificado A1 (.pfx) no navegador: forge real, .pfx gerado aqui, servidor simulado
// (que usa o MESMO verificador do servidor). Como rodar: PW_CHROMIUM=... node tests/browser/assinarA1.e2e.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const forge = require('../../functions/node_modules/node-forge');
const pades = require('../../functions/signing/pades.js');
const { verifySignedPdf, certFromDer } = require('../../functions/signing/verify.js');

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const PORT = 8772;

// ── certificados de teste ──
const kp = () => { const k = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }); return { priv: forge.pki.privateKeyFromPem(k.privateKey.export({ type: 'pkcs8', format: 'pem' })), pub: forge.pki.publicKeyFromPem(k.publicKey.export({ type: 'spki', format: 'pem' })) }; };
const mk = (cn, k, issuer, issuerKey, ca) => { const c = forge.pki.createCertificate(); c.publicKey = k.pub; c.serialNumber = '0' + crypto.randomBytes(6).toString('hex'); c.validity.notBefore = new Date(Date.now() - 864e5); c.validity.notAfter = new Date(Date.now() + 365 * 864e5); c.setSubject([{ name: 'commonName', value: cn }]); c.setIssuer(issuer ? issuer.subject.attributes : [{ name: 'commonName', value: cn }]); c.setExtensions([{ name: 'basicConstraints', cA: !!ca }]); c.sign(issuerKey || k.priv, forge.md.sha256.create()); return c; };
const rk = kp(); const rootCert = mk('AC Raiz de Teste', rk, null, null, true);
const lk = kp(); const leaf = mk('DRA ANA TESTE:12345678909', lk, rootCert, rk.priv);
const p12 = Buffer.from(forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(lk.priv, [leaf, rootCert], 'senha-secreta', { algorithm: '3des' })).getBytes(), 'latin1');
const trust = [certFromDer(Buffer.from(forge.asn1.toDer(forge.pki.certificateToAsn1(rootCert)).getBytes(), 'latin1'))];

const MARKER = 'regexmed-doc:ABC:HASH';
const base = await pades.buildBasePdf({ title: 'Receita', marker: MARKER, lines: [{ text: 'Amoxicilina 500 mg - 21 cápsulas' }] });
const prepared = pades.prepareForSigning(await pades.addSignaturePlaceholder(base)).pdf;

const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body style="font-family:sans-serif;background:#e5e7eb">
<script type="module">
 import { openSignDocumentsDialog } from '/src/ui/SignDocumentsDialog.js';
 import { assinarComA1 } from '/src/services/receitaAssinaturaService.js';
 window.storageAntes = JSON.stringify([Object.keys(localStorage), Object.keys(sessionStorage)]);
 const deps = {
   preparar: async () => ({ ok: true, data: { pdfBase64: await window.srvPreparar() } }),
   concluir: async (inst, doc, cms, cpf) => { try { return { ok: true, data: await window.srvConcluir({ inst, doc, cms, cpf }) }; } catch (e) { return { ok: false, message: e.message }; } },
 };
 const actions = { baixarPdf: async () => ({ ok: true }), baixarAssinado: async () => ({ ok: true }), enviarPdf: async () => ({ ok: false, message: 'x' }), iniciarNuvem: async () => ({ ok: false, message: 'x' }), abrirProvedor() {},
   assinarA1: (id, file, senha) => assinarComA1({ institutionId: 'inst1', docId: id, file, senha, cpf: window.cpfMedico }, deps) };
 window.abrir = (a1) => { window.resultado = null; openSignDocumentsDialog([{ doc_id: 'doc1', grupo: 'simples', codigoCurto: 'K7M4-2QXP-9TZB' }], actions, { rotulo: () => 'Receita simples', a1 }).then(r => { window.resultado = r; }); };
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
const sent = [];
await pg.exposeFunction('srvPreparar', () => prepared.toString('base64'));
await pg.exposeFunction('srvConcluir', async (a) => {
  sent.push(a);
  const signed = pades.embedCms(prepared, Buffer.from(a.cms, 'base64'));
  const v = await verifySignedPdf(signed, { trustRoots: trust, expectedCpf: a.cpf, marker: MARKER });
  if (!v.verified) throw new Error(v.reason);
  return { assinado: true, signatario: v.info.signatario };
});
await pg.goto(`http://localhost:${PORT}/test.html`); await pg.waitForFunction(() => window.ready);
const shot = async (name) => { if (process.env.SHOTS) await pg.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); };
let n = 0; const step = (t) => console.log(`ok ${++n} - ${t}`);
await pg.evaluate(() => { window.cpfMedico = '12345678909'; });

// A1 desligado: sem botão
await pg.evaluate(() => window.abrir(false));
assert.equal(await pg.locator('[data-sd="a1"]').count(), 0);
await pg.locator('[data-sd="fechar"]').click();
step('unidade sem A1 habilitado: o botão não aparece');

await pg.evaluate(() => window.abrir(true));
const box = pg.locator('[data-doc="doc1"]');
assert.equal(await box.locator('[data-sd="a1form"]').isHidden(), true);
await box.locator('[data-sd="a1"]').click();
assert.equal(await box.locator('[data-sd="a1form"]').isVisible(), true);
assert.match(await box.locator('.sd-a1').innerText(), /só neste aparelho/);
assert.equal(await box.locator('[data-sd="senha"]').getAttribute('type'), 'password');
await shot('a1-formulario');
step('A1 habilitado: formulário com aviso de que arquivo e senha ficam no aparelho');

// sem arquivo / sem senha
await box.locator('[data-sd="a1-assinar"]').click();
await pg.locator('[data-doc="doc1"] [data-sd="msg"]', { hasText: 'Escolha o arquivo' }).waitFor();
await box.locator('[data-sd="p12"]').setInputFiles({ name: 'cert.pfx', mimeType: 'application/x-pkcs12', buffer: p12 });
await box.locator('[data-sd="a1-assinar"]').click();
await pg.locator('[data-doc="doc1"] [data-sd="msg"]', { hasText: 'Digite a senha' }).waitFor();
// senha errada
await box.locator('[data-sd="senha"]').fill('errada');
await box.locator('[data-sd="a1-assinar"]').click();
await pg.locator('[data-doc="doc1"] [data-sd="msg"]', { hasText: 'Senha incorreta' }).waitFor();
assert.equal(sent.length, 0);
assert.equal(await box.locator('[data-sd="senha"]').inputValue(), '');   // a senha é apagada do campo
step('sem arquivo, sem senha e senha errada: mensagens claras e nada é enviado ao servidor');

// CPF diferente
await pg.evaluate(() => { window.cpfMedico = '11144477735'; });
await box.locator('[data-sd="p12"]').setInputFiles({ name: 'cert.pfx', mimeType: 'application/x-pkcs12', buffer: p12 });
await box.locator('[data-sd="senha"]').fill('senha-secreta');
await box.locator('[data-sd="a1-assinar"]').click();
await pg.locator('[data-doc="doc1"] [data-sd="msg"]', { hasText: 'não pertence ao médico' }).waitFor();
assert.equal(sent.length, 0);
step('certificado de outro CPF é recusado no próprio navegador');

// sucesso
await pg.evaluate(() => { window.cpfMedico = '12345678909'; });
await box.locator('[data-sd="p12"]').setInputFiles({ name: 'cert.pfx', mimeType: 'application/x-pkcs12', buffer: p12 });
await box.locator('[data-sd="senha"]').fill('senha-secreta');
await box.locator('[data-sd="a1-assinar"]').click();
await pg.locator('[data-doc="doc1"] [data-sd="msg"]', { hasText: 'Assinatura conferida' }).waitFor();
assert.equal(await box.locator('[data-sd="tag"]').isVisible(), true);
assert.equal(sent.length, 1);
const wire = JSON.stringify(sent[0]);
assert.ok(!wire.includes('senha-secreta') && !wire.includes(p12.toString('base64').slice(0, 40)));    // nem senha nem arquivo
assert.deepEqual(Object.keys(sent[0]).sort(), ['cms', 'cpf', 'doc', 'inst']);
assert.equal(await pg.evaluate(() => JSON.stringify([Object.keys(localStorage), Object.keys(sessionStorage)])), await pg.evaluate(() => window.storageAntes)); // nada guardado no navegador
await shot('a1-assinado');
step('assinatura com .pfx: servidor (verificador real) aprova; só o CMS é enviado; nada fica em localStorage/sessionStorage');

await pg.locator('[data-sd="fechar"]').click();
await pg.waitForFunction(() => window.resultado !== null);
assert.deepEqual(await pg.evaluate(() => window.resultado), ['doc1']);
step('fechar devolve o documento assinado');

assert.deepEqual(errors, []);
await browser.close(); srv.close();
console.log(`# ${n} passos ok`);
