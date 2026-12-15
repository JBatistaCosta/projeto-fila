// Teste de navegador da aba Resultados (resultados laboratoriais). Banco em memória, sem rede. Como rodar: ver posologyBlocks.e2e.mjs
// Firebase é trocado por um banco em memória (sem rede). Como rodar: ver posologyBlocks.e2e.mjs
// (PW_CHROMIUM=... node tests/browser/prescricaoMedico.e2e.mjs).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json' };
const PORT = 8772;

const FIRESTORE = `
const db = (globalThis.__fs ||= new Map());
let n = 0;
const noop = () => ({});
export const getFirestore = noop;
export const serverTimestamp = () => ({ __ts: true });
export const collection = (_d, ...seg) => ({ kind: 'col', path: seg.join('/') });
export const doc = (a, ...seg) => (a.kind === 'col' ? { kind: 'doc', path: a.path + '/' + (seg[0] || 'auto' + (++n)) } : { kind: 'doc', path: seg.join('/') });
const snap = (path) => ({ id: path.split('/').pop(), ref: { kind: 'doc', path }, exists: () => db.has(path), data: () => ({ ...db.get(path) }) });
export const getDoc = async (r) => snap(r.path);
export const setDoc = async (r, data, o) => { db.set(r.path, o && o.merge ? { ...(db.get(r.path) || {}), ...data } : { ...data }); };
export const addDoc = async (c, data) => { const p = c.path + '/auto' + (++n); db.set(p, { ...data }); return { id: p.split('/').pop(), path: p }; };
export const deleteDoc = async (r) => { db.delete(r.path); };
export const where = (f, op, v) => ({ k: 'where', f, op, v });
export const orderBy = (f, d) => ({ k: 'order', f, d });
export const limit = (v) => ({ k: 'limit', v });
export const query = (c, ...cons) => ({ kind: 'q', col: c, cons });
export const getDocs = async (q) => {
  const col = q.kind === 'q' ? q.col : q; const cons = q.kind === 'q' ? q.cons : [];
  let rows = [...db.keys()].filter(p => p.startsWith(col.path + '/') && !p.slice(col.path.length + 1).includes('/')).map(snap);
  for (const c of cons) if (c.k === 'where') rows = rows.filter(r => { const x = r.data()[c.f]; return c.op === '>=' ? x >= c.v : c.op === '<' ? x < c.v : c.op === 'array-contains' ? (x || []).includes(c.v) : c.op === 'array-contains-any' ? (x || []).some(k => c.v.includes(k)) : x === c.v; });
  const o = cons.find(c => c.k === 'order'); if (o) rows.sort((a, b) => (a.data()[o.f] - b.data()[o.f]) * (o.d === 'desc' ? -1 : 1));
  const l = cons.find(c => c.k === 'limit'); if (l) rows = rows.slice(0, l.v);
  return { docs: rows, empty: !rows.length, size: rows.length, forEach: (f) => rows.forEach(f) };
};
export const writeBatch = () => { const ops = []; return { delete: (r) => ops.push(() => db.delete(r.path)), set: (r, data, o) => ops.push(() => db.set(r.path, o && o.merge ? { ...(db.get(r.path) || {}), ...data } : { ...data })), commit: async () => ops.forEach(f => f()) }; };
export const Timestamp = { now: () => ({}), fromDate: () => ({}) };
export const [addDocX, arrayRemove, arrayUnion, collectionGroup, deleteField, endAt, endBefore, getCountFromServer, increment, limitToLast, onSnapshot, runTransaction, startAfter, startAt, updateDoc] = Array(15).fill(noop);
`;
const AUTH = `
export const getAuth = () => ({});
export const onAuthStateChanged = (_a, cb) => { setTimeout(() => cb({ uid: 'u1', displayName: 'Dr. Teste', email: 't@exemplo.com' }), 0); return () => {}; };
export const signOut = async () => {};
export const [GoogleAuthProvider, browserLocalPersistence, confirmPasswordReset, createUserWithEmailAndPassword, deleteUser, sendPasswordResetEmail, setPersistence, signInAnonymously, signInWithCustomToken, signInWithEmailAndPassword, signInWithPopup, updatePassword, verifyPasswordResetCode] = Array(13).fill(() => ({}));
`;
const STUBS = {
  'firebase-firestore': FIRESTORE,
  'firebase-auth': AUTH,
  'firebase-app': 'export const initializeApp = () => ({});',
  'firebase-storage': `
const st = (globalThis.__st ||= new Map());
export const getStorage = () => ({});
export const ref = (_s, path) => ({ path });
export const uploadBytes = async (r, blob) => { st.set(r.path, blob); return { ref: r }; };
export const getDownloadURL = async (r) => 'https://stub.local/' + r.path;
export const deleteObject = async (r) => { st.delete(r.path); };
export const uploadString = async () => ({});
`,
  'firebase-functions': 'export const getFunctions = () => ({}); export const httpsCallable = () => async () => ({ data: {} });',
};

const srv = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('nf'); }
  res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(PORT, r));
const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
const pg = await ctx.newPage();
await pg.route('https://www.gstatic.com/firebasejs/**', (route) => {
  const nome = route.request().url().match(/(firebase-[a-z]+)\.js/)[1];
  route.fulfill({ contentType: 'text/javascript', body: STUBS[nome] || '' });
});
// mathjs (fórmulas da posologia) vem de CDN: aqui entra um substituto mínimo, que não calcula nada
await pg.route(/mathjs/, (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const create = () => ({ evaluate: () => 0, import() {}, parse: () => ({ compile: () => ({ evaluate: () => 0 }) }) }); export const all = {};' }));
await pg.route(/^https:\/\/(cdn\.jsdelivr\.net\/npm\/(?!mathjs)|cdnjs\.cloudflare\.com|fonts\.)/, (route) => route.abort());
// SweetAlert2 (avisos de erro) também vem de CDN: substituto que só registra a chamada
await pg.route(/sweetalert2/, (route) => route.fulfill({ contentType: 'text/javascript', body: `window.Swal = { fire: async (o) => { (window.__swal ||= []).push(o); if (!o.showCancelButton) return { isConfirmed: true }; return { isConfirmed: await window.__swalDecide((o.title || '') + ' | ' + String(o.html || o.text || '').replace(/<[^>]+>/g, '')), value: window.__swalValor }; } };` }));
// Quill (editor do atestado) também vem de CDN: substituto mínimo, só com o que o editor usa
await pg.route(/quill\.js/, (route) => route.fulfill({ contentType: 'text/javascript', body: `window.Quill = class { constructor(el) { this.root = document.createElement('div'); el.appendChild(this.root); }
  on() {} getText() { return this.root.textContent + '\\n'; } setText(t) { this.root.textContent = t; } insertText(i, t) { this.root.textContent += t; } getSelection() { return null; } getModule() { return {}; } focus() {}
  static import() { throw new Error('sem parchment'); } static register() {} };` }));
const errors = []; pg.on('pageerror', e => errors.push(e.message));
if (process.env.DEBUG_E2E) pg.on('console', m => console.log('[nav]', m.text()));
globalThis.__recusar = 0; globalThis.__perguntou = 0;   // o teste pode pedir para recusar a próxima pergunta do navegador
pg.on('dialog', d => { globalThis.__perguntou++; if (globalThis.__recusar > 0) { globalThis.__recusar--; return d.dismiss(); } return d.accept(); });
globalThis.__ultimaPergunta = ''; globalThis.__responder = null;   // as perguntas agora são do SweetAlert2: o teste decide a resposta aqui
await pg.exposeFunction('__swalDecide', (msg) => { globalThis.__ultimaPergunta = msg; globalThis.__perguntou++; if (globalThis.__responder) return globalThis.__responder(msg); if (globalThis.__recusar > 0) { globalThis.__recusar--; return false; } return true; });
pg.setDefaultTimeout(6000);
let n = 0; const step = (t) => console.log(`ok ${++n} - ${t}`);
const aba = (nome) => pg.locator('button.aba', { hasText: nome }).click();
const fs_ = (p) => pg.evaluate((p) => [...globalThis.__fs.keys()].filter(k => k.startsWith(p)), p);

await pg.goto(`http://localhost:${PORT}/prescricao.html`);
await pg.locator('nav.abas').waitFor();
assert.ok((await pg.locator('button.aba').allTextContents()).includes('Resultados'));
step('aba Resultados existe');

// cadastra um paciente pela aba Pacientes
await aba('Pacientes'); await pg.click('#btn-novo-pac');
await pg.fill('#pc-name', 'Ana Souza'); await pg.fill('#pc-birth', '1985-03-20'); await pg.selectOption('#pc-gender', 'Feminino');
await pg.click('#btn-salvar-pac'); await pg.locator('#btn-resultados-pac').waitFor();
step('ficha do paciente tem o botão "Resultados de exames"');

// pela ficha: abre a aba já com o paciente
await pg.click('#btn-resultados-pac');
await pg.locator('#btn-res-nova').waitFor();
assert.equal(await pg.inputValue('#res-paciente'), 'Ana Souza');
assert.match(await pg.textContent('body'), /Nenhuma coleta registrada/);
step('abre a aba Resultados com o paciente escolhido');

// nova coleta: painel + exame por busca + qualitativo
await pg.click('#btn-res-nova');
await pg.locator('#res-data').waitFor({ state: 'attached' });
await pg.screenshot({ path: process.env.CAPTURA3 || '/tmp/resultados-form-vazio.png', fullPage: true });
await pg.evaluate(() => { const d = document.getElementById('res-data'); d.value = '2026-12-09'; d.dispatchEvent(new Event('change', { bubbles: true })); });
await pg.click('[data-res-painel="tireoide"]');
await pg.fill('[data-res-i="0"][data-res-f="valorTxt"]', 'abc2,84x');
assert.equal(await pg.inputValue('[data-res-i="0"][data-res-f="valorTxt"]'), '2,84');   // só aceita número
await pg.fill('[data-res-i="1"][data-res-f="valorTxt"]', '1,15');
await pg.fill('#res-busca', 'hb');
await pg.press('#res-busca', 'Enter');
await pg.fill('[data-res-i="2"][data-res-f="valorTxt"]', '13,5');
await pg.locator('summary', { hasText: 'referência do laboratório' }).last().click();
await pg.fill('[data-res-i="2"][data-res-f="refMin"]', '12'); await pg.fill('[data-res-i="2"][data-res-f="refMax"]', '16');
await pg.fill('#res-busca', 'hiv'); await pg.press('#res-busca', 'Enter');
await pg.focus('[data-res-i="0"][data-res-f="valorTxt"]'); await pg.keyboard.press('Enter');
assert.equal(await pg.evaluate(() => document.activeElement.dataset.resI + document.activeElement.dataset.resF), '1valorTxt');   // Enter desce para o exame de baixo
await pg.click('[data-res-resp="3"][data-v="Não reagente"]');   // resposta por clique
assert.equal(await pg.inputValue('[data-res-i="3"][data-res-f="valorTxt"]'), 'Não reagente');
await pg.fill('#res-busca', 'fan'); await pg.press('#res-busca', 'Enter');
await pg.click('[data-res-tit="4"][data-v="1/160"]');
await pg.click('[data-res-pad="4"][data-v="nuclear pontilhado fino"]');
assert.equal(await pg.inputValue('[data-res-i="4"][data-res-f="valorTxt"]'), 'Reagente 1/160, padrão nuclear pontilhado fino');
await pg.fill('#res-comp-4', 'células em mitose coradas');
await pg.fill('#res-busca', 'sangue oculto');
await pg.click('[data-res-tuss="40303136"]');   // exame do TUSS fora do catálogo de Resultados entra como livre com o código
await pg.fill('[data-res-i="5"][data-res-f="valorTxt"]', 'negativo');
assert.ok(await pg.locator('text=TUSS 40303136').count());
await pg.screenshot({ path: process.env.CAPTURA4 || '/tmp/resultados-form.png', fullPage: true });
await pg.click('#btn-res-salvar');
await pg.locator('table.tab-res').waitFor();
let docs = await fs_('user_profiles/u1/pacientes/');
assert.equal(docs.filter(k => k.includes('/coletas/')).length, 1);
const col = await pg.evaluate(() => [...globalThis.__fs.entries()].find(([k]) => k.includes('/coletas/'))[1]);
assert.equal(col.data, '2026-12-09'); assert.equal(col.itens.length, 6);
assert.deepEqual(col.itens.map(i => i.exameId), ['tsh', 't4l', 'hb', 'hiv', 'fan', '']);
assert.equal(col.itens[3].texto, 'Não reagente');
assert.equal(col.itens[5].tuss, '40303136');
assert.equal(col.itens[4].complemento, 'células em mitose coradas');
assert.equal(col.itens[2].valor, 13.5); assert.equal(col.itens[2].refFonte, 'laboratorio');
step('coleta salva com painel, busca por sigla, referência do laboratório e qualitativo');

// segunda coleta com Hb baixa
await pg.click('#btn-res-nova');
await pg.evaluate(() => { const d = document.getElementById('res-data'); d.value = '2026-12-11'; d.dispatchEvent(new Event('change', { bubbles: true })); });
await pg.fill('#res-busca', 'hb'); await pg.press('#res-busca', 'Enter');
await pg.fill('[data-res-i="0"][data-res-f="valorTxt"]', '10,8');
await pg.locator('summary', { hasText: 'referência do laboratório' }).first().click();
await pg.fill('[data-res-i="0"][data-res-f="refMin"]', '12'); await pg.fill('[data-res-i="0"][data-res-f="refMax"]', '16');
await pg.click('#btn-res-salvar');
await pg.locator('table.tab-res').waitFor();
const cabecas = await pg.locator('table.tab-res thead th').allTextContents();
assert.deepEqual(cabecas.slice(2).map((t) => t.slice(0, 10)), ['09/12/2026', '11/12/2026']);
assert.ok(await pg.locator('#res-nasc').count() === 1, 'campo de nascimento na aba');
console.log('idade na coleta:', JSON.stringify(cabecas[3]), '| hoje:', await pg.locator('#res-nasc-idade').textContent());
const linhaHb = pg.locator('table.tab-res tbody tr', { hasText: 'Hemoglobina' });
assert.match(await linhaHb.textContent(), /13,5.*10,8 ↓/);
assert.match(await linhaHb.locator('td').last().getAttribute('title'), /abaixo da referência/);
step('tabela com uma coluna por data e alerta informativo ↓ com texto');

// gráfico
await pg.click('[data-res-grafico="hb||g/dL"]');
await pg.locator('svg[aria-label*="Hemoglobina"]').waitFor();
step('gráfico da evolução aparece');
await pg.screenshot({ path: process.env.CAPTURA || '/tmp/resultados-tabela.png', fullPage: true });

// editar, copiar texto, data futura recusada
await pg.locator('[data-res-editar]').first().click();
await pg.evaluate(() => { const d = document.getElementById('res-data'); d.value = '2099-01-01'; d.dispatchEvent(new Event('change', { bubbles: true })); });
await pg.click('#btn-res-salvar');
await pg.waitForTimeout(200);
assert.ok(await pg.locator('#btn-res-salvar').count());   // continua no formulário
step('data futura não salva');
await pg.click('#btn-res-cancelar');
await pg.locator('table.tab-res').waitFor();

// barra de digitação rápida: texto vira cartões
await pg.click('#btn-res-nova');
assert.equal(await pg.locator('#btn-res-ditar').count(), 1, 'botão Ditar na barra');
assert.equal(await pg.locator('#btn-res-ditar-valor').count(), 1, 'botão Ditar valor por valor');
assert.equal(await pg.locator('#btn-calib-convite').count(), 1, 'convite de calibração na primeira vez');
await pg.locator('summary', { hasText: 'Ajustes do ditado' }).click();
await pg.locator('summary', { hasText: 'Calibrar o ditado' }).click();
assert.equal(await pg.locator('#btn-calib-ini').count(), 1, 'calibração: botão Começar');
await pg.click('#btn-calib-ini');
assert.ok((await pg.locator('#res-calib').textContent()).includes('Frase 1 de 6'), 'calibração: frase 1 de 6');
for (let i = 0; i < 6; i++) await pg.click('#btn-calib-pular');
assert.ok((await pg.locator('#res-calib').textContent()).includes('pulou todas'), 'calibração: pulou tudo, sem resultado');
assert.equal(await pg.locator('#btn-calib-baixar').count(), 0, 'calibração: sem arquivo quando nada foi feito');
await pg.locator('summary', { hasText: 'Apelidos do ditado' }).click();
await pg.fill('#apl-fala', 'tireoide'); await pg.fill('#apl-escrito', 'tsh t4 livre'); await pg.click('#btn-apl-add');
assert.ok((await pg.locator('details', { hasText: 'Apelidos do ditado' }).first().textContent()).includes('tireoide'), 'apelido listado');
assert.equal(await pg.evaluate(() => JSON.parse(localStorage.getItem('res_apelidos_voz'))[0].escrito), 'tsh t4 livre');
await pg.locator('summary', { hasText: 'Apelidos do ditado' }).click();
await pg.click('[data-apl-del]');
assert.equal(await pg.evaluate(() => JSON.parse(localStorage.getItem('res_apelidos_voz')).length), 0, 'apelido removido');
await pg.locator('#res-barra').fill('(06/12/2026): hb 11,0 tsh 3,1 pcr 29,5 mg/dl ttpa 28 seg inr 1,1');
await pg.press('#res-barra', 'Enter');
await pg.waitForTimeout(150);
assert.equal(await pg.inputValue('#res-data'), '2026-12-06');   // data única do texto vira a data do formulário
const nomes = await pg.locator('#res-itens b').allTextContents();
assert.deepEqual(nomes.map(x => x.trim()), ['Hemoglobina', 'TSH', 'Proteína C reativa (PCR)', 'TTPA', 'INR']);
assert.equal(await pg.inputValue('[data-res-i="2"][data-res-f="unidade"]'), 'mg/dL');
assert.equal(await pg.inputValue('[data-res-i="3"][data-res-f="unidade"]'), 'seg');
assert.ok(await pg.locator('text=unidade sugerida').count());
assert.match(await pg.textContent('#res-barra-aviso'), /Prévia do que foi lido \(5\)/);
await pg.screenshot({ path: process.env.CAPTURA5 || '/tmp/resultados-barra.png', fullPage: true });
await pg.click('#btn-res-salvar');
await pg.locator('table.tab-res').waitFor();
assert.ok((await pg.locator('table.tab-res thead th').allTextContents()).some((t) => t.startsWith('06/12/2026')));
step('barra de digitação: texto vira cartões (unidades, data do texto, unidade sugerida) e salva');

// importar texto com vários dias: prévia editável, comentário não vira resultado
await pg.click('#btn-res-importar');
await pg.fill('#imp-texto', `* LAB D1 (05/12/2026): HB 12,0 | HT 36% | LEUC 4.100 (LINF 52%) | NS1 REAGENTE.
* LAB D3 (07/12/2026): HB 15,2 | HT 45,8% (HEMOCONCENTRAÇÃO &gt; 10%) | PLAQ 68.000 | CISTATINA C 0,9 MG/L.`);
await pg.click('#btn-imp-ler');
await pg.locator('#btn-imp-confirmar').waitFor();
assert.equal(await pg.locator('[data-imp-f="incluir"][data-imp-i="0"]').count(), 2);
assert.match(await pg.textContent('body'), /Texto que não virou resultado \(1\)/);
assert.match(await pg.textContent('body'), /\(livre\)/);
await pg.screenshot({ path: process.env.CAPTURA6 || '/tmp/resultados-importar.png', fullPage: true });
const antes = (await fs_('user_profiles/u1/pacientes/')).filter(k => k.includes('/coletas/')).length;
await pg.fill('[data-imp-c="1"][data-imp-i="0"][data-imp-f="valorTxt"]', '15,5');   // corrige na prévia
await pg.click('#btn-imp-confirmar');
await pg.locator('table.tab-res').waitFor();
const depois = await pg.evaluate(() => [...globalThis.__fs.entries()].filter(([k]) => k.includes('/coletas/')).map(([, v]) => v));
assert.equal(depois.length, antes + 2);
const d3 = depois.find(c => c.data === '2026-12-07');
assert.equal(d3.origem, 'texto'); assert.equal(d3.itens.find(i => i.exameId === 'hb').valor, 15.5);
assert.ok(!d3.itens.some(i => /hemoconcentra/i.test(i.nome + i.texto)));
step('importar texto: 2 coletas, correção na prévia valeu, comentário não virou resultado');

// importar PDF de laudo (tabela com colunas: exame | resultado | unidade | referência): células juntas, referência ignorada, data da coleta
{
    // laudo fictício gerado só para o teste (tests/browser/fixtures/laudo-exemplo.pdf): colunas exame | resultado | unidade | referência
    const bytes = fs.readFileSync(new URL('./fixtures/laudo-exemplo.pdf', import.meta.url));
    await pg.click('#btn-res-importar-pdf');
    await pg.setInputFiles('#imp-pdf', { name: 'laudo.pdf', mimeType: 'application/pdf', buffer: bytes });
    await pg.locator('#btn-imp-confirmar').waitFor();
    assert.match(await pg.textContent('body'), /Texto lido do PDF "laudo.pdf"/);
    assert.equal(await pg.inputValue('#imp-data-0'), '2026-12-10');
    assert.equal(await pg.inputValue('[data-imp-c="0"][data-imp-i="0"][data-imp-f="valorTxt"]'), '13,5');
    assert.equal(await pg.locator('[data-imp-c="0"][data-imp-f="incluir"][data-imp-i]').count(), 4);   // 4 exames; a referência não virou resultado
    assert.match(await pg.textContent('body'), /ref\. do lab\.: 12,0 a 16,0/);   // referência do laboratório lida do PDF
    await pg.screenshot({ path: process.env.CAPTURA8 || '/tmp/resultados-pdf.png', fullPage: true });
    await pg.click('#btn-imp-cancelar');
    await pg.locator('table.tab-res').waitFor();
}
step('importar PDF: texto lido no navegador, referência do laboratório capturada, data da coleta, prévia editável');

// importar IMAGEM (OCR no navegador) de 2 páginas fictícias: acumula páginas, junta os resultados, confere paciente e laboratório
{
    const dir = new URL('./fixtures/', import.meta.url);
    const pag = (n) => ({ name: `pag${n}.png`, mimeType: 'image/png', buffer: fs.readFileSync(new URL(`laudo-exemplo-pag${n}.png`, dir)) });
    await pg.click('#btn-res-importar');
    await pg.setInputFiles('#imp-img', [pag(1)]);
    await pg.locator('#btn-imp-confirmar').waitFor({ timeout: 120000 });
    assert.match(await pg.textContent('body'), /Texto lido de 1 imagem\(ns\)/);
    assert.match(await pg.textContent('body'), /Páginas lidas \(1\)/);
    await pg.setInputFiles('#imp-img', [pag(2)]);
    await pg.waitForFunction(() => /Páginas lidas \(2\)/.test(document.body.textContent), null, { timeout: 120000 });
    const corpo = await pg.textContent('body');
    assert.match(corpo, /Texto lido de 2 imagem\(ns\)/);
    assert.ok(await pg.locator('[data-imp-c="0"][data-imp-f="incluir"][data-imp-i]').count() >= 6, 'exames das duas páginas');   // hemoglobina, hematócrito, colesterol... + TSH, glicose, creatinina
    assert.match(await pg.inputValue('#imp-lab'), /Laborat/i);   // nome do laboratório lido da imagem
    assert.match(corpo, /DIFERENTE do paciente escolhido/);   // nome da página 2 (PACIENTE DE TESTE) ≠ Ana Souza
    await pg.screenshot({ path: process.env.CAPTURAIMG || '/tmp/resultados-imagem.png', fullPage: true });
    await pg.click('[data-imp-pag-rem="1"]');   // tirar a página 2
    await pg.waitForFunction(() => /Páginas lidas \(1\)/.test(document.body.textContent));
    await pg.click('#btn-imp-cancelar');
    await pg.locator('table.tab-res').waitFor();
}
step('importar imagem: OCR no navegador, páginas acumuladas, laboratório lido, página removível');

// grupos com chaves e parênteses na barra: EAS { ... }, Leucograma ( ... )
await pg.click('#btn-res-nova');
await pg.locator('#res-barra').fill('(08/12/2026): EAS { densidade 1.020, ph 6,0, glicose negativo, cetonas ausentes } Leucograma (leuc 9.800 seg 70 linf 20)');
await pg.press('#res-barra', 'Enter');
await pg.waitForTimeout(150);
const nomesG = (await pg.locator('#res-itens b').allTextContents()).map(x => x.trim());
assert.deepEqual(nomesG, ['Urina: densidade', 'Urina: pH', 'Urina: glicose', 'Urina: corpos cetônicos', 'Leucócitos', 'Segmentados', 'Linfócitos']);
assert.equal(await pg.inputValue('[data-res-i="0"][data-res-f="valorTxt"]'), '1,02');
await pg.screenshot({ path: process.env.CAPTURA7 || '/tmp/resultados-grupos.png', fullPage: true });
await pg.click('#btn-res-cancelar');
await pg.locator('table.tab-res').waitFor();
step('grupos com chaves e parênteses: EAS { } vira exames da urina; Leucograma ( ) vira leucócitos e diferencial');

// imprimir histórico: filtro de datas e de exames; a janela de impressão é simulada para ler o HTML
{
    await pg.evaluate(() => { window.__html = ''; window.open = () => ({ document: { write: (h) => { window.__html += h; }, close() {} }, focus() {}, print() {}, set onload(f) { f(); } }); });
    await pg.click('#btn-res-imprimir');
    await pg.locator('#btn-res-imp-imprimir').waitFor();
    assert.match(await pg.textContent('#res-imp-resumo'), /Todo o período · \d+ exame/);
    await pg.click('#btn-res-imp-imprimir');
    const todo = await pg.evaluate(() => window.__html);
    assert.ok(!/inclui referências internas/.test(todo));
    await pg.check('#res-imp-interna'); await pg.evaluate(() => { window.__html = ''; }); await pg.click('#btn-res-imp-imprimir');
    assert.match(await pg.evaluate(() => window.__html), /inclui referências internas do sistema/);
    await pg.uncheck('#res-imp-interna');
    await pg.evaluate(() => { window.__html = ''; }); await pg.click('#btn-res-imp-imprimir'); await pg.evaluate(() => { window.__html = window.__html; });
    assert.match(todo, /Histórico de exames laboratoriais/);
    assert.match(todo, /Ana Souza/);
    // filtro de exames: só um
    await pg.evaluate(() => { window.__html = ''; });
    await pg.click('#btn-imp-nenhum');
    const primeiro = pg.locator('[data-imp-exame]').first();
    const nomeEx = (await primeiro.evaluate((c) => c.parentElement.textContent)).trim().split(' ')[0];
    await primeiro.check();
    assert.equal(await pg.locator('[data-imp-exame]:checked').count(), 1);
    // filtro de datas: período sem coletas desabilita o botão
    await pg.evaluate(() => { const i = document.getElementById('res-imp-de'); i.value = '2099-01-01'; i.dispatchEvent(new Event('change', { bubbles: true })); });
    await pg.waitForFunction(() => document.getElementById('btn-res-imp-imprimir')?.disabled === true);
    await pg.click('[data-imp-per="0"]');
    await pg.waitForFunction(() => document.getElementById('btn-res-imp-imprimir')?.disabled === false);
    await pg.click('#btn-res-imp-imprimir');
    const um = await pg.evaluate(() => window.__html);
    assert.equal((um.match(/<tr><td class="n">/g) || []).length, 1, 'só 1 exame na impressão');
    await pg.screenshot({ path: process.env.CAPTURA9 || '/tmp/resultados-imprimir.png', fullPage: true });
    await pg.click('#btn-res-imp-fechar');
}
step('imprimir histórico: abre o painel, filtra exames e datas, gera a página de impressão');

// trocar de aba apaga o paciente da tela (privacidade)
await aba('Receita'); await aba('Resultados');
assert.equal(await pg.inputValue('#res-paciente'), '');
assert.equal(await pg.locator('table.tab-res').count(), 0);
step('trocar de aba limpa o paciente da tela');

// busca de paciente na própria aba
await pg.fill('#res-paciente', 'Ana');
await pg.locator('.ac-lista .ac-item, .ac-lista [role="option"], .ac-lista button, .ac-lista div', { hasText: 'Ana Souza' }).first().click();
await pg.locator('table.tab-res').waitFor();
step('escolher o paciente na aba carrega a evolução');

assert.deepEqual(errors, []);
await pg.screenshot({ path: process.env.CAPTURA2 || '/tmp/resultados-final.png', fullPage: true });
await browser.close(); srv.close();
console.log('resultados.e2e: tudo certo');
