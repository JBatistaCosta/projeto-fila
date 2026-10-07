// Teste de navegador do painel "Posologia estruturada" (botões, caixas "outro", texto e total automáticos).
// Usa o HTML real de PrescriptionView e o módulo PosologyPanel, servidos por um servidor local; não usa Firebase.
//
// Como rodar (precisa de Chromium; as dependências não ficam no package.json do projeto):
//   cd <pasta temporária> && npm init -y && npm i playwright-core
//   PW_CHROMIUM=/caminho/do/chrome node <caminho>/tests/browser/posologyPanel.e2e.mjs
// (em ambientes com PLAYWRIGHT_BROWSERS_PATH, o caminho costuma ser /opt/pw-browsers/chromium-*/chrome-linux/chrome)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };

function start(port = 8765) {
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<link rel="stylesheet" href="/css/style.css"><link rel="stylesheet" href="/css/global.css"></head><body class="bg-gray-200"><div id="app"></div>
<script type="module">
 import { PrescriptionView } from '/src/ui/PrescriptionView.js';
 import { bindPosologyPanel } from '/src/ui/PosologyPanel.js';
 const app = document.getElementById('app');
 app.innerHTML = PrescriptionView.getModalHTML({ id: 'p1', name: 'Maria da Silva', gender: 'Feminino', cpf: '000.000.000-00', weight: '68', address: 'Rua das Flores, 120', birthdate: '1984-05-12' }, '42 anos', []);
 window.panel = bindPosologyPanel(app);
 window.ready = true;
</script></body></html>`;
  const srv = http.createServer((req, res) => {
    if (req.url === '/test.html') { res.setHeader('content-type', 'text/html'); return res.end(html); }
    const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('nf'); }
    res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
  });
  return new Promise(r => srv.listen(port, () => r(srv)));
}

const { chromium } = await import('playwright-core');
const srv = await start();
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
const pg = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const errors = []; pg.on('pageerror', e => errors.push(e.message));
pg.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(r.status() + ' ' + r.url()); });
await pg.goto('http://localhost:8765/test.html'); await pg.waitForFunction(() => window.ready);
await pg.evaluate(() => { document.getElementById('posology-structured').open = true; });
const usage = () => pg.inputValue('#input-med-usage');
const total = async () => (await pg.inputValue('#input-med-qty')) + '|' + (await pg.inputValue('#input-med-unit'));
const chip = (g, txt) => pg.locator(`[data-pos-chip="${g}"]`, { hasText: txt });
const pressed = async (g) => pg.$$eval(`[data-pos-chip="${g}"]`, els => els.filter(e => e.getAttribute('aria-pressed') === 'true').map(e => e.textContent.trim()));
let clicks = 0;
const click = async (loc) => { clicks++; await loc.click(); };

const pick = async (kind, value) => {            // abre a matriz e escolhe (2 toques)
  await click(pg.locator(`[data-pos-picker="${kind}"]`));
  assert.ok(await pg.locator(`[data-pos-matrix="${kind}"]`).isVisible(), 'matriz deve abrir');
  await click(pg.locator(`[data-pos-option="${kind}"][data-value="${value}"]`));
  assert.ok(!(await pg.locator(`[data-pos-matrix="${kind}"]`).isVisible()), 'matriz deve fechar ao escolher');
};
// 1) Fluxo típico
await click(chip('dose', '1').first());
await pick('unit', 'comprimido');
await click(chip('freq', '8h'));
await click(chip('dur', '7 dias'));
assert.equal(await usage(), 'Tomar 1 comprimido, de 8/8 horas, por 7 dias.');
assert.equal(await total(), '21|comprimido');
await pick('route', 'oral');
assert.equal(await usage(), 'Tomar 1 comprimido por via oral, de 8/8 horas, por 7 dias.');
assert.deepEqual(await pressed('freq'), ['8h']); assert.deepEqual(await pressed('dur'), ['7 dias']); assert.deepEqual(await pressed('dose'), ['1']);
console.log('1) fluxo com', clicks, 'cliques OK ->', await usage(), '|', await total());

// 2) Troca de botão atualiza o texto e o total
await click(chip('freq', '12h'));
assert.equal(await usage(), 'Tomar 1 comprimido por via oral, de 12/12 horas, por 7 dias.');
assert.equal(await total(), '14|comprimido');
assert.deepEqual(await pressed('freq'), ['12h']);
// clicar de novo desmarca
await click(chip('freq', '12h'));
assert.deepEqual(await pressed('freq'), []);
console.log('2) troca/desmarca OK ->', await usage());

// 3) Caixa "outro" da frequência
await pg.fill('#input-pos-freq-custom', '5');
assert.equal(await usage(), 'Tomar 1 comprimido por via oral, de 5/5 horas, por 7 dias.');
assert.deepEqual(await pressed('freq'), []);
await pg.fill('#input-pos-freq-custom', '3x');
assert.equal(await usage(), 'Tomar 1 comprimido por via oral, 3 vezes ao dia, por 7 dias.');
assert.equal(await total(), '21|comprimido');
const before = await usage();
await pg.fill('#input-pos-freq-custom', 'abc');
assert.ok(await pg.$eval('#input-pos-freq-custom', e => e.classList.contains('border-red-400')));
assert.equal(await usage(), 'Tomar 1 comprimido por via oral, por 7 dias.', 'texto inválido: sem frequência, borda vermelha');
await pg.fill('#input-pos-freq-custom', '');
await click(chip('freq', '8h'));
console.log('3) outro (5, 3x, inválido) OK');

// 4) Duração: outro (semanas) e uso contínuo
await pg.fill('#input-pos-dur-custom', '2s');
assert.equal(await usage(), 'Tomar 1 comprimido por via oral, de 8/8 horas, por 2 semanas.');
assert.deepEqual(await pressed('dur'), []);
await click(chip('dur', 'Uso contínuo'));
assert.equal(await usage(), 'Tomar 1 comprimido por via oral, de 8/8 horas, uso contínuo.');
assert.equal(await pg.inputValue('#input-pos-dur-custom'), '');
await click(chip('dur', '10 dias'));
assert.equal(await total(), '30|comprimido');
console.log('4) duração OK ->', await usage(), '|', await total());

// 5) Se necessário / dose única
await click(chip('freq', 'Se necessário'));
assert.equal(await usage(), 'Tomar 1 comprimido por via oral, se necessário.'.replace('.', ', por 10 dias.'));
await click(chip('freq', 'Dose única'));
assert.equal(await usage(), 'Tomar 1 comprimido por via oral, em dose única.');
assert.equal(await total(), '1|comprimido');
console.log('5) SOS / dose única OK ->', await usage());

// 6) Texto editado à mão não é mais sobrescrito; "Refazer texto" volta a gerar
await click(chip('freq', '6h'));
await pg.fill('#input-med-usage', 'Tomar 1 comprimido de 6/6h, longe das refeições.');
await click(chip('dur', '5 dias'));
assert.equal(await usage(), 'Tomar 1 comprimido de 6/6h, longe das refeições.');
const r = await pg.evaluate(async () => window.panel.regenerate(async () => true));
assert.equal(r.ok, true);
assert.equal(await usage(), 'Tomar 1 comprimido por via oral, de 6/6 horas, por 5 dias.');
const refused = await pg.evaluate(async () => { document.getElementById('input-med-usage').value = 'texto meu'; return window.panel.regenerate(async () => false); });
assert.equal(refused.ok, false); assert.equal(await usage(), 'texto meu');
console.log('6) edição manual protegida / refazer OK');

// 7) Total digitado pelo médico não é sobrescrito
await pg.fill('#input-med-usage', '');
await pg.fill('#input-med-qty', '2');
await click(chip('freq', '24h'));
assert.equal(await pg.inputValue('#input-med-qty'), '2');
console.log('7) total manual preservado');

// 7b) Intervalos em dias e vezes por semana
await pg.evaluate(() => { window.panel.clear(); for (const id of ['input-med-usage', 'input-med-qty', 'input-med-unit']) document.getElementById(id).value = ''; });
await click(chip('dose', '1').first());
await pick('unit', 'comprimido');
await click(chip('freq', 'A cada 3 dias'));
await click(chip('dur', '10 dias'));
assert.equal(await usage(), 'Tomar 1 comprimido, a cada 3 dias, por 10 dias.');
assert.equal(await total(), '4|comprimido');
await click(chip('freq', '3×/semana'));
assert.deepEqual(await pressed('freq'), ['3×/semana']);
assert.equal(await usage(), 'Tomar 1 comprimido, 3 vezes por semana, por 10 dias.');
assert.equal(await total(), '5|comprimido');
await pg.fill('#input-pos-freq-custom', '2x/sem');
assert.equal(await usage(), 'Tomar 1 comprimido, 2 vezes por semana, por 10 dias.');
assert.deepEqual(await pressed('freq'), ['2×/semana']); // o valor digitado coincide com um botão
await pg.fill('#input-pos-freq-custom', '5d');
assert.equal(await usage(), 'Tomar 1 comprimido, a cada 5 dias, por 10 dias.');
await click(chip('freq', '1×/semana'));
await click(chip('dur', '7 dias'));
await pg.fill('#input-pos-dur-custom', '4s');
assert.equal(await usage(), 'Tomar 1 comprimido, 1 vez por semana, por 4 semanas.');
assert.equal(await total(), '4|comprimido');
console.log('7b) dias/semana OK ->', await usage(), '|', await total());

// 7c) Dias da semana (seleção múltipla)
await pg.evaluate(() => { window.panel.clear(); for (const id of ['input-med-usage', 'input-med-qty', 'input-med-unit']) document.getElementById(id).value = ''; });
await click(chip('dose', '1').first());
await pick('unit', 'comprimido');
await click(chip('wday', 'Seg')); await click(chip('wday', 'Qua')); await click(chip('wday', 'Sex'));
assert.deepEqual(await pressed('wday'), ['Seg', 'Qua', 'Sex']);
assert.equal(await usage(), 'Tomar 1 comprimido, às segundas, quartas e sextas.');
await click(chip('dur', '14 dias'));
assert.equal(await usage(), 'Tomar 1 comprimido, às segundas, quartas e sextas, por 14 dias.');
assert.equal(await total(), '6|comprimido');
await click(chip('wday', 'Qua'));
assert.deepEqual(await pressed('wday'), ['Seg', 'Sex']);
assert.equal(await usage(), 'Tomar 1 comprimido, às segundas e sextas, por 14 dias.');
await click(chip('wday', 'Sáb'));
assert.equal(await usage(), 'Tomar 1 comprimido, às segundas e sextas e aos sábados, por 14 dias.');
// outro frequência substitui os dias; botão de horas também
await click(chip('freq', '12h'));
assert.deepEqual(await pressed('wday'), []);
assert.equal(await usage(), 'Tomar 1 comprimido, de 12/12 horas, por 14 dias.');
await click(chip('wday', 'Ter'));
assert.deepEqual(await pressed('freq'), []);
assert.equal(await usage(), 'Tomar 1 comprimido, às terças, por 14 dias.');
await click(chip('wday', 'Ter'));          // desmarcar o último dia limpa a frequência
assert.equal(await usage(), 'Tomar 1 comprimido, por 14 dias.');
// caixa "outro" com dias por extenso
await pg.fill('#input-pos-freq-custom', 'terça e quinta');
assert.deepEqual(await pressed('wday'), ['Ter', 'Qui']);
assert.equal(await usage(), 'Tomar 1 comprimido, às terças e quintas, por 14 dias.');
console.log('7c) dias da semana OK ->', await usage(), '|', await total());

// 8) fill()/clear()/read()
const posology = await pg.evaluate(() => window.panel.read());
assert.equal(posology.dose.qty, '1'); assert.equal(posology.frequency.kind, 'weekdays'); assert.equal(posology.frequency.value, '2,4');
await pg.evaluate(() => window.panel.clear());
assert.equal(await pg.evaluate(() => window.panel.read()), null);
assert.deepEqual(await pressed('freq'), []); assert.deepEqual(await pressed('dose'), []);
await pg.evaluate(() => window.panel.fill({ dose: { qty: '2', unit: 'cápsula' }, route: 'oral', frequency: { kind: 'daily', value: '3' }, duration: { value: '21', unit: 'dias' } }));
assert.equal(await pg.inputValue('#input-pos-freq-custom'), '3x');
assert.equal(await pg.inputValue('#input-pos-dur-custom'), '21');
assert.deepEqual(await pressed('dose'), ['2']);
console.log('8) read/clear/fill OK');


// 9) Matrizes de unidade e via
await pg.evaluate(() => window.panel.clear());
assert.equal((await pg.textContent('[data-pos-picker="unit"]')).trim(), 'unidade ▾');
await click(pg.locator('[data-pos-picker="unit"]'));
assert.equal(await pg.locator('[data-pos-option="unit"]').count(), 14);
assert.ok(!(await pg.locator('[data-pos-matrix="route"]').isVisible()), 'só uma matriz aberta');
await click(pg.locator('[data-pos-picker="route"]'));              // abrir outra fecha a primeira
assert.ok(await pg.locator('[data-pos-matrix="route"]').isVisible());
assert.ok(!(await pg.locator('[data-pos-matrix="unit"]').isVisible()));
assert.equal(await pg.locator('[data-pos-option="route"]').count(), 13);
await click(pg.locator('[data-pos-option="route"][data-value="intramuscular"]'));
assert.equal(await pg.inputValue('#input-pos-route'), 'intramuscular');
assert.ok((await pg.textContent('[data-pos-picker="route"]')).includes('Intramuscular'));
assert.equal(await pg.getAttribute('[data-pos-picker="route"]', 'aria-pressed'), 'true');
await click(pg.locator('[data-pos-picker="route"]'));              // escolher de novo a mesma opção desmarca
await click(pg.locator('[data-pos-option="route"][data-value="intramuscular"]'));
assert.equal(await pg.inputValue('#input-pos-route'), '');
assert.equal((await pg.textContent('[data-pos-picker="route"]')).trim(), 'via ▾');
await click(pg.locator('[data-pos-picker="unit"]'));               // clicar fora fecha
await click(pg.locator('#input-pos-dose-qty'));
assert.ok(!(await pg.locator('[data-pos-matrix="unit"]').isVisible()));
await click(pg.locator('[data-pos-picker="unit"]'));               // Esc fecha
await pg.keyboard.press('Escape');
assert.ok(!(await pg.locator('[data-pos-matrix="unit"]').isVisible()));
// fill() mostra o valor guardado no botão
await pg.evaluate(() => window.panel.fill({ dose: { qty: '2', unit: 'cápsula' }, route: 'sublingual', frequency: { kind: 'interval', value: '6' }, duration: null }));
assert.ok((await pg.textContent('[data-pos-picker="unit"]')).includes('cápsula'));
assert.ok((await pg.textContent('[data-pos-picker="route"]')).includes('Sublingual'));
console.log('9) matrizes de unidade e via OK');


// 10) Unidade do Total em botão + matriz
await pg.evaluate(() => { window.panel.clear(); for (const id of ['input-med-usage', 'input-med-qty', 'input-med-unit']) document.getElementById(id).value = ''; });
assert.equal((await pg.textContent('[data-pos-picker="total"]')).trim(), 'unidade ▾');
await click(pg.locator('[data-pos-picker="total"]'));
assert.ok(await pg.locator('[data-pos-matrix="total"]').isVisible(), 'matriz do Total deve abrir');
assert.equal(await pg.locator('[data-pos-option="total"]').count(), 13);
assert.ok(!(await pg.locator('[data-pos-matrix="unit"]').isVisible()));
await click(pg.locator('[data-pos-option="total"][data-value="frasco"]'));
assert.ok(!(await pg.locator('[data-pos-matrix="total"]').isVisible()), 'matriz fecha ao escolher');
assert.equal(await pg.inputValue('#input-med-unit'), 'frasco');
assert.ok((await pg.textContent('[data-pos-picker="total"]')).includes('frasco'));
// o painel de posologia não mexe no que o médico escolheu
await pg.fill('#input-med-qty', '2');
await click(chip('dose', '1').first());
await pick('unit', 'comprimido');
await click(chip('freq', '8h')); await click(chip('dur', '7 dias'));
assert.equal(await total(), '2|frasco');
// quem grava .value direto (sugestão do catálogo, editar item) também atualiza o botão
await pg.evaluate(() => { document.getElementById('input-med-unit').value = 'ampola'; });
assert.ok((await pg.textContent('[data-pos-picker="total"]')).includes('ampola'));
await pg.evaluate(() => { document.getElementById('input-med-unit').value = ''; });
assert.equal((await pg.textContent('[data-pos-picker="total"]')).trim(), 'unidade ▾');
// o Total sugerido pelo painel aparece no botão
await pg.evaluate(() => { window.panel.clear(); for (const id of ['input-med-usage', 'input-med-qty']) document.getElementById(id).value = ''; });
await pick('unit', 'comprimido'); await click(chip('dose', '1').first());
await click(chip('freq', '8h')); await click(chip('dur', '7 dias'));
assert.equal(await total(), '21|comprimido');
assert.ok((await pg.textContent('[data-pos-picker="total"]')).includes('comprimido'));
// abrir a matriz do Total fecha a de unidade e vice-versa
await click(pg.locator('[data-pos-picker="unit"]'));
await click(pg.locator('[data-pos-picker="total"]'));
assert.ok(await pg.locator('[data-pos-matrix="total"]').isVisible() && !(await pg.locator('[data-pos-matrix="unit"]').isVisible()));
await pg.keyboard.press('Escape');
console.log('10) unidade do Total em matriz OK');

assert.deepEqual(errors, [], 'erros no console: ' + errors.join(' | '));
// Classes sem regra no CSS compilado
const missing = await pg.evaluate(() => {
  const classes = new Set(['bg-blue-600','text-white','border-blue-600','bg-white','text-gray-700','border-gray-300','hover:bg-blue-50','border-red-400']);
  document.querySelectorAll('#posology-structured *').forEach(e => e.classList.forEach(c => classes.add(c)));
  const sheet = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules].map(r => r.cssText); } catch { return []; } }).join('\n');
  return [...classes].filter(c => !sheet.includes('.' + c.replace(/([:\[\]\/\.\(\)%])/g, '\\$1')));
});
assert.deepEqual(missing.filter(c => c !== 'pos-chip'), [], 'classes sem regra no CSS compilado: ' + missing.join(', '));
await browser.close(); srv.close();
console.log('TUDO OK');
