// Teste de navegador do painel "Casos" (prescrição por idade, peso, altura, SC ou alergia, com teste de cobertura).
// Usa o HTML real de PrescriptionView e os módulos PosologyBlocks/CasesPanel; não usa Firebase.
// Como rodar: ver posologyBlocks.e2e.mjs (PW_CHROMIUM=... node tests/browser/casesPanel.e2e.mjs; SHOTS=<pasta> grava imagens).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const PORT = 8767;

const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<link rel="stylesheet" href="/css/style.css"><link rel="stylesheet" href="/css/global.css"></head><body class="bg-gray-200"><div id="app"></div>
<script type="module">
 import { PrescriptionView } from '/src/ui/PrescriptionView.js';
 import { bindPosologyBlocks } from '/src/ui/PosologyBlocks.js';
 import { bindCasesPanel } from '/src/ui/CasesPanel.js';
 import { parseAllergies } from '/src/utils/caseLogic.js';
 const app = document.getElementById('app');
 app.innerHTML = PrescriptionView.getModalHTML({ id: 'p1', name: 'Maria', gender: 'Feminino', cpf: '', weight: '', address: '', birthdate: '' }, '', []);
 window.patient = { idade: 8, peso: 18, altura: 120, sc: 0.77, alergias: parseAllergies('Nega') };
 window.pos = bindPosologyBlocks(app, { getContext: () => ({ peso: 18, anos: 8, meses: 96, hasAge: true }), previewFormula: () => ({ text: '', problems: [] }), onHelp() {} });
 window.cases = bindCasesPanel(app, {
   captureRx: () => ({ usage: document.getElementById('input-med-usage').value, qty: document.getElementById('input-med-qty').value, unit: document.getElementById('input-med-unit').value, posology: window.pos.read() }),
   loadRx: (rx) => { const u = document.getElementById('input-med-usage'); u.value = rx ? rx.usage : ''; document.getElementById('input-med-qty').value = rx ? rx.qty : ''; document.getElementById('input-med-unit').value = rx ? rx.unit : ''; if (rx) window.pos.fill(rx.posology || null, {}); else window.pos.clear(); },
   getPatient: () => window.patient,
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
const pg = await (await browser.newContext({ viewport: { width: 1100, height: 1000 } })).newPage();
const errors = []; pg.on('pageerror', e => errors.push(e.message));
pg.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(r.status() + ' ' + r.url()); });
pg.on('dialog', d => d.accept());
await pg.goto(`http://localhost:${PORT}/test.html`); await pg.waitForFunction(() => window.ready);
await pg.evaluate(() => { document.getElementById('cases-details').open = true; });

const shot = async (name) => { if (process.env.SHOTS) { await pg.waitForTimeout(300); await pg.locator('#cases-details').screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); } };
const host = pg.locator('#cases-host');
const card = (i) => host.locator('.cp-case').nth(i);
const msgs = () => host.locator('.cp-msg').allTextContents();
const usage = () => pg.inputValue('#input-med-usage');
const evalNow = () => pg.evaluate(() => window.cases.evaluate());
const setPatient = (p) => pg.evaluate((p) => { Object.assign(window.patient, p); }, p);
const fillVal = async (c, f, v) => { await card(c).locator(`[data-act="val"][data-f="${f}"]`).first().fill(v); await card(c).locator(`[data-act="val"][data-f="${f}"]`).first().blur(); };
let n = 0; const step = (t) => console.log(`ok ${++n} - ${t}`);

// 1) ligar os casos: o que está nos campos vira o Caso 1
await pg.fill('#input-med-usage', 'Dar 5 mL a cada 8 horas por 7 dias');
await host.locator('[data-act="enable"]').check();
assert.equal(await host.locator('.cp-case').count(), 1);
assert.equal(await host.locator('.cp-sum').first().textContent(), 'Dar 5 mL a cada 8 horas por 7 dias');
step('ligar casos: o texto dos campos vira o Caso 1');

// 2) condição do Caso 1: peso < 10
await fillVal(0, 'v', '10');
assert.ok((await msgs()).some(m => m.includes('Falta cobrir peso entre 10 kg e 300 kg')), 'lacuna de peso: ' + (await msgs()).join(' / '));
step('lacuna aparece em vermelho com texto claro');
await shot('1-lacuna');

// 3) Caso 2: entre 10 (exclusivo via >=?) → usar "entre 10 e 20"; edita prescrição do Caso 2
await host.locator('[data-act="add-case"]').click();
await card(1).locator('[data-act="op"]').selectOption('between');
await fillVal(1, 'v', '10'); await fillVal(1, 'v2', '20');
await card(1).locator('[data-act="edit"]').click();
assert.equal(await usage(), '', 'campos vazios no Caso 2');
await pg.fill('#input-med-usage', 'Dar 10 mL a cada 8 horas por 7 dias');
await card(0).locator('[data-act="edit"]').click();
assert.equal(await usage(), 'Dar 5 mL a cada 8 horas por 7 dias');
await card(1).locator('[data-act="edit"]').click();
assert.equal(await usage(), 'Dar 10 mL a cada 8 horas por 7 dias');
step('cada caso guarda a sua prescrição ao trocar de caso');
await card(0).locator('[data-act="op"]').selectOption('<=');
const m3 = await msgs();
assert.ok(m3.some(m => m.includes('Falta cobrir') && m.includes('20 kg (exclusivo) e 300 kg')), 'falta acima de 20');
assert.ok(m3.some(m => m.includes('valem juntos') && m.includes('exatamente 10 kg')), 'ponto 10 em dois casos: ' + m3.join(' / '));
step('lacuna acima de 20 kg e sobreposição no ponto 10 detectadas');

// 4) corrige o Caso 1 para < 10 e deixa só 10..20: troca o operador do 1 para "<"
await card(0).locator('[data-act="op"]').selectOption('<');
await fillVal(0, 'v', '10');
await card(1).locator('[data-act="op"]').selectOption('between');
// 5) caso contrário cobre o resto
await host.locator('[data-act="add-otherwise"]').click();
await host.locator('.cp-case.otherwise [data-act="edit"]').click();
await pg.fill('#input-med-usage', 'Dar 15 mL a cada 8 horas por 7 dias');
const ok = await msgs();
assert.ok(ok.some(m => m.includes('Cobertura completa')), 'cobertura completa: ' + ok.join(' | '));
step('"caso contrário" fecha a cobertura');
await shot('2-completa');

// 6) avaliar com pacientes
let ev = await evalNow();
assert.equal(ev.ok, true); assert.equal(ev.path[0].name, 'Caso 2'); assert.equal(ev.rx.usage, 'Dar 10 mL a cada 8 horas por 7 dias');
await setPatient({ peso: 8 }); ev = await evalNow(); assert.equal(ev.path[0].name, 'Caso 1');
await setPatient({ peso: 60 }); ev = await evalNow(); assert.equal(ev.path[0].name, 'Caso contrário'); assert.equal(ev.rx.usage, 'Dar 15 mL a cada 8 horas por 7 dias');
await setPatient({ peso: null }); ev = await evalNow(); assert.equal(ev.ok, false); assert.equal(ev.code, 'missing-data');
assert.ok((await host.locator('[data-test]').textContent()).includes('peso'));
await setPatient({ peso: 18 });
step('avaliação escolhe o caso certo e bloqueia sem peso');

// 7) subconjunto por idade no Caso contrário
await host.locator('.cp-case.otherwise [data-act="nest"]').click();
assert.equal(await host.locator('.cp-node .cp-node').count(), 1);
assert.equal(await host.locator('.cp-node .cp-node .cp-nodehead select').inputValue(), 'idade');
let chk = await pg.evaluate(() => window.cases.check());
assert.equal(chk.ok, false, 'subconjunto novo está incompleto');
step('subconjunto aninhado (idade) exige condição completa');

// 8) exceção por alergia antes de tudo
await host.locator('[data-act="exception"]').click();
assert.equal(await host.locator('.cp-nodehead select').first().inputValue(), 'alergia');
await host.locator('.cp-case').first().locator('[data-act="substance"]').fill('penicilina');
await host.locator('.cp-case').first().locator('[data-act="substance"]').blur();
await pg.fill('#input-med-usage', 'Alternativa sem penicilina');
await setPatient({ alergias: { informed: true, list: ['penicilina'] } }); ev = await evalNow();
assert.equal(ev.ok, true); assert.equal(ev.rx.usage, 'Alternativa sem penicilina');
await setPatient({ alergias: { informed: false, list: [] } }); ev = await evalNow();
assert.equal(ev.ok, false); assert.equal(ev.code, 'missing-data');
await setPatient({ alergias: { informed: true, list: [] } }); ev = await evalNow();
assert.equal(ev.path[0].name, 'Caso contrário');
step('exceção de alergia vale antes; alergia não informada bloqueia');
await shot('3-excecao');

// 9) ida e volta (editar item): getTree → clear → setTree
const tree = await pg.evaluate(() => window.cases.getTree());
assert.equal(tree.aspect, 'alergia');
await pg.evaluate(() => window.cases.clear());
assert.equal(await pg.evaluate(() => window.cases.enabled()), false);
await pg.evaluate((t) => window.cases.setTree(t), tree);
assert.equal(await pg.evaluate(() => window.cases.enabled()), true);
assert.equal(await usage(), 'Alternativa sem penicilina');
step('árvore salva e reaberta (edição do item)');

assert.deepEqual(errors, [], 'erros no navegador: ' + errors.join('; '));
await browser.close(); srv.close();
console.log(`\n${n} passos ok`);
