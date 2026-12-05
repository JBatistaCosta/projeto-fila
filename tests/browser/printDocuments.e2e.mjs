// Teste de navegador da tela "Documentos desta prescrição" (ui/PrintDocumentsDialog.js): agrupamento automático,
// modo manual (destinos permitidos), escolha de documentos e cancelamento. Sem Firebase.
// Como rodar: ver posologyBlocks.e2e.mjs (PW_CHROMIUM=... node tests/browser/printDocuments.e2e.mjs; SHOTS=<pasta> grava imagens).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const PORT = 8769;
const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body style="font-family:sans-serif;background:#e5e7eb">
<script type="module">
 import { openPrintDocumentsDialog } from '/src/ui/PrintDocumentsDialog.js';
 const med = (name, ct, tc = '', total = '1 caixa') => ({ name, usage: 'u', total, catalog: ct ? { control_type: ct, therapeutic_class: tc } : null });
 window.items = [med('Dipirona 500 mg comprimido', 'Tarja Vermelha', '', '20 comprimidos'), { name: '', usage: 'Tomar com água', isObs: true },
   med('Diazepam 10 mg comprimido', 'B1', '', '30 comprimidos'), med('Oxandrolona 2,5 mg comprimido', 'C5', '', '60 comprimidos'),
   med('Amoxicilina 500 mg cápsula', 'Tarja Vermelha', 'J01C1 - Penicilinas', '21 cápsulas')];
 window.openLocais = (localId) => { window.result = undefined; window.p = openPrintDocumentsDialog(window.items.slice(0, 1), { locais: [{ id: 'a', nome: 'Consultório Centro' }, { id: 'b', nome: 'Hospital X' }], localId }).then(r => { window.result = r; return r; }); };
 window.open = () => { window.result = undefined; window.p = openPrintDocumentsDialog(window.items).then(r => { window.result = r; return r; }); };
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
const pg = await (await browser.newContext({ viewport: { width: 1000, height: 900 } })).newPage();
const errors = []; pg.on('pageerror', e => errors.push(e.message));
pg.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(r.status() + ' ' + r.url()); });
pg.setDefaultTimeout(6000);
await pg.goto(`http://localhost:${PORT}/test.html`); await pg.waitForFunction(() => window.ready);
const shot = async (name) => { if (process.env.SHOTS) { await pg.waitForTimeout(250); await pg.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); } };
const docKeys = () => pg.$$eval('.pd-doc', els => els.map(e => e.dataset.doc));
const doc = (k) => pg.locator(`.pd-doc[data-doc="${k}"]`);
const optionsOf = (k, name) => doc(k).locator('.pd-it', { hasText: name }).locator('select option').allTextContents();
let n = 0; const step = (t) => console.log(`ok ${++n} - ${t}`);

await pg.evaluate(() => window.open());
await pg.locator('.pd-card').waitFor();
assert.deepEqual(await docKeys(), ['notifB', 'controleEsp', 'antimicrobiano', 'simples']);
assert.equal(await pg.locator('select.pd-sel').count(), 0);
assert.match(await doc('simples').textContent(), /Dipirona[\s\S]*obs\.: Tomar com água/);
assert.match(await doc('notifB').textContent(), /Transcrever no talonário oficial/);
await shot('docs-automatico');
step('automático: 4 documentos em ordem de risco, observação junto do medicamento, nota do talonário');

await pg.locator('[data-pd="manual"]').check();
assert.equal(await pg.locator('select.pd-sel').count(), 4);
assert.deepEqual(await optionsOf('notifB', 'Diazepam'), ['Notificação de Receita B']);
assert.deepEqual(await optionsOf('controleEsp', 'Oxandrolona'), ['Receita de Controle Especial']);
const dip = await optionsOf('simples', 'Dipirona');
assert.ok(dip.includes('Receita de Controle Especial') && dip.includes('Receituário Simples') && !dip.some(o => o.includes('Notificação')));
step('manual: controlado só tem o próprio documento; simples pode subir de rigor, nunca para notificação');

await doc('simples').locator('.pd-it', { hasText: 'Dipirona' }).locator('select').selectOption('controleEsp');
assert.deepEqual(await docKeys(), ['notifB', 'controleEsp', 'antimicrobiano']);
assert.match(await doc('controleEsp').textContent(), /Dipirona[\s\S]*obs\.: Tomar com água/);
assert.match(await pg.locator('.pd-warn').textContent(), /1 medicamento\(s\) movido/);
await shot('docs-manual');
step('mover Dipirona para Controle Especial leva a observação e some o documento simples vazio');

await doc('antimicrobiano').locator('[data-pd="toggle"]').uncheck();
assert.match(await pg.locator('.pd-foot').textContent(), /3 documento\(s\) · 2 selecionado\(s\)/);
await pg.locator('[data-pd="print"]').click();
const r = await pg.evaluate(() => window.p.then(x => x.documents.map(d => ({ key: d.key, items: d.items.map(i => i.name || i.usage) }))));
assert.deepEqual(r.map(d => d.key), ['notifB', 'controleEsp']);
assert.ok(r[1].items.includes('Dipirona 500 mg comprimido') && !JSON.stringify(r).includes('Amoxicilina'));
assert.equal(await pg.evaluate(() => window.result.withQr), true);
step('desmarcar um documento o tira da impressão; o resultado traz só os escolhidos (QR ligado por padrão)');

// caixa do QR: desligar ⇒ withQr false e o aviso muda; a escolha é lembrada na próxima vez
await pg.evaluate(() => { localStorage.removeItem('receitaImprimirComQr'); window.open(); });
await pg.locator('.pd-card').waitFor();
assert.equal(await pg.locator('[data-pd="qr"]').isChecked(), true);
assert.match(await pg.locator('.pd-qr').textContent(), /só vale com a assinatura manuscrita/);
await shot('docs-qr-ligado');
await pg.locator('[data-pd="qr"]').uncheck();
assert.match(await pg.locator('.pd-qr').textContent(), /só o papel, para assinar de próprio punho/);
await pg.locator('[data-pd="print"]').click();
assert.equal(await pg.evaluate(() => window.p.then(x => x.withQr)), false);
await pg.evaluate(() => window.open());
await pg.locator('.pd-card').waitFor();
assert.equal(await pg.locator('[data-pd="qr"]').isChecked(), false);
await pg.locator('[data-pd="cancel"]').click();
await pg.evaluate(() => localStorage.removeItem('receitaImprimirComQr'));
step('caixa "Imprimir com QR": padrão ligada, desligar vira withQr=false e a escolha é lembrada');

await pg.evaluate(() => window.open());
await pg.locator('.pd-card').waitFor();
await pg.locator('[data-pd="manual"]').check();
await doc('simples').locator('.pd-it', { hasText: 'Dipirona' }).locator('select').selectOption('controleEsp');
await pg.locator('[data-pd="manual"]').uncheck();
assert.deepEqual(await docKeys(), ['notifB', 'controleEsp', 'antimicrobiano', 'simples']);
step('desligar o modo manual volta ao agrupamento automático');

// escolher a receita de cada medicamento (Separar + números) e arrastar
await pg.locator('[data-pd="cancel"]').click();
await pg.evaluate(() => { window.items = [
  { name: 'Dipirona 500 mg', usage: 'u', total: '20 comprimidos', catalog: null }, { name: '', usage: 'Tomar com água', isObs: true },
  { name: 'Vitamina D', usage: 'u', total: '4 cápsulas', catalog: null }, { name: 'Soro fisiológico', usage: 'u', total: '2 frascos', catalog: null },
  { name: 'Diazepam 10 mg', usage: 'u', total: '30 comprimidos', catalog: { control_type: 'B1', therapeutic_class: '' } }]; window.open(); });
await pg.locator('.pd-card').waitFor();
const row = (name) => pg.locator('.pd-it', { hasText: name });
const nums = (name) => row(name).locator('[data-pd="num"]').allTextContents();
const bold = (name) => row(name).locator('[data-pd="num"].on').allTextContents();
assert.deepEqual(await docKeys(), ['notifB', 'simples']);
assert.equal(await pg.locator('[data-pd="split"]').count(), 1, 'só o tipo com 2+ medicamentos oferece Separar');
assert.equal(await pg.locator('[data-pd="num"]').count(), 0, 'números só depois de clicar em Separar');
await pg.locator('[data-pd="split"]').click();
assert.deepEqual(await nums('Vitamina D'), ['1', '+']);
assert.deepEqual(await bold('Vitamina D'), ['1']);
assert.equal(await row('Diazepam').locator('[data-pd="num"]').count(), 0, 'tipo com 1 medicamento não tem números');
await shot('docs-separar-numeros');
step('Separar mostra 1 | + em cada medicamento do tipo, com a receita atual em destaque');

await row('Dipirona').locator('[data-pd="num"][data-n="new"]').click();
assert.deepEqual(await docKeys(), ['notifB', 'simples', 'simples#2']);
assert.match(await doc('simples#2').textContent(), /receita 2 de 2[\s\S]*Dipirona[\s\S]*obs\.: Tomar com água/);
assert.deepEqual(await bold('Dipirona'), ['2']);
assert.deepEqual(await nums('Dipirona'), ['1', '2'], 'sozinho na receita: sem +');
assert.deepEqual(await nums('Vitamina D'), ['1', '2', '+']);
assert.equal(await pg.evaluate(() => document.getAnimations().length > 0), true, 'animação da nova receita');
await shot('docs-nova-receita');
step('"+" cria a receita 2 só com o medicamento (e a observação); o número atual fica em negrito');

await row('Dipirona').locator('[data-pd="num"][data-n="1"]').click();
assert.deepEqual(await docKeys(), ['notifB', 'simples']);
assert.match(await doc('simples').textContent(), /Dipirona[\s\S]*Vitamina D[\s\S]*Soro/);
step('clicar no 1 junta de volta e a receita 2 desaparece (sem buracos)');

await pg.locator('[data-pd="splitall"]').click();
assert.deepEqual(await docKeys(), ['notifB', 'simples', 'simples#2', 'simples#3']);
await row('Soro').dragTo(doc('simples#2'));
assert.deepEqual(await docKeys(), ['notifB', 'simples', 'simples#2']);
assert.match(await doc('simples#2').textContent(), /Vitamina D[\s\S]*Soro/);
step('arrastar para outra receita do mesmo tipo move o medicamento (e a receita vazia some)');

await row('Vitamina D').dragTo(doc('notifB'));
assert.deepEqual(await docKeys(), ['notifB', 'simples', 'simples#2']);
assert.match(await doc('simples#2').textContent(), /Vitamina D/);
assert.ok(!(await doc('notifB').textContent()).includes('Vitamina'));
step('soltar em receita de outro tipo é recusado');

await row('Vitamina D').dragTo(pg.locator('.pd-head h3'));
assert.deepEqual(await docKeys(), ['notifB', 'simples', 'simples#2', 'simples#3']);
assert.match(await doc('simples#3').textContent(), /Vitamina D/);
assert.ok(!(await doc('simples#2').textContent()).includes('Vitamina'));
step('arrastar para fora das receitas cria uma nova com o medicamento arrastado');

// área tracejada "Solte aqui para criar uma nova receita" (com o tipo todo junto de novo)
await pg.locator('[data-pd="mergeall"]').click();
assert.deepEqual(await docKeys(), ['notifB', 'simples']);
await pg.locator('[data-pd="split"]').click();
const box = await row('Soro').locator('.grip').boundingBox();
await pg.mouse.move(box.x + 4, box.y + 4); await pg.mouse.down(); await pg.mouse.move(box.x + 30, box.y + 30);
await pg.locator('.pd-zone.show').waitFor();
assert.match(await pg.locator('.pd-zone.show').textContent(), /Solte aqui para criar uma nova receita/);
await shot('docs-arrastando');
const zb = await pg.locator('.pd-zone.show').boundingBox();
await pg.mouse.move(zb.x + zb.width / 2, zb.y + zb.height / 2, { steps: 5 }); await pg.mouse.up();
assert.deepEqual(await docKeys(), ['notifB', 'simples', 'simples#2']);
assert.match(await doc('simples#2').textContent(), /Soro/);
assert.ok(!(await doc('simples').textContent()).includes('Soro'));
step('a área tracejada aparece enquanto arrasta e cria a nova receita ao soltar');

await pg.locator('[data-pd="mergeall"]').click();
assert.deepEqual(await docKeys(), ['notifB', 'simples']);
step('Juntar tudo volta a uma receita só do tipo');

await pg.locator('[data-pd="cancel"]').click();
assert.equal(await pg.evaluate(() => window.p), null);
await pg.evaluate(() => window.open());
await pg.locator('.pd-card').waitFor();
await pg.keyboard.press('Escape');
assert.equal(await pg.evaluate(() => window.p), null);
assert.equal(await pg.locator('.pd-overlay').count(), 0);
step('Cancelar e Esc fecham sem imprimir');

// muitas medicações (teste de estresse): a lista rola, nenhum documento é cortado e os botões continuam visíveis
await pg.evaluate(() => {
  window.items = [window.items[2], window.items[3], ...Array.from({ length: 40 }, (_, i) => ({ name: 'Medicação ' + (i + 1) + ' 10 mg comprimido', usage: 'u', total: '30 comprimidos', catalog: null }))];
  window.open();
});
await pg.locator('.pd-card').waitFor();
const m = await pg.evaluate(() => {
  const body = document.querySelector('[data-pd-body]'), card = document.querySelector('.pd-card');
  const simples = document.querySelector('.pd-doc[data-doc="simples"]');
  return { rola: body.scrollHeight > body.clientHeight, cabe: card.getBoundingClientRect().bottom <= innerHeight, docInteiro: simples.scrollHeight <= simples.clientHeight + 1, itens: simples.querySelectorAll('.pd-it').length };
});
assert.equal(m.rola, true); assert.equal(m.cabe, true); assert.equal(m.docInteiro, true); assert.ok(m.itens >= 40);
await pg.locator('[data-pd="print"]').waitFor({ state: 'visible' });
await pg.keyboard.press('Escape');
step('com 40 medicações a janela rola, o documento não é cortado e o botão Imprimir fica visível');

// seletor de local do cabeçalho (só com 2 ou mais locais)
await pg.evaluate(() => window.openLocais('a'));
await pg.locator('.pd-card').waitFor();
assert.equal(await pg.locator('select[data-pd="local"]').inputValue(), 'a');
assert.deepEqual(await pg.locator('select[data-pd="local"] option').allTextContents(), ['Consultório Centro', 'Hospital X']);
await pg.selectOption('select[data-pd="local"]', 'b');
await pg.click('[data-pd="print"]');
assert.equal((await pg.evaluate(() => window.p)).localId, 'b');
step('com 2 locais aparece o seletor e a escolha volta no resultado');
await pg.evaluate(() => window.open());
await pg.locator('.pd-card').waitFor();
assert.equal(await pg.locator('select[data-pd="local"]').count(), 0);
await pg.keyboard.press('Escape');
step('sem lista de locais (unidade) o seletor não aparece');

assert.deepEqual(errors, [], 'erros no navegador: ' + errors.join('; '));
await browser.close(); srv.close();
console.log(`\n${n} passos ok`);
