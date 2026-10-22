// Teste de navegador da prescrição hospitalar em chips (HospOrderChips) e da troca com o modo em caixas.
// Serve o HTML mínimo + os módulos reais; autocomplete simulado; sem Firebase.
//   PW_CHROMIUM=/caminho/do/chrome node tests/browser/hospOrderChips.e2e.mjs   (precisa de playwright-core)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body><div id="app"></div>
<script type="module">
 import { HospOrderChips } from '/src/ui/HospOrderChips.js';
 import { HospOrderForm } from '/src/ui/HospOrderForm.js';
 window.saved = null; window.cancelled = false;
 window.patient = { weightKg: '70', heightCm: '170', ageYears: 40 };
 const attach = (input, results, onPick) => {
   input.addEventListener('input', () => { results.classList.remove('hidden'); results.innerHTML = '<div id="pick" data-p>Dipirona 1 g/2 mL solução injetável</div>'; results.querySelector('#pick').onclick = () => { onPick({ name: 'Dipirona 1 g/2 mL solução injetável', special: false, highAlert: false, lista: null }); results.classList.add('hidden'); }; });
 };
 const mk = (Cls, order) => new Cls({ root: document.getElementById('app'), order, isEdit: false, getPatient: () => window.patient, attachAutocomplete: attach, onSubmit: (r) => { window.saved = r; }, onCancel: () => { window.cancelled = true; } });
 window.chips = mk(HospOrderChips); window.chips.render();
 window.toBoxes = () => { const f = mk(HospOrderForm, window.chips.order); f.render(); window.boxes = f; };
 window.toChips = () => { window.chips = mk(HospOrderChips, window.boxes.order); window.chips.render(); };
 window.ready = true;
</script></body></html>`;
const srv = http.createServer((req, res) => {
  if (req.url === '/t.html') { res.setHeader('content-type', 'text/html'); return res.end(html); }
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('nf'); }
  res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(8767, r));
const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
const pg = await (await browser.newContext({ viewport: { width: 1000, height: 900 } })).newPage();
const errors = []; pg.on('pageerror', e => errors.push(e.message));
pg.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(r.status() + ' ' + r.url()); });
await pg.goto('http://localhost:8767/t.html'); await pg.waitForFunction(() => window.ready);
let n = 0; const step = (t) => console.log(`ok ${++n} - ${t}`);
const chip = (k) => pg.locator(`[data-chip="${k}"]`);
const val = async (k) => (await chip(k).locator('.hoc-val').textContent()).trim();

assert.equal(await val('med:0'), '+ Medicamento');
assert.equal(await val('via'), '+ Via');
step('começa com os chips vazios, na ordem Medicamento, Quantidade, Via, Padrão de tomada, Observação');
const ordem = await pg.$$eval('[data-role="chips"] [data-chip]', els => els.map(e => e.dataset.chip));
assert.deepEqual(ordem, ['med:0', 'qty:0', 'via', 'freq', 'speed', 'obs', 'max']);

await pg.click('[data-act="submit"]');
assert.equal(await pg.evaluate(() => window.saved), null);
assert.ok((await chip('med:0').getAttribute('class')).includes('bad'));
assert.match(await pg.textContent('[data-role="msgs"]'), /Informe a medicação/);
step('confirmar sem preencher não salva e marca os chips que faltam');

await chip('med:0').click();
await pg.fill('[data-name-input="0"]', 'dipi');
await pg.click('#pick');
assert.match(await val('med:0'), /Dipirona 1 g\/2 mL/);
await chip('qty:0').click();
await pg.fill('[data-k="components.0.qty.value"]', '1'); await pg.selectOption('[data-k="components.0.qty.unit"]', 'g');
await pg.fill('[data-k="diluent.name"]', 'SF 0,9%'); await pg.fill('[data-k="diluent.volume_ml"]', '100');
assert.match(await val('qty:0'), /1 g em SF 0,9% 100 mL/);
step('medicamento escolhido pela busca; quantidade e diluição aparecem no chip');

await pg.fill('[data-k="prediluicao.name"]', 'Água para injetáveis'); await pg.fill('[data-k="prediluicao.volume_ml"]', '10'); await pg.fill('[data-k="prediluicao.take_ml"]', '20');
assert.match(await pg.textContent('[data-role="msgs"]'), /volume a usar é maior/);
await pg.fill('[data-k="prediluicao.take_ml"]', '5');
assert.match(await val('qty:0'), /reconst\. 10 mL, usar 5 mL/);
step('rediluição: valida o volume a usar e aparece no chip');

await chip('via').click(); await pg.click('[data-pick="via"][data-v="EV"]');
assert.equal(await val('via'), 'EV');
await chip('freq').click(); await pg.click('[data-pick="freq"][data-v="8/8h"]');
await pg.click('[data-act="sugerir"]');
assert.equal(await val('freq'), '8/8h (às 00:00, 08:00, 16:00)');
step('via e padrão de tomada (a cada 8 h) com horários sugeridos');

await pg.fill('[data-horarios]', '08:00, 16:00');
assert.match(await pg.textContent('[data-role="msgs"]'), /3 dose\(s\) por dia, mas 2 horário/);
await pg.click('[data-pick="freq"][data-v="2x/dia"]');
assert.equal(await val('freq'), '2x/dia (às 08:00, 16:00)');
assert.doesNotMatch(await pg.textContent('[data-role="msgs"]'), /horário\(s\) informado/);
step('N vezes ao dia: avisa quando os horários não batem com as doses');

await chip('max').click(); await pg.fill('[data-k="max_dose.value"]', '2'); await pg.selectOption('[data-k="max_dose.unit"]', 'g'); await pg.selectOption('[data-k="max_dose.per"]', 'dia');
await chip('qty:0').click(); await pg.fill('[data-k="components.0.qty.value"]', '1.5');
await chip('max').click();   // fecha/abre só para conferir que o texto continua
assert.match(await pg.textContent('[data-role="msgs"]'), /Acima da dose máxima diária: 3 g\/dia/);
await chip('qty:0').click(); await pg.fill('[data-k="components.0.qty.value"]', '1');
step('dose máxima por dia usa "2x/dia" (aviso, não bloqueia)');

await chip('obs').click(); await pg.fill('[data-k="observation"]', 'proteger da luz');
const frase = await pg.textContent('[data-role="preview"]');
assert.equal(frase, 'Dipirona 1 g/2 mL solução injetável 1 g (reconstituir em 10 mL de Água para injetáveis, usar 5 mL) em SF 0,9% 100 mL, EV, 2x/dia (às 08:00, 16:00), proteger da luz');
step('frase final montada na ordem dos chips');

// troca para caixas sem perder nada, e volta
await pg.evaluate(() => window.toBoxes());
assert.equal(await pg.inputValue('[data-k="via"]'), 'EV');
assert.equal(await pg.inputValue('[data-k="diluent.volume_ml"]'), '100');
assert.equal(await pg.textContent('#hosp-order-preview'), frase);
await pg.evaluate(() => window.toChips());
assert.equal(await val('freq'), '2x/dia (às 08:00, 16:00)');
step('trocar entre caixas e chips mantém tudo (mesma prescrição)');

await pg.click('[data-act="submit"]');
const salvo = await pg.evaluate(() => window.saved);
assert.ok(salvo);
assert.equal(salvo.fields.frequency, '2x/dia (às 08:00, 16:00)');
assert.equal(salvo.fields.via, 'EV');
assert.equal(salvo.order.prediluicao.volume_ml, '10');
step('confirmar entrega a ordem e os campos antigos (lista, impressão e farmácia)');

// mistura
await pg.evaluate(() => { window.saved = null; });
await pg.click('[data-act="add"]');
assert.ok(await chip('dil').count());
assert.equal(await chip('max').count(), 0);
await pg.fill('[data-name-input="1"]', 'dipi'); await pg.click('#pick');
await chip('qty:1').click(); await pg.fill('[data-k="components.1.qty.value"]', '500');
assert.match(await pg.textContent('[data-role="preview"]'), /^SF 0,9% 100 mL \{ Dipirona 1 g\/2 mL solução injetável 1 g, Dipirona 1 g\/2 mL solução injetável 500 mg \}/);
await pg.click('[data-act="del"][data-i="1"]');
assert.equal(await chip('dil').count(), 0);
step('mistura: aparece o chip Diluente; tirar a medicação volta ao simples');

assert.deepEqual(errors, []);
await browser.close(); srv.close();
console.log(`${n} verificações ok`);
