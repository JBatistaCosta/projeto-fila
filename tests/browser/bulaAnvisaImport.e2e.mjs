// Teste de navegador da tela "Bulas da Anvisa — importar" (Super Admin).
// Serve os módulos reais + o pdf.js vendorizado; serviços do Firestore simulados; PDFs gerados no teste com pdf-lib.
//   PW_CHROMIUM=/opt/pw-browsers/chromium node tests/browser/bulaAnvisaImport.e2e.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const req = createRequire(new URL('../../package.json', import.meta.url));
const reqFn = createRequire(new URL('../../functions/package.json', import.meta.url));
const { PDFDocument, StandardFonts } = reqFn('pdf-lib');
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };

async function pdf(linhas) {
    const doc = await PDFDocument.create();
    const fonte = await doc.embedFont(StandardFonts.Helvetica);
    let pg = doc.addPage([595, 842]); let y = 800;
    for (const l of linhas) { if (y < 40) { pg = doc.addPage([595, 842]); y = 800; } pg.drawText(l, { x: 40, y, size: 10, font: fonte }); y -= 14; }
    return Buffer.from(await doc.save());
}
const corpo = 'Texto da secao com informacoes clinicas suficientes para passar do minimo exigido pelo leitor.';
const bula = (nome, reg, data) => pdf([nome, 'I - IDENTIFICACAO DO MEDICAMENTO', `Nome comercial: ${nome}`, corpo,
    'II - INFORMACOES TECNICAS AOS PROFISSIONAIS DE SAUDE', '1. INDICACOES', corpo, '2. CONTRAINDICACOES', corpo, '3. POSOLOGIA E MODO DE USAR', corpo,
    'III - DIZERES LEGAIS', ...(reg ? [`Registro: ${reg}`] : []), 'Registrado por:', 'Lab Teste Ltda.', `Esta bula foi aprovada pela Anvisa em ${data}.`]);
const A = await bula('MedAlfa', '1.2345.0678', '05/10/2026');
const B = await bula('MedBeta', '1.1111.2222', '01/09/2026');
const SEM = await bula('MedSem', null, '01/09/2026');

const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body style="background:#0f172a"><div id="app"></div>
<script type="module">
 import { BulaAnvisaImportPage } from '/src/ui/BulaAnvisaImportPage.js';
 window.salvos = [];
 const servicos = {
   bulaExiste: async (id) => id === 'anvisa_111112222_20260901',
   buscarPerfisPorRegistro: async (r) => r === '123450678' ? [{ id: 'p1', nome: 'MedAlfa 10 mg' }, { id: 'p2', nome: 'Alfa Genérico' }] : [],
   salvarBula: async (d) => { window.salvos.push(d); },
 };
 window.pagina = new BulaAnvisaImportPage(document.getElementById('app'), { servicos });
 window.pagina.render();
 window.ready = true;
</script></body></html>`;
const srv = http.createServer((rq, res) => {
  if (rq.url === '/t.html') { res.setHeader('content-type', 'text/html'); return res.end(html); }
  const f = path.join(root, decodeURIComponent(rq.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('nf'); }
  res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(8771, r));
const { chromium } = req('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
const pg = await ctx.newPage();
const errors = []; pg.on('pageerror', (e) => errors.push(e.message));
pg.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(r.status() + ' ' + r.url()); });
await pg.goto('http://localhost:8771/t.html'); await pg.waitForFunction(() => window.ready);
let n = 0; const step = (t) => console.log(`ok ${++n} - ${t}`);
const linha = (nome) => pg.locator(`tr[data-arquivo="${nome}"]`);
const arq = (name, buffer, mimeType = 'application/pdf') => ({ name, mimeType, buffer });

// 1. bula válida
await pg.setInputFiles('#ba-input', [arq('alfa.pdf', A)]);
await pg.waitForSelector('tr[data-arquivo="alfa.pdf"] >> text=Pronto');
let t = await linha('alfa.pdf').textContent();
assert.match(t, /MedAlfa/); assert.match(t, /123450678/); assert.match(t, /2026-10-05/); assert.match(t, /2: MedAlfa 10 mg, Alfa Genérico/);
assert.equal(await linha('alfa.pdf').locator('input[type=checkbox]').isChecked(), true);
step('PDF válido entra "Pronto", mostra nome, registro, data e os medicamentos do catálogo que ele atende, já marcado');

// 2. salvar
await pg.click('#ba-salvar');
await pg.waitForSelector('tr[data-arquivo="alfa.pdf"] >> text=Salvo');
const salvos = await pg.evaluate(() => window.salvos);
assert.equal(salvos.length, 1);
assert.equal(salvos[0].id, 'anvisa_123450678_20261005');
assert.equal(salvos[0].data.source, 'anvisa');
assert.deepEqual(salvos[0].data.aliases, ['anvisa_reg_123450678']);
assert.equal(salvos[0].data.perfis_casados, 2);
assert.ok(salvos[0].data.sections.length >= 4);
assert.match(await pg.textContent('#ba-msg'), /1 bula\(s\) salva/);
step('salvar grava o documento certo (id, source, alias do registro, seções) e marca "Salvo"');

// 3. já existe: não marca sozinho; só salva se a pessoa marcar
await pg.setInputFiles('#ba-input', [arq('beta.pdf', B)]);
await pg.waitForSelector('tr[data-arquivo="beta.pdf"] >> text=Já importada');
assert.equal(await linha('beta.pdf').locator('input[type=checkbox]').isChecked(), false);
assert.equal(await pg.isDisabled('#ba-salvar'), true);
await linha('beta.pdf').locator('input[type=checkbox]').check();
assert.equal(await pg.isDisabled('#ba-salvar'), false);
await pg.click('#ba-salvar');
await pg.waitForFunction(() => window.salvos.length === 2);
step('"Já importada" não é regravada sozinha; só substitui se a pessoa marcar');

// 4. sem registro e arquivo que não é PDF
await pg.setInputFiles('#ba-input', [arq('sem.pdf', SEM), arq('nota.txt', Buffer.from('oi'), 'text/plain')]);
await pg.waitForSelector('tr[data-arquivo="sem.pdf"] >> text=Sem registro');
assert.equal(await linha('sem.pdf').locator('input[type=checkbox]').isDisabled(), true);
assert.equal(await pg.locator('tr[data-arquivo="nota.txt"]').count(), 0);
assert.match(await pg.textContent('#ba-msg'), /Ignorei arquivos que não são PDF/);
step('sem número de registro não pode ser salvo; arquivo que não é PDF é ignorado com aviso');

// 5. mesmo arquivo (mesmo nome, tamanho e data) enviado de novo não duplica a fila
await pg.evaluate((b64) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const f = () => new File([bytes], 'repetido.pdf', { type: 'application/pdf', lastModified: 5555 });
  return window.pagina.addFiles([f()]).then(() => window.pagina.addFiles([f()]));
}, SEM.toString('base64'));
assert.equal(await pg.locator('tr[data-arquivo="repetido.pdf"]').count(), 1);
step('o mesmo arquivo enviado de novo não duplica a fila');

// 6. vigiar a pasta (File System Access simulado)
const pasta = await bula('MedGama', '1.9999.0001', '10/10/2026');
await pg.evaluate((b64) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  window.showDirectoryPicker = async () => ({
    entries: async function* () { yield ['gama.pdf', { kind: 'file', getFile: async () => new File([bytes], 'gama.pdf', { type: 'application/pdf', lastModified: Date.now() + 1000 }) }];
                                  yield ['velho.pdf', { kind: 'file', getFile: async () => new File([bytes], 'velho.pdf', { type: 'application/pdf', lastModified: 1000 }) }]; },
  });
  window.pagina.render();
}, pasta.toString('base64'));
await pg.click('#ba-pasta');
await pg.waitForSelector('tr[data-arquivo="gama.pdf"] >> text=Pronto');
assert.match(await linha('gama.pdf').textContent(), /\(pasta\)/);
assert.equal(await pg.locator('tr[data-arquivo="velho.pdf"]').count(), 0);
assert.match(await pg.textContent('#ba-pasta'), /Parar de vigiar/);
step('vigiar a pasta: PDF novo entra sozinho na fila (marcado "pasta"); PDF antigo da pasta é ignorado');
await pg.click('#ba-pasta');
assert.match(await pg.textContent('#ba-pasta'), /Vigiar pasta Downloads/);
step('"Parar de vigiar" desliga a vigilância');

await pg.screenshot({ path: process.env.SHOT || '/tmp/claude-0/bula-anvisa-import.png' });
assert.deepEqual(errors, []);
step('sem erros de console nem requisições com falha');
await browser.close(); srv.close();
