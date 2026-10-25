// Teste de navegador da "caixa de blocos" da posologia (paleta, arrastar e soltar, menus, Σ, texto e total automáticos).
// Usa o HTML real de PrescriptionView e os módulos PosologyBlocks/MatrixPicker, servidos por um servidor local; não usa Firebase.
//
// Como rodar (precisa de Chromium; as dependências não ficam no package.json do projeto):
//   cd <pasta temporária> && npm init -y && npm i playwright-core
//   PW_CHROMIUM=/caminho/do/chrome node <caminho>/tests/browser/posologyBlocks.e2e.mjs
// (em ambientes com PLAYWRIGHT_BROWSERS_PATH, o caminho costuma ser /opt/pw-browsers/chromium-*/chrome-linux/chrome)
// Variável opcional SHOTS=<pasta>: grava imagens da tela nessa pasta.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const PORT = 8766;

function start(port = PORT) {
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<link rel="stylesheet" href="/css/style.css"><link rel="stylesheet" href="/css/global.css"></head><body class="bg-gray-200"><div id="app"></div>
<script type="module">
 import { PrescriptionView } from '/src/ui/PrescriptionView.js';
 import { bindPosologyBlocks } from '/src/ui/PosologyBlocks.js';
 import { bindMatrixPicker } from '/src/ui/MatrixPicker.js';
 import { bindTotalSigma } from '/src/ui/TotalSigma.js';
 import { validatePosology } from '/src/utils/posology.js';
 const app = document.getElementById('app');
 app.innerHTML = PrescriptionView.getModalHTML({ id: 'p1', name: 'Maria da Silva', gender: 'Feminino', cpf: '000.000.000-00', weight: '68', address: 'Rua das Flores, 120', birthdate: '1984-05-12' }, '42 anos', []);
 window.ctx = { peso: 68, anos: 42, meses: 504, hasAge: true };
 // avaliador simples só para o teste (no app quem avalia é o FormulaEngine)
 window.panel = bindPosologyBlocks(app, {
   getContext: () => window.ctx,
   previewFormula: (f, extra) => { try { const e = f.slice(2, -1); const v = new Function('min','teto','piso','arredondar','peso','anos','doses_dia', 'return (' + e + ')')(Math.min, Math.ceil, Math.floor, (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d, window.ctx.peso, window.ctx.anos, extra.doses_dia); return { text: String(v).replace('.', ','), problems: [] }; } catch (err) { return { text: '', problems: ['Erro na fórmula'] }; } },
   onHelp: () => { window.helpOpened = true; },
 });
 bindMatrixPicker(app, { kind: 'total', hiddenId: 'input-med-unit' });
 window.display = null;
 window.totalSigma = bindTotalSigma(app, {
   getInput: () => { const p = window.panel.read(); if (!p) return { problems: ['Monte a posologia em blocos (dose, frequência e duração) para calcular o total.'] }; const e = validatePosology(p); if (e.length) return { problems: [e[0]] }; return { posology: p, doseValue: parseFloat(String(p.dose.qty).replace(',', '.')), display: window.display, problems: [] }; },
   getPeso: () => window.ctx.peso,
   evaluate: (f, vars) => { try { return String(new Function(...Object.keys(vars), 'teto', 'min', 'max', 'return (' + f + ')')(...Object.values(vars), Math.ceil, Math.min, Math.max)).replace('.', ','); } catch (err) { return 'Erro'; } },
 });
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
const pg = await (await browser.newContext({ viewport: { width: 1100, height: 900 } })).newPage();
const errors = []; pg.on('pageerror', e => errors.push(e.message));
pg.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(r.status() + ' ' + r.url()); });
await pg.goto(`http://localhost:${PORT}/test.html`); await pg.waitForFunction(() => window.ready);
await pg.evaluate(() => { document.getElementById('posology-structured').open = true; });

const shot = async (name) => { if (process.env.SHOTS) { await pg.waitForTimeout(350); await pg.locator('#posology-structured').screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); } };
const usage = () => pg.inputValue('#input-med-usage');
const total = async () => (await pg.inputValue('#input-med-qty')) + '|' + (await pg.inputValue('#input-med-unit'));
const keys = () => pg.$$eval('[data-pb-key]', els => els.map(e => e.dataset.pbKey));
const read = () => pg.evaluate(() => window.panel.read());
const add = (t) => pg.click(`[data-pb-add="${t}"]`);
const block = (k) => pg.locator(`[data-pb-key="${k}"]`);
const menu = pg.locator('[data-pb-menu]');
const sigmaOut = () => menu.locator('[data-pb-sigma-out]').textContent();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const chip = (act, txt) => menu.locator(`[data-pb-act="${act}"]`, { hasText: new RegExp('^' + esc(txt) + '$') });
const onChips = () => pg.$$eval('[data-pb-menu] .pb-chip.on', els => els.map(e => e.textContent.trim()));
const tk = (v) => menu.locator(`[data-pb-act="tk-add"][data-v="${v}"]`).click();
const tokens = () => pg.$$eval('[data-pb-tokens] .pb-tk', els => els.map(e => e.textContent));
const openSigma = async () => { await block('dose').hover(); await block('dose').locator('.pb-sigma').click(); };

// 1) Montar pela paleta: clique adiciona e abre o menu do bloco
await add('dose');
assert.deepEqual(await keys(), ['dose']);
assert.ok(await menu.isVisible(), 'menu do bloco abre ao adicionar');
await chip('qty', '1').click();
await chip('unit', 'comprimido').click();
assert.equal(await usage(), 'Tomar 1 comprimido.');
await add('frequency'); await chip('freq', '8h').click();
await add('duration'); await chip('dur', '7 dias').click();
assert.equal(await usage(), 'Tomar 1 comprimido, de 8/8 horas, por 7 dias.');
assert.equal(await total(), '21|comprimido');
await add('route'); await chip('route', 'Oral').click();
assert.equal(await usage(), 'Tomar 1 comprimido, de 8/8 horas, por 7 dias, por via oral.');
assert.deepEqual(await keys(), ['dose', 'frequency', 'duration', 'route'], 'via entra onde foi adicionada (no fim)');
console.log('1) paleta e texto automático OK ->', await usage(), '|', await total());
await shot('1-blocos');

// 2) Reordenar por teclado (← →); a frase acompanha a ordem
await block('route').focus();
await pg.keyboard.press('ArrowLeft'); await pg.keyboard.press('ArrowLeft');
assert.deepEqual(await keys(), ['dose', 'route', 'frequency', 'duration']);
assert.equal(await usage(), 'Tomar 1 comprimido por via oral, de 8/8 horas, por 7 dias.');
await block('duration').focus();
await pg.keyboard.press('ArrowLeft');
assert.deepEqual(await keys(), ['dose', 'route', 'duration', 'frequency']);
assert.equal(await usage(), 'Tomar 1 comprimido por via oral, por 7 dias, de 8/8 horas.');
await pg.keyboard.press('ArrowRight');
assert.equal(await usage(), 'Tomar 1 comprimido por via oral, de 8/8 horas, por 7 dias.');
await block('dose').focus(); await pg.keyboard.press('ArrowRight');
assert.equal((await keys())[0], 'dose', 'dose fica sempre no início');
await block('frequency').focus(); for (let i = 0; i < 3; i++) await pg.keyboard.press('ArrowLeft');
assert.equal((await keys())[0], 'dose', 'nada passa na frente da dose');
console.log('2) reordenar por teclado OK');

// 3) Arrastar e soltar: reordenar dentro da caixa e da paleta para a caixa
const box = pg.locator('[data-pb-box]');
const k = await keys();
const last = k[k.length - 1];
await block(last).dragTo(block(k[1]), { targetPosition: { x: 2, y: 10 } });
const k2 = await keys();
assert.equal(k2[1], last, 'arrastar para antes do 2º bloco');
assert.equal(k2[0], 'dose');
await pg.locator('[data-pb-add="condition"]').dragTo(box, { targetPosition: { x: 5, y: 5 } });
assert.ok((await keys()).includes('condition'), 'bloco arrastado da paleta entra na caixa');
await chip('cond', 'Dor').click();
assert.ok((await usage()).includes('se dor'), await usage());
console.log('3) arrastar e soltar OK ->', await usage());

// 4) Remover pelo menu e pelo teclado; ordem volta ao padrão
await menu.locator('[data-pb-act="remove"]').click();
assert.ok(!(await keys()).includes('condition'));
for (const key of await keys()) if (key !== 'dose') { await block(key).focus(); await pg.keyboard.press('Delete'); }
assert.deepEqual(await keys(), ['dose']);
assert.equal(await usage(), 'Tomar 1 comprimido.');
console.log('4) remover OK');

// 5) Frequência: caixa "outro", dias da semana, inválido
await add('frequency');
await menu.locator('[data-pb-input="freq"]').fill('3x');
assert.equal(await usage(), 'Tomar 1 comprimido, 3 vezes ao dia.');
await menu.locator('[data-pb-input="freq"]').fill('abc');
assert.ok(await menu.locator('[data-pb-input="freq"]').evaluate(e => e.classList.contains('bad')));
assert.equal(await usage(), 'Tomar 1 comprimido.', 'texto inválido tira a frequência do texto');
assert.equal((await read()).frequency, null);
await menu.locator('[data-pb-input="freq"]').fill('');
for (const d of ['Seg', 'Qua', 'Sex']) await chip('wday', d).click();
assert.equal(await usage(), 'Tomar 1 comprimido, às segundas, quartas e sextas.');
assert.deepEqual((await read()).frequency, { kind: 'weekdays', value: '1,3,5' });
await chip('freq', 'Se necessário').click();
assert.deepEqual(await onChips(), ['Se necessário']);
await chip('freq', 'Se necessário').click();   // clicar de novo desmarca
assert.equal((await read()).frequency, null);
await chip('freq', '12h').click();
console.log('5) frequência OK ->', await usage());

// 6) Condição, momento e observação
await add('timing'); await chip('timing', 'Em jejum').click();
await add('condition'); await menu.locator('[data-pb-input="cond"]').fill('se crise de enxaqueca');
await add('note'); await menu.locator('[data-pb-input="note"]').fill('não ingerir com leite');
assert.equal(await usage(), 'Tomar 1 comprimido, de 12/12 horas, em jejum, se crise de enxaqueca, não ingerir com leite.');
const p6 = await read();
assert.deepEqual([p6.condition, p6.timing, p6.notes], ['se crise de enxaqueca', 'jejum', ['não ingerir com leite']]);
console.log('6) condição/momento/observação OK ->', await usage());
await shot('2-extras');

// 7) Texto editado à mão não é mais sobrescrito; "Refazer texto" confirma
await pg.fill('#input-med-usage', 'Texto do médico');
await add('duration'); await chip('dur', '5 dias').click();
assert.equal(await usage(), 'Texto do médico');
const r = await pg.evaluate(async () => window.panel.regenerate(async () => false));
assert.equal(r.ok, false); assert.equal(await usage(), 'Texto do médico');
const r2 = await pg.evaluate(async () => window.panel.regenerate(async () => true));
assert.equal(r2.ok, true);
assert.ok((await usage()).startsWith('Tomar 1 comprimido'));
console.log('7) texto manual protegido OK');

// 8) Dose: círculos ao passar o mouse, valores rápidos e Σ
await block('dose').hover();
await pg.waitForSelector('[data-pb-circles] .pb-circle', { state: 'visible' });
assert.deepEqual(await block('dose').locator('.pb-circle').allTextContents(), ['½', '1', '2', 'Σ']);
await shot('3-circulos');
await block('dose').locator('.pb-circle', { hasText: '½' }).click();
assert.ok((await usage()).includes('Tomar 0,5 comprimido'), await usage());
await openSigma();
assert.ok(await menu.locator('[data-pb-sigma-out]').isVisible(), 'Σ abre o editor de fórmula');
console.log('8) círculos e Σ abrem OK');

// 9) Σ: modelo mg/kg com limite, memória de cálculo, aplicar
await menu.locator('[data-pb-act="tpl"][data-v="mgkg_dose"]').click();
assert.ok((await sigmaOut()).includes('Preencha'));
await menu.locator('[data-pb-input="sp:x"]').fill('10');
await menu.locator('[data-pb-input="sp:max"]').fill('500');
const out = await sigmaOut();
assert.ok(out.includes('${min(10*peso, 500)}'), out);
assert.ok(out.includes('10 mg/kg × 68 kg = 680 mg → limite 500 mg'), out);
await shot('4-sigma');
await menu.locator('[data-pb-act="sigma-apply"]').click();
const p9 = await read();
assert.equal(p9.dose.qty, '${min(10*peso, 500)}');
assert.deepEqual(p9.dose.formula_meta, { template: 'mgkg_dose', params: { x: '10', max: '500' } });
assert.equal(p9.dose.unit, 'comprimido', 'unidade já escolhida é mantida');
assert.match(await block('dose').locator('.pb-val').textContent(), /Σ 500/);
console.log('9) Σ modelo OK ->', await usage());

// 9b) mL/kg é o primeiro modelo (e o padrão ao abrir o Σ em uma dose sem fórmula)
await menu.locator('[data-pb-act="sigma"]').click();   // após aplicar, o menu da dose segue aberto; o círculo Σ reabre o editor
assert.equal(await menu.locator('[data-pb-act="tpl"]').first().getAttribute('data-v'), 'mlkg_dose');
assert.equal((await menu.locator('[data-pb-act="tpl"]').first().textContent()).trim(), 'mL/kg por dose');
await menu.locator('[data-pb-act="tpl"][data-v="mlkg_dose"]').click();
await menu.locator('[data-pb-input="sp:x"]').fill('0,5');
await menu.locator('[data-pb-input="sp:max"]').fill('15');
let o9b = await sigmaOut();
assert.ok(o9b.includes('${piso(arredondar(min(0.5*peso, 15)*10, 6))/10}'), o9b);
assert.ok(o9b.includes('0,5 mL/kg × 68 kg = 34 mL → limite 15 mL'), o9b);
await menu.locator('[data-pb-input="sp:max"]').fill('');
await pg.evaluate(() => { window.ctx = { peso: 36.5, anos: 8, meses: 96, hasAge: true }; });
await menu.locator('[data-pb-input="sp:x"]').fill('0,5');
o9b = await sigmaOut();
assert.ok(o9b.includes('0,5 mL/kg × 36,5 kg = 18,25 mL → 18,2 mL (1 casa decimal, arredondado para baixo)'), o9b);
await shot('10-sigma-ml-kg');
await menu.locator('[data-pb-act="sigma-apply"]').click();
assert.equal((await read()).dose.qty, '${piso(arredondar(0.5*peso*10, 6))/10}');
assert.equal((await read()).dose.unit, 'comprimido');
await pg.evaluate(() => { window.ctx = { peso: 68, anos: 42, meses: 504, hasAge: true }; });
console.log('9b) mL/kg primeiro modelo OK');

// 10) Σ sem peso e com doses_dia; reabrir mostra o modelo certo
await pg.evaluate(() => { window.ctx = { peso: 0, anos: 0, meses: 0, hasAge: false }; });
await openSigma();
assert.equal(await menu.locator('[data-pb-input="sp:x"]').inputValue(), '0,5', 'reabre no modelo e valores salvos (mL/kg do passo 9b)');
assert.ok((await sigmaOut()).includes('Informe o peso'));
await pg.evaluate(() => { window.ctx = { peso: 20, anos: 6, meses: 72, hasAge: true }; });
await menu.locator('[data-pb-act="tpl"][data-v="mgkg_dia"]').click();
await menu.locator('[data-pb-input="sp:x"]').fill('30');
assert.ok((await sigmaOut()).includes('30 mg/kg/dia × 20 kg ÷ 2 doses = 300 mg'), await sigmaOut());
await menu.locator('[data-pb-act="sigma-apply"]').click();
assert.equal((await read()).dose.qty, '${30*peso/doses_dia}');
await menu.locator('[data-pb-act="close"]').click();
console.log('10) Σ dose diária OK');

// 11) Fórmula livre e remover fórmula
await openSigma();
await menu.locator('[data-pb-act="tpl"][data-v="livre"]').click();
// fórmula em chips: teto( peso / 4 )
assert.deepEqual(await tokens(), ['30', '×', 'peso', '÷', 'doses_dia'], 'o modelo anterior vira chips ao ir para a fórmula livre');
await menu.locator('[data-pb-act="tk-clear"]').click();
assert.deepEqual(await tokens(), []);
await tk('teto('); await tk('peso'); await tk('/');
await menu.locator('[data-pb-input="tk-num"]').fill('4'); await pg.keyboard.press('Enter');
assert.ok((await sigmaOut()).includes('Falta fechar') || (await menu.textContent()).includes('Falta fechar 1 parêntese'), 'avisa parêntese aberto');
await tk(')');
assert.deepEqual(await tokens(), ['teto(', 'peso', '÷', '4', ')']);
assert.ok((await sigmaOut()).includes('Resultado com 20 kg: 5'), await sigmaOut());
assert.ok((await sigmaOut()).includes('teto(peso / 4)'), await sigmaOut());
// o cursor: clicar numa ficha e inserir no meio; ⌫ apaga a ficha antes do cursor
await menu.locator('[data-pb-act="tk-at"][data-i="1"]').click();   // cursor depois de "peso"
await tk('*'); await menu.locator('[data-pb-input="tk-num"]').fill('2,5'); await pg.keyboard.press('Enter');
assert.deepEqual(await tokens(), ['teto(', 'peso', '×', '2,5', '÷', '4', ')']);
await menu.locator('[data-pb-act="tk-del"]').click(); await menu.locator('[data-pb-act="tk-del"]').click(); await menu.locator('[data-pb-act="tk-del"]').click();
assert.deepEqual(await tokens(), ['teto(', '÷', '4', ')']);
await tk('peso');
assert.deepEqual(await tokens(), ['teto(', 'peso', '÷', '4', ')']);
await shot('6-formula-chips');
await menu.locator('[data-pb-act="sigma-apply"]').click();
assert.equal((await read()).dose.qty, '${teto(peso / 4)}');
await openSigma();
await menu.locator('[data-pb-act="sigma-off"]').click();
assert.equal((await read()).dose.qty, '');
assert.equal((await read()).dose.formula_meta, undefined);
console.log('11) fórmula livre OK');

// 12) Validação visual: dose inválida fica com borda vermelha
await menu.locator('[data-pb-input="qty"]').fill('-1');
assert.ok(await block('dose').evaluate(e => e.classList.contains('pb-invalid')));
await menu.locator('[data-pb-input="qty"]').fill('2');
assert.ok(!(await block('dose').evaluate(e => e.classList.contains('pb-invalid'))));
console.log('12) validação visual OK');

// 13) fill / clear / read (item antigo sem order e item com ordem própria)
await pg.evaluate(() => window.panel.fill({ dose: { qty: '2', unit: 'cápsula' }, route: 'oral', frequency: { kind: 'daily', value: '2' }, duration: { unit: 'dias', value: '5' } }, { syncedText: '' }));
assert.deepEqual(await keys(), ['dose', 'route', 'frequency', 'duration']);
await pg.evaluate(() => window.panel.fill({ dose: { qty: '1', unit: 'comprimido' }, frequency: { kind: 'interval', value: '8' }, condition: 'dor', notes: ['a', 'b'], order: ['dose', 'note:1', 'frequency', 'condition', 'note:0'] }));
assert.deepEqual(await keys(), ['dose', 'note:1', 'frequency', 'condition', 'note:0']);
const p13 = await read();   // ao ler, as observações são renumeradas na ordem em que aparecem
assert.deepEqual([p13.order, p13.notes], [['dose', 'note:0', 'frequency', 'condition', 'note:1'], ['b', 'a']]);
await pg.evaluate(() => window.panel.clear());
assert.deepEqual(await keys(), []);
assert.equal(await read(), null);
assert.ok(await box.evaluate(e => getComputedStyle(e, '::before').content !== 'none'), 'caixa vazia mostra a dica');
console.log('13) fill/clear/read OK');

// 14) Somente leitura
await pg.evaluate(() => window.panel.fill({ dose: { qty: '1', unit: 'comprimido' } }));
await pg.evaluate(() => window.panel.setReadOnly(true));
await pg.evaluate(() => document.querySelector('[data-pb-add="route"]').click());
assert.deepEqual(await keys(), ['dose'], 'somente leitura não adiciona blocos');
await pg.evaluate(() => window.panel.setReadOnly(false));
console.log('14) somente leitura OK');

// 15) Matriz da unidade do Total continua funcionando
await pg.fill('#input-med-usage', ''); await pg.fill('#input-med-qty', '');
await pg.click('[data-pos-picker="total"]');
assert.ok(await pg.locator('[data-pos-matrix="total"]').isVisible());
await pg.locator('[data-pos-option="total"]').first().click();
assert.ok(!(await pg.locator('[data-pos-matrix="total"]').isVisible()));
assert.notEqual(await pg.locator('[data-pos-picker="total"] [data-pos-picker-label]').textContent(), 'unidade');
await pg.evaluate(() => { document.getElementById('input-med-unit').value = ''; });
assert.equal(await pg.locator('[data-pos-picker="total"] [data-pos-picker-label]').textContent(), 'unidade');
console.log('15) unidade do Total OK');

// 17) Observação na posição do bloco: mover o bloco muda o lugar do texto (caso real: "+ 10ml AD" logo após a dose)
await pg.evaluate(() => window.panel.fill({ dose: { qty: '12,8', unit: 'mL' }, route: 'intravenosa', frequency: { kind: 'interval', value: '24' }, duration: { unit: 'dias', value: '7' }, notes: ['+ 10ml AD', 'ao deitar'] }));
await pg.fill('#input-med-usage', '');
await block('note:0').click();   // abre o menu da observação (padrão de item antigo: frase separada)
assert.deepEqual(await onChips(), ['Frase separada no fim']);
await chip('nmode', 'Na posição do bloco').click();
assert.equal(await usage(), 'Administrar 12,8 mL por via intravenosa, de 24/24 horas, por 7 dias + 10ml AD. Ao deitar.');
await block('note:0').focus();
for (let i = 0; i < 3; i++) await pg.keyboard.press('ArrowLeft');
assert.deepEqual(await keys(), ['dose', 'note:0', 'route', 'frequency', 'duration', 'note:1']);
assert.equal(await usage(), 'Administrar 12,8 mL + 10ml AD, por via intravenosa, de 24/24 horas, por 7 dias. Ao deitar.');
await block('note:1').click();
await chip('nmode', 'Na posição do bloco').click();
assert.equal(await usage(), 'Administrar 12,8 mL + 10ml AD, por via intravenosa, de 24/24 horas, por 7 dias, ao deitar.');
await block('note:1').focus(); for (let i = 0; i < 3; i++) await pg.keyboard.press('ArrowLeft');
assert.equal(await usage(), 'Administrar 12,8 mL + 10ml AD, ao deitar, por via intravenosa, de 24/24 horas, por 7 dias.');
const p17 = await read();
assert.deepEqual([p17.notes, p17.note_modes], [['+ 10ml AD', 'ao deitar'], ['inline', 'inline']]);
assert.equal(await block('note:1').locator('.pb-tag').textContent(), 'Observação');
await shot('7-observacoes-na-posicao');
console.log('17) observação na posição do bloco OK ->', await usage());

// 18) "N vezes" (1× a 5×) por dia, semana ou mês (o bloco A cada entra depois de Durante, então a frase segue essa ordem)
await pg.evaluate(() => window.panel.fill({ dose: { qty: '1', unit: 'comprimido' }, duration: { unit: 'dias', value: '30' } }));
await pg.fill('#input-med-usage', ''); await pg.fill('#input-med-qty', ''); await pg.evaluate(() => { document.getElementById('input-med-unit').value = ''; });
await add('frequency');
assert.deepEqual(await menu.locator('[data-pb-act="times"]').allTextContents(), ['1×', '2×', '3×', '4×', '5×']);
assert.deepEqual(await menu.locator('[data-pb-act="tperiod"]').allTextContents(), ['ao dia', 'por semana', 'ao mês']);
assert.deepEqual(await onChips(), [], 'sem frequência, nenhum botão aparece marcado');
await chip('times', '3×').click();
assert.equal(await usage(), 'Tomar 1 comprimido, por 30 dias, 3 vezes ao dia.');
assert.equal(await total(), '90|comprimido');
assert.deepEqual(await onChips(), ['3×', 'ao dia']);
await chip('tperiod', 'por semana').click();            // troca só o período, mantém o 3
assert.equal(await usage(), 'Tomar 1 comprimido, por 30 dias, 3 vezes por semana.');
assert.deepEqual((await read()).frequency, { kind: 'weekly', value: '3' });
await chip('tperiod', 'ao mês').click();
assert.equal(await usage(), 'Tomar 1 comprimido, por 30 dias, 3 vezes ao mês.');
assert.equal(await total(), '3|comprimido', 'total de 3 por mês em 30 dias');
await chip('times', '5×').click();
assert.deepEqual((await read()).frequency, { kind: 'monthly', value: '5' });
assert.equal(await block('frequency').locator('.pb-val').textContent(), '5 vezes ao mês');
await chip('times', '5×').click();                         // clicar de novo desmarca
assert.equal((await read()).frequency, null);
await chip('tperiod', 'por semana').click();            // sem frequência: só guarda o período para o próximo 1×..5×
await chip('times', '2×').click();
assert.deepEqual((await read()).frequency, { kind: 'weekly', value: '2' });
await chip('tperiod', 'ao dia').click(); await chip('times', '1×').click();
assert.equal(await usage(), 'Tomar 1 comprimido, por 30 dias, 1 vez ao dia.');
await shot('8-vezes-por-periodo');
console.log('18) N vezes por dia/semana/mês OK ->', await usage());

// 19) Números personalizados: "Vezes [  ] por período" e "a cada [  ] dias"
await pg.evaluate(() => window.panel.fill({ dose: { qty: '1', unit: 'comprimido' }, frequency: { kind: 'daily', value: '1' }, duration: { unit: 'dias', value: '30' } }));
await pg.fill('#input-med-usage', ''); await pg.fill('#input-med-qty', ''); await pg.evaluate(() => { document.getElementById('input-med-unit').value = ''; });
await block('frequency').click();
const times = menu.locator('[data-pb-input="times"]'), days = menu.locator('[data-pb-input="days"]');
await times.fill('7');
assert.deepEqual((await read()).frequency, { kind: 'daily', value: '7' });
assert.equal(await usage(), 'Tomar 1 comprimido, 7 vezes ao dia, por 30 dias.');
await chip('tperiod', 'por semana').click();                    // troca o período e mantém o 7 (aparece na caixa)
assert.deepEqual((await read()).frequency, { kind: 'weekly', value: '7' });
assert.equal(await times.inputValue(), '7');
await times.fill('8');                                           // acima do limite da semana
assert.ok(await times.evaluate(e => e.classList.contains('bad')));
assert.equal((await read()).frequency, null);
await chip('tperiod', 'ao mês').click();
await times.fill('12');
assert.equal(await usage(), 'Tomar 1 comprimido, 12 vezes ao mês, por 30 dias.');
await times.fill('abc');
assert.ok(await times.evaluate(e => e.classList.contains('bad')));
await chip('times', '4×').click();                               // botão limpa a caixa personalizada
assert.equal(await times.inputValue(), '');
assert.deepEqual((await read()).frequency, { kind: 'monthly', value: '4' });
// a cada N dias
await days.fill('10');
assert.deepEqual((await read()).frequency, { kind: 'days', value: '10' });
assert.equal(await usage(), 'Tomar 1 comprimido, a cada 10 dias, por 30 dias.');
assert.equal(await total(), '3|comprimido');
assert.equal(await block('frequency').locator('.pb-val').textContent(), 'a cada 10 dias');
await days.fill('1');
assert.deepEqual((await read()).frequency, { kind: 'daily', value: '1' });
await days.fill('61');
assert.ok(await days.evaluate(e => e.classList.contains('bad')));
assert.equal((await read()).frequency, null);
await chip('freq', 'A cada 3 dias').click();                     // chip: caixa de dias fica vazia
assert.equal(await days.inputValue(), '');
assert.deepEqual(await onChips(), ['A cada 3 dias']);
await days.fill('15');
await block('frequency').click(); await block('frequency').click();   // fecha e reabre o menu: a caixa mostra o valor atual
assert.equal(await menu.locator('[data-pb-input="days"]').inputValue(), '15');
await shot('9-numeros-personalizados');
console.log('19) números personalizados OK ->', await usage());

// 20) Sugestão de via e unidade pelo medicamento escolhido (★): marca, oferece "Usar", não preenche sozinha
await pg.evaluate(() => window.panel.clear());
await pg.fill('#input-med-usage', '');
await pg.evaluate(() => window.panel.setSuggestions({ routes: ['topica'], unit: 'aplicação', label: 'pomada' }));
assert.equal(await read(), null, 'sugerir não preenche nada');
assert.ok(await pg.locator('[data-pb-add="route"]').evaluate(e => e.classList.contains('pb-has-sugg')), 'paleta destaca Via');
assert.ok(await pg.locator('[data-pb-add="dose"]').evaluate(e => e.classList.contains('pb-has-sugg')), 'paleta destaca Dose');
await add('dose');
assert.ok((await menu.locator('[data-pb-sugg-hint="unit"]').textContent()).includes('Sugerido para pomada'));
assert.ok(await chip('unit', 'aplicação').evaluate(e => e.classList.contains('pb-sugg')), 'unidade sugerida marcada');
assert.ok(!(await chip('unit', 'comprimido').evaluate(e => e.classList.contains('pb-sugg'))));
assert.equal((await read())?.dose?.unit ?? null, null, 'ainda não confirmada');
await menu.locator('[data-pb-sugg-hint="unit"] [data-pb-act="unit"]').click();      // "Usar aplicação"
assert.equal((await read()).dose.unit, 'aplicação');
assert.ok((await menu.locator('[data-pb-sugg-hint="unit"]').textContent()).includes('já escolhido'));
assert.ok(!(await pg.locator('[data-pb-add="dose"]').evaluate(e => e.classList.contains('pb-has-sugg'))), 'dose confirmada: paleta sem ★');
await add('route');
assert.ok(await chip('route', 'Tópica').evaluate(e => e.classList.contains('pb-sugg')));
await menu.locator('[data-pb-sugg-hint="route"] [data-pb-act="route"]').click();
assert.equal((await read()).route, 'topica');
// várias vias possíveis (injetável): todas marcadas, sem botão "Usar"
await pg.evaluate(() => window.panel.setSuggestions({ routes: ['intravenosa', 'intramuscular', 'subcutanea'], unit: 'ampola', label: 'injetável' }));
await block('route').click(); await block('route').click();
assert.ok((await menu.locator('[data-pb-sugg-hint="route"]').textContent()).includes('Escolha a sua indicação'));
assert.equal(await menu.locator('[data-pb-sugg-hint="route"] [data-pb-act]').count(), 0);
assert.equal(await menu.locator('.pb-chip.pb-sugg').count(), 3);
await shot('11-sugestoes');
await pg.evaluate(() => window.panel.setSuggestions(null));
assert.equal(await menu.locator('.pb-chip.pb-sugg').count(), 0, 'limpar a sugestão remove as marcas');
console.log('20) sugestões de via/unidade OK');

// 21) Mais vias (sondas, inalatória oral/nasal, retal) e via "Outra" com o texto exatamente como digitado
await pg.evaluate(() => window.panel.setSuggestions(null));
await pg.evaluate(() => window.panel.fill({ dose: { qty: '10', unit: 'mL' }, frequency: { kind: 'daily', value: '2' } }));
await pg.fill('#input-med-usage', '');
await add('route');
const routeLabels = await menu.locator('[data-pb-act="route"]').allTextContents();
for (const l of ['Sonda nasogástrica (SNG)', 'Sonda nasoentérica (SNE)', 'Inalatória oral', 'Inalatória nasal', 'Retal']) assert.ok(routeLabels.includes(l), l);
await chip('route', 'Sonda nasogástrica (SNG)').click();
assert.equal(await usage(), 'Administrar 10 mL, 2 vezes ao dia, por sonda nasogástrica.');
await menu.locator('[data-pb-input="route"]').fill('por gastrostomia');
assert.deepEqual(await onChips(), []);
assert.equal(await usage(), 'Usar 10 mL, 2 vezes ao dia, por gastrostomia.');
assert.equal(await block('route').locator('.pb-val').textContent(), 'por gastrostomia');
await chip('route', 'Retal').click();                                    // botão limpa a caixa "Outra"
assert.equal(await menu.locator('[data-pb-input="route"]').inputValue(), '');
assert.equal((await read()).route, 'retal');
await menu.locator('[data-pb-input="route"]').fill('x'.repeat(80));
assert.equal((await read()).route.length, 80);
await shot('13-vias-outra');
console.log('21) mais vias e via "Outra" OK');

// 22) Σ do Total: cálculo automático, conta à mostra, "Ajustar fórmula" com chips e desfazer
const sigmaPanel = pg.locator('#total-sigma-panel');
const resetTotal = async () => { await pg.fill('#input-med-qty', ''); await pg.evaluate(() => { document.getElementById('input-med-unit').value = ''; }); await pg.fill('#input-med-usage', ''); };
assert.ok(!(await sigmaPanel.isVisible()), 'painel do Σ começa escondido');
await pg.evaluate(() => window.panel.clear()); await resetTotal();
await pg.click('#btn-total-sigma');
assert.ok((await sigmaPanel.textContent()).includes('Monte a posologia em blocos'), 'sem posologia: explica o que falta');
assert.equal(await total(), '|');
// comprimidos: dose × doses
await pg.evaluate(() => window.panel.fill({ dose: { qty: '1', unit: 'comprimido' }, frequency: { kind: 'interval', value: '8' }, duration: { unit: 'dias', value: '7' } }));
await resetTotal();
await pg.click('#btn-total-sigma');
assert.equal(await total(), '21|comprimido');
assert.ok((await sigmaPanel.textContent()).includes('1 comprimido × 21 doses = 21 comprimidos'));
assert.ok(await sigmaPanel.locator('[data-ts-act="undo"]').isVisible());
await sigmaPanel.locator('[data-ts-act="undo"]').click();
assert.equal(await total(), '|', 'desfazer restaura o total anterior');
// líquido com o volume do frasco no catálogo
await pg.evaluate(() => { window.display = { volume: '150 mL', packaging: 'Caixa|Frasco', form: 'Pó para Suspensão Oral', presentation: '' }; });
await pg.evaluate(() => window.panel.fill({ dose: { qty: '5', unit: 'mL' }, frequency: { kind: 'interval', value: '8' }, duration: { unit: 'dias', value: '7' } }));
await resetTotal();
await pg.click('#btn-total-sigma');
assert.equal(await total(), '1|frasco');
assert.ok((await sigmaPanel.textContent()).includes('105 mL ÷ 150 mL por frasco = 0,7 → 1 frasco'));
// Ajustar fórmula: chips, variáveis com o valor de agora, resultado ao vivo
await sigmaPanel.locator('[data-ts-act="adjust"]').click();
const fcTokens = () => pg.$$eval('#total-sigma-panel [data-fc-tokens] .fc-tk', els => els.map(e => e.textContent));
assert.deepEqual(await fcTokens(), ['teto(', 'dose', '×', 'doses_total', '÷', 'volume_embalagem', ')']);
assert.ok((await sigmaPanel.locator('[data-ts-prev]').textContent()).includes('Resultado: 1'));
assert.ok((await sigmaPanel.locator('[data-fc-add="volume_embalagem"]').getAttribute('title')).includes('agora: 150'));
await sigmaPanel.locator('[data-fc-act="clear"]').click();
for (const v of ['teto(', 'dose', '*', 'doses_total', ')']) await sigmaPanel.locator(`[data-fc-add="${v}"]`).click();
assert.ok((await sigmaPanel.locator('[data-ts-prev]').textContent()).includes('Resultado: 105'));
await shot('14-total-sigma');
await sigmaPanel.locator('[data-ts-act="apply"]').click();
assert.equal(await pg.inputValue('#input-med-qty'), '105');
assert.ok((await sigmaPanel.textContent()).includes('teto(dose * doses_total) = 105'));
await sigmaPanel.locator('[data-ts-act="undo"]').click();
assert.equal(await total(), '|', 'desfazer volta ao total de antes do Σ (vazio)');
// sem volume da embalagem: a variável fica riscada/indisponível e a fórmula avisa
await pg.evaluate(() => { window.display = null; });
await pg.click('#btn-total-sigma');
assert.ok((await sigmaPanel.textContent()).includes('O catálogo não informa o tamanho da embalagem'));
await sigmaPanel.locator('[data-ts-act="adjust"]').click();
assert.ok(await sigmaPanel.locator('[data-fc-add="volume_embalagem"]').isDisabled());
// gotas: não calcula sozinho, mas permite ajustar
await pg.evaluate(() => window.panel.fill({ dose: { qty: '10', unit: 'gota' }, frequency: { kind: 'daily', value: '3' }, duration: { unit: 'dias', value: '5' } }));
await resetTotal();
await pg.click('#btn-total-sigma');
assert.equal(await total(), '|');
assert.ok((await sigmaPanel.textContent()).includes('Ajustar fórmula'));
await sigmaPanel.locator('[data-ts-act="close"]').click();
assert.ok(!(await sigmaPanel.isVisible()));
console.log('22) Σ do Total OK');

// 16) Cores distintas por tipo de bloco
await pg.evaluate(() => window.panel.fill({ dose: { qty: '1', unit: 'comprimido' }, route: 'oral', frequency: { kind: 'interval', value: '8' }, duration: { unit: 'dias', value: '7' }, condition: 'dor', timing: 'jejum', notes: ['x'] }));
const colors = await pg.$$eval('[data-pb-key]', els => els.map(e => getComputedStyle(e).backgroundColor));
assert.equal(new Set(colors).size, 7, 'cada tipo de bloco tem uma cor própria: ' + colors.join(' '));
await shot('5-cores');
console.log('16) cores distintas OK');

assert.deepEqual(errors, [], 'sem erros no console/rede: ' + errors.join(' | '));
await browser.close(); srv.close();
console.log('\nTodos os testes de navegador passaram.');
