// Teste de navegador do módulo Prescrição (prescricao.html): cadastro, locais, pacientes, busca e histórico de receitas.
// Firebase é trocado por um banco em memória (sem rede). Como rodar: ver posologyBlocks.e2e.mjs
// (PW_CHROMIUM=... node tests/browser/prescricaoMedico.e2e.mjs).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json' };
const PORT = 8771;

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
globalThis.__recusar = 0; globalThis.__perguntou = 0;   // o teste pode pedir para recusar a próxima pergunta do navegador
pg.on('dialog', d => { globalThis.__perguntou++; if (globalThis.__recusar > 0) { globalThis.__recusar--; return d.dismiss(); } return d.accept(); });
globalThis.__ultimaPergunta = ''; globalThis.__responder = null;   // as perguntas agora são do SweetAlert2: o teste decide a resposta aqui
await pg.exposeFunction('__swalDecide', (msg) => { globalThis.__ultimaPergunta = msg; globalThis.__perguntou++; if (globalThis.__responder) return globalThis.__responder(msg); if (globalThis.__recusar > 0) { globalThis.__recusar--; return false; } return true; });
pg.setDefaultTimeout(6000);
let n = 0; const step = (t) => console.log(`ok ${++n} - ${t}`);
const buscar = async (t) => { if (await pg.locator('#btn-fechar-pac').count()) await pg.click('#btn-fechar-pac'); await pg.fill('#busca-pac', t); await pg.press('#busca-pac', 'Enter'); await pg.waitForFunction(() => !document.querySelector('#lista-pac')?.textContent.includes('Buscando')); };   // a lista só aparece com Enter/Buscar
const abrirPac = async (nome) => { await buscar(nome); await pg.locator('#lista-pac .local', { hasText: nome }).click(); };   // a lista só aparece depois de digitar
const aba = (nome) => pg.locator('button.aba[data-aba]').filter({ hasText: new RegExp('^' + nome + '$') }).click();
const fs_ = (p) => pg.evaluate((p) => [...globalThis.__fs.keys()].filter(k => k.startsWith(p)), p);

await pg.goto(`http://localhost:${PORT}/prescricao.html`);
await pg.locator('nav.abas').waitFor();
assert.deepEqual(await pg.locator('button.aba').allTextContents(), ['Receita', 'Atestado', 'Exames', 'Resultados', 'Laudos de exames', 'Documentos', 'Calculadoras', 'Envios', 'Pacientes', 'Locais', 'Meu cadastro']);
assert.ok(await pg.locator('#btn-nova-receita').isDisabled());
step('abre sem cadastro: 4 abas e "Nova receita" bloqueada');

await aba('Meu cadastro');
await pg.fill('#p-name', 'Dr. Teste'); await pg.fill('#p-crm', '12345'); await pg.fill('#p-uf', 'sp');
await pg.fill('#p-email', 'medico@exemplo.com'); await pg.fill('#p-tel', '11 90000-0000');
await pg.click('#btn-salvar-prof');
await pg.waitForFunction(() => globalThis.__fs.has('user_profiles/u1'));
const ds = await pg.evaluate(() => localStorage.getItem('doctorSettings'));
assert.ok(!ds.includes('medico@exemplo.com') && !ds.includes('90000'));
step('cadastro do médico salvo; e-mail e telefone pessoal não vão para os dados da receita');
assert.equal(await pg.inputValue('#p-nome-impressao'), 'maiusculas');   // padrão: nome do paciente em MAIÚSCULAS na impressão
assert.equal((await pg.evaluate(() => globalThis.__fs.get('user_profiles/u1'))).profissional.nomeImpressao, 'maiusculas');

await aba('Locais'); await pg.click('#btn-novo-local');
await pg.fill('#l-nome', 'Consultório Centro'); await pg.fill('#lc-logradouro', 'Rua A, 10'); await pg.fill('#l-contato1', '(11) 3000-0000');
await pg.click('#btn-salvar-local');
await pg.locator('.local', { hasText: 'Consultório Centro' }).waitFor();
step('local de atendimento cadastrado');

// o local em uso fica guardado na conta (não só no navegador)
await pg.click('#btn-novo-local');
await pg.fill('#l-nome', 'Local B'); await pg.fill('#lc-logradouro', 'Rua B, 20'); await pg.fill('#l-contato1', '(11) 3111-1111');
await pg.click('#btn-salvar-local');
await pg.locator('.local', { hasText: 'Local B' }).waitFor();
const idLocal = (nome) => pg.evaluate((nome) => [...globalThis.__fs.entries()].find(([k, v]) => k.includes('/locais_atendimento/') && v.nome === nome)[0].split('/').pop(), nome);
await pg.locator('.local', { hasText: 'Local B' }).locator('[data-usar]').click();
await pg.waitForFunction(() => globalThis.__fs.get('user_profiles/u1').prescricao_local_ativo);
assert.equal((await pg.evaluate(() => globalThis.__fs.get('user_profiles/u1'))).prescricao_local_ativo, await idLocal('Local B'));
await pg.evaluate(() => localStorage.clear());                                           // mesmo sem nada no navegador, a conta lembra
await pg.locator('.local', { hasText: 'Consultório Centro' }).locator('[data-usar]').click();
await pg.waitForFunction(async () => globalThis.__fs.get('user_profiles/u1').prescricao_local_ativo === [...globalThis.__fs.entries()].find(([k, v]) => k.includes('/locais_atendimento/') && v.nome === 'Consultório Centro')[0].split('/').pop());
await pg.locator('.local', { hasText: 'Local B' }).locator('[data-excluir]').click();
await pg.locator('.local', { hasText: 'Local B' }).waitFor({ state: 'detached' });
step('local em uso é gravado na conta');

// --- Imagens do cabeçalho do local (até 2, uma em cada canto) ---
const gerarImagem = (tipo, w, h) => pg.evaluate(async ([tipo, w, h]) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.fillStyle = '#c00'; x.fillRect(0, 0, w, h);
  const b = await new Promise(r => c.toBlob(r, tipo));
  return Array.from(new Uint8Array(await b.arrayBuffer()));
}, [tipo, w, h]).then(a => Buffer.from(a));
const arquivosArmazenados = () => pg.evaluate(() => [...globalThis.__st.keys()]);
const localAtual = () => pg.evaluate(() => [...globalThis.__fs.entries()].find(([k, v]) => k.includes('/locais_atendimento/') && v.nome === 'Consultório Centro')[1]);

await aba('Locais');
await pg.locator('.local', { hasText: 'Consultório Centro' }).locator('[data-editar]').click();
await pg.setInputFiles('#img-esquerda', { name: 'a.png', mimeType: 'image/png', buffer: await gerarImagem('image/png', 1200, 600) });
await pg.setInputFiles('#img-direita', { name: 'b.jpg', mimeType: 'image/jpeg', buffer: await gerarImagem('image/jpeg', 300, 900) });
assert.equal(await pg.locator('#prev-esquerda img').count(), 1);
await pg.click('#btn-salvar-local');
await pg.locator('.miniaturas img').nth(1).waitFor();
let loc = await localAtual();
assert.match(loc.logoEsquerda, /^https:\/\/stub\.local\/medicos\/u1\/locais\/[\w-]+\/esquerda_\d+\.png$/);
assert.match(loc.logoDireita, /\/direita_\d+\.jpg$/);
const dims = await pg.evaluate(async () => { const o = {}; for (const [k, b] of globalThis.__st) { const m = await createImageBitmap(b); o[k.split('/').pop().split('_')[0]] = [m.width, m.height]; } return o; });
assert.deepEqual(dims, { esquerda: [480, 240], direita: [160, 480] });
step('até 2 imagens por local, uma em cada canto, reduzidas antes de enviar');

await pg.locator('.local', { hasText: 'Consultório Centro' }).locator('[data-editar]').click();
await pg.fill('#lc-cidade', 'São Paulo'); await pg.click('#btn-salvar-local');
await pg.locator('.local', { hasText: 'São Paulo' }).waitFor();
const loc2 = await localAtual();
assert.equal(loc2.logoEsquerda, loc.logoEsquerda); assert.equal(loc2.logoDireita, loc.logoDireita);
assert.equal((await arquivosArmazenados()).length, 2);
step('editar o local sem mexer nas imagens mantém as imagens');

// endereço em campos, WhatsApp e CNES no local
await pg.locator('.local', { hasText: 'Consultório Centro' }).locator('[data-editar]').click();
assert.equal(await pg.inputValue('#lc-logradouro'), 'Rua A, 10');   // endereço antigo (uma linha) vai para o campo da rua
await pg.fill('#lc-cep', '62170000'); assert.equal(await pg.inputValue('#lc-cep'), '62170-000');
await pg.fill('#lc-logradouro', 'Rua A'); await pg.fill('#lc-numero', '10'); await pg.fill('#lc-bairro', 'Centro'); await pg.fill('#lc-uf', 'sp');
assert.equal(await pg.inputValue('#lc-uf'), 'SP');
await pg.check('#l-contato1-whats');
await pg.fill('#l-cnes', '12ab345'); assert.equal(await pg.inputValue('#l-cnes'), '12345');   // só números
await pg.click('#btn-salvar-local');   // CNES com 5 números: recusa
await pg.waitForTimeout(300);
assert.ok(await pg.locator('#btn-salvar-local').isVisible(), 'CNES incompleto não salva');
await pg.fill('#l-cnes', '1234567'); await pg.click('#btn-salvar-local');
await pg.locator('.local', { hasText: 'CNES 1234567' }).waitFor();
const locEnd = await localAtual();
assert.equal(locEnd.cep, '62170000'); assert.equal(locEnd.endereco, 'Rua A, 10 — Centro'); assert.equal(locEnd.contato1Whats, true); assert.equal(locEnd.cnes, '1234567');
assert.match(await pg.locator('.local', { hasText: 'CNES 1234567' }).innerText(), /CEP 62170-000[\s\S]*\(WhatsApp\)/);
step('local: endereço em campos, CEP, WhatsApp e CNES (só 7 números; endereço antigo preenche a rua)');

// busca de CEP (BrasilAPI simulada): preenche só o que está vazio
let urlsCep = [];
await pg.route('https://brasilapi.com.br/api/cep/v2/*', (rota) => { urlsCep.push(rota.request().url()); rota.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ cep: '60115000', state: 'ce', city: 'Fortaleza', neighborhood: 'Aldeota', street: 'Rua Silva Paulet' }) }); });
await pg.locator('.local', { hasText: 'CNES 1234567' }).locator('[data-editar]').click();
await pg.fill('#lc-bairro', ''); await pg.fill('#lc-cidade', ''); await pg.fill('#lc-uf', '');
await pg.fill('#lc-cep', '60115000');
await pg.waitForFunction(() => document.querySelector('#lc-cidade').value === 'Fortaleza');
assert.equal(await pg.inputValue('#lc-bairro'), 'Aldeota'); assert.equal(await pg.inputValue('#lc-uf'), 'CE');
assert.equal(await pg.inputValue('#lc-logradouro'), 'Rua A', 'rua já digitada não é sobrescrita');
await pg.fill('#lc-cidade', 'Cidade Errada'); await pg.fill('#lc-cep', ''); await pg.fill('#lc-cep', '60115000');   // cidade segue o CEP
await pg.waitForFunction(() => document.querySelector('#lc-cidade').value === 'Fortaleza');
assert.deepEqual(urlsCep, ['https://brasilapi.com.br/api/cep/v2/60115000']);   // só os 8 números do CEP saem
await pg.click('#btn-cancelar-local');
step('CEP completo preenche rua/bairro/cidade/UF vazios pela BrasilAPI sem sobrescrever e sem enviar dado pessoal');

// cache e reserva: mesmo CEP não volta à internet; BrasilAPI fora do ar → ViaCEP
await pg.locator('.local', { hasText: 'CNES 1234567' }).locator('[data-editar]').click();
await pg.fill('#lc-cidade', ''); await pg.fill('#lc-cep', ''); await pg.fill('#lc-cep', '60115000');
await pg.waitForFunction(() => document.querySelector('#lc-cidade').value === 'Fortaleza');
assert.equal(urlsCep.length, 1, 'segunda consulta do mesmo CEP vem do cache');
let urlsReserva = [];
await pg.route('https://brasilapi.com.br/api/cep/v2/*', (rota) => rota.fulfill({ status: 500, body: 'erro' }));
await pg.route('https://viacep.com.br/ws/**', (rota) => { urlsReserva.push(rota.request().url()); rota.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ logradouro: 'Rua Reserva', bairro: 'Bairro R', localidade: 'Sobral', uf: 'CE' }) }); });
await pg.fill('#lc-cidade', ''); await pg.fill('#lc-cep', ''); await pg.fill('#lc-cep', '62000000');
await pg.waitForFunction(() => document.querySelector('#lc-cidade').value === 'Sobral');
assert.deepEqual(urlsReserva, ['https://viacep.com.br/ws/62000000/json/']);
await pg.click('#btn-cancelar-local');
step('CEP: cache (mesmo CEP não consulta de novo) e reserva ViaCEP quando a BrasilAPI falha');

await pg.locator('.local', { hasText: 'Consultório Centro' }).locator('[data-editar]').click();
await pg.setInputFiles('#img-esquerda', { name: 'n.png', mimeType: 'image/png', buffer: await gerarImagem('image/png', 100, 100) });
await pg.click('[data-rem-img="direita"]');
await pg.click('#btn-salvar-local');
await pg.waitForFunction(() => [...globalThis.__fs.values()].some(v => v.nome === 'Consultório Centro' && v.logoDireita === ''));
loc = await localAtual();
assert.notEqual(loc.logoEsquerda, loc2.logoEsquerda);
const guardados = await arquivosArmazenados();
assert.equal(guardados.length, 1);
assert.ok(guardados[0].includes('esquerda_'));
step('trocar uma imagem apaga a antiga; remover limpa o canto e apaga o arquivo');

await pg.locator('.local', { hasText: 'Consultório Centro' }).locator('[data-editar]').click();
await pg.setInputFiles('#img-direita', { name: 'g.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
assert.equal(await pg.locator('#prev-direita img').count(), 0);
await pg.click('#btn-cancelar-local');
step('arquivo que não é PNG/JPEG/WEBP é recusado');

await aba('Receita'); await pg.click('#btn-nova-receita');
await pg.locator('#presc-name').waitFor();
const cfg = await pg.evaluate(() => ({ e: window.state.config.logo2_url, d: window.state.config.logo1_url }));
assert.equal(cfg.e, loc.logoEsquerda); assert.equal(cfg.d, '');
const html = await pg.evaluate(async () => { const { PrescriptionView } = await import('/src/ui/PrescriptionView.js'); return PrescriptionView.getPrintDocumentsHTML({ name: 'X', items: [] }, window.state.config, { uid: 'u1' }, [{ items: [], printType: 'comum' }]); });
assert.ok(html.includes(loc.logoEsquerda));
await pg.click('#btn-close-modal');
step('a imagem do canto esquerdo vai para o cabeçalho da receita impressa');

// Logo em código (sem Storage): criar por texto, converter imagem em vetor, salvar no documento do local e sair na receita
await aba('Locais');
await pg.locator('.local', { hasText: 'Consultório Centro' }).locator('[data-editar]').click();
await pg.click('[data-logo-codigo="direita"]');
await pg.locator('#lg-caixa').waitFor();
await pg.click('.lg-aba[data-aba="txt"]');
await pg.fill('#lg-t1', 'Clínica Vida'); await pg.fill('#lg-t2', 'Cardiologia'); await pg.selectOption('#lg-forma', 'cruz');
await pg.locator('#lg-prev-txt img').waitFor();
await pg.click('#lg-usar');
assert.equal(await pg.locator('#lg-caixa').count(), 0);
assert.equal(await pg.locator('#prevc-direita img').count(), 1);
await pg.click('[data-logo-codigo="esquerda"]');
await pg.setInputFiles('#lg-arq', { name: 'logo.png', mimeType: 'image/png', buffer: await pg.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 300; c.height = 200; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 300, 200); x.fillStyle = '#000'; x.beginPath(); x.arc(100, 100, 70, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.beginPath(); x.arc(100, 100, 35, 0, 7); x.fill(); x.fillStyle = '#000'; x.fillRect(200, 60, 60, 80);
  const b = await new Promise(r => c.toBlob(r, 'image/png')); return Array.from(new Uint8Array(await b.arrayBuffer()));
}).then(a => Buffer.from(a)) });
await pg.locator('#lg-prev-conv img').waitFor();
assert.match(await pg.locator('#lg-info-conv').innerText(), /contornos/);
await pg.click('#lg-usar');
await pg.click('#btn-salvar-local');
await pg.locator('.miniaturas img').nth(1).waitFor();
loc = await localAtual();
assert.match(loc.logoEsquerdaCodigo, /^data:image\/svg\+xml;utf8,/);
assert.match(loc.logoDireitaCodigo, /^data:image\/svg\+xml;utf8,/);
assert.equal(loc.logoDireitaUsar, 'codigo');
assert.equal((await arquivosArmazenados()).length, 1, 'o logo em código não mexe na imagem do Storage que já existia');
await aba('Receita'); await pg.click('#btn-nova-receita');
await pg.locator('#presc-name').waitFor();
const htmlLogo = await pg.evaluate(async () => { const { PrescriptionView } = await import('/src/ui/PrescriptionView.js'); return PrescriptionView.getPrintDocumentsHTML({ name: 'X', items: [] }, window.state.config, { uid: 'u1' }, [{ items: [], printType: 'comum' }]); });
assert.ok(htmlLogo.includes('data:image/svg+xml;utf8,'), 'o cabeçalho impresso usa o logo em código');
const carregou = await pg.evaluate(async (h) => { const d = document.createElement('div'); d.innerHTML = h; const im = [...d.querySelectorAll('img.header-logo')].filter(i => i.src.startsWith('data:image/svg')); await Promise.all(im.map(i => i.decode())); return im.length; }, htmlLogo);
assert.ok(carregou >= 1, 'o navegador desenha o SVG do cabeçalho');
step('logo em código: criar por texto, converter imagem em vetor, salvar sem Storage e sair no cabeçalho impresso');
await pg.click('#btn-close-modal');
await aba('Locais');
await pg.locator('.local', { hasText: 'Consultório Centro' }).locator('[data-editar]').click();
assert.equal(await pg.locator('input[name="usar-esquerda"]:not([disabled])').count(), 2, 'com os dois logos, a escolha fica liberada');
assert.equal(await pg.locator('input[name="usar-direita"]:not([disabled])').count(), 0, 'só o logo em código: sem escolha');
await pg.check('input[name="usar-esquerda"][value="storage"]');
await pg.click('#btn-salvar-local');
await pg.locator('.miniaturas img').first().waitFor();
loc = await localAtual();
assert.equal(loc.logoEsquerdaUsar, 'storage');
assert.match(loc.logoEsquerda, /^https:/); assert.match(loc.logoEsquerdaCodigo, /^data:/);
await aba('Receita'); await pg.click('#btn-nova-receita');
await pg.locator('#presc-name').waitFor();
assert.match(await pg.evaluate(() => window.state.config.logo2_url), /^https:/, 'a receita usa a imagem do Storage quando foi a escolhida');
assert.match(await pg.evaluate(() => window.state.config.logo1_url), /^data:image\/svg/);
await pg.click('#btn-close-modal');
step('escolha entre a imagem do Storage e o logo em código por canto');

// Link https como imagem do cabeçalho
await aba('Locais');
await pg.locator('.local', { hasText: 'Consultório Centro' }).locator('[data-editar]').click();
await pg.fill('#link-direita', 'http://x.test/logo.png');
await pg.click('[data-usar-link="direita"]');
assert.equal(await pg.locator('#prev-direita img').count(), 0, 'link sem https é recusado');
await pg.fill('#link-direita', 'https://exemplo.test/logo-clinica.png');
await pg.click('[data-usar-link="direita"]');
assert.equal(await pg.locator('#prev-direita img').count(), 1);
assert.equal(await pg.locator('input[name="usar-direita"][value="storage"]').isChecked(), true);
await pg.click('#btn-salvar-local');
await pg.locator('.miniaturas img').first().waitFor();
loc = await localAtual();
assert.equal(loc.logoDireita, 'https://exemplo.test/logo-clinica.png'); assert.equal(loc.logoDireitaPath, '');
assert.equal(loc.logoDireitaUsar, 'storage'); assert.match(loc.logoDireitaCodigo, /^data:/);
await aba('Receita'); await pg.click('#btn-nova-receita');
await pg.locator('#presc-name').waitFor();
assert.equal(await pg.evaluate(() => window.state.config.logo1_url), 'https://exemplo.test/logo-clinica.png');
await pg.click('#btn-close-modal');
step('link https como imagem do cabeçalho: recusa http, salva sem caminho do Storage e sai na receita');

await aba('Pacientes'); await pg.click('#btn-novo-pac');
await pg.fill('#pc-name', 'José da Conceição'); await pg.fill('#pc-cpf', '123.456.789-00');
await pg.click('#btn-salvar-pac');
assert.equal((await fs_('user_profiles/u1/pacientes/')).length, 0);
step('CPF inválido não salva o paciente');
await pg.fill('#pc-cpf', '529.982.247-25'); await pg.fill('#pc-birth', '2020-02-10'); await pg.selectOption('#pc-gender', 'Masculino');
await pg.fill('#pc-weight', '18'); await pg.fill('#pc-allergies', 'dipirona');
await pg.click('#btn-salvar-pac');
await pg.locator('#btn-receita-pac').waitFor();
assert.equal((await fs_('user_profiles/u1/pacientes/')).length, 1);
step('paciente salvo; aparece o botão de nova receita e o histórico vazio');

await pg.click('#btn-fechar-pac'); await pg.click('#btn-novo-pac'); await pg.fill('#pc-name', 'Maria Aparecida'); await pg.click('#btn-salvar-pac');
await pg.locator('#btn-receita-pac').waitFor();
await pg.click('#btn-fechar-pac');   // telas separadas: Voltar à busca
await buscar('jose conceicao');
assert.deepEqual(await pg.locator('#lista-pac .local b').allTextContents(), ['José da Conceição']);
await buscar('52998224');
assert.deepEqual(await pg.locator('#lista-pac .local b').allTextContents(), ['José da Conceição']);
await buscar('zzz');
assert.match(await pg.locator('#lista-pac').textContent(), /Nenhum paciente encontrado/);
await buscar('');
assert.equal(await pg.locator('#lista-pac .local').count(), 0);   // sem pesquisa explícita, nenhum paciente aparece
assert.match(await pg.locator('#lista-pac').textContent(), /Digite ao menos 3 letras/);
await buscar('jo');
assert.match(await pg.locator('#lista-pac').textContent(), /curta demais/);
await buscar('1234');
assert.match(await pg.locator('#lista-pac').textContent(), /curta demais/);   // menos de 6 dígitos
await buscar('jose conceisao');   // erro de digitação: acha mesmo assim
assert.deepEqual(await pg.locator('#lista-pac .local b').allTextContents(), ['José da Conceição']);
step('busca por nome sem acento, por CPF e sem resultado');

// busca explícita: nome da mãe, nascimento, paginação e detalhe com CPF formatado
await pg.evaluate(async () => { const { chavesIndice } = await import('./src/utils/indiceBusca.js'); for (let i = 1; i <= 12; i++) { const p = { name: 'Paginacao Teste ' + String(i).padStart(2, '0'), birthdate: '1980-05-0' + (i % 9 + 1), nomeMae: i === 3 ? 'Genoveva Raimunda' : '', cpf: i === 1 ? '52998224725' : '', address: 'Rua das Flores, 100' }; globalThis.__fs.set('user_profiles/u1/pacientes/pg' + i, { ...p, buscaChaves: chavesIndice(p) }); } });
await buscar('paginacao');
assert.equal(await pg.locator('#lista-pac .local').count(), 10);
assert.match(await pg.locator('#lista-pac').textContent(), /12 encontrados/);
assert.doesNotMatch(await pg.locator('#lista-pac').textContent(), /CPF|Rua das Flores/);   // dados pessoais escondidos por padrão
assert.match(await pg.locator('#lista-pac').textContent(), /Paginacao Teste/);
await pg.click('#btn-olho-lista');   // olho: mostra os dados pessoais
assert.match(await pg.locator('#lista-pac').textContent(), /CPF 529\.982\.247-25/);   // CPF antigo (só números) aparece formatado
assert.match(await pg.locator('#lista-pac').textContent(), /\(0\d\/05\/1980\)/);        // idade com nascimento
assert.match(await pg.locator('#lista-pac').textContent(), /Rua das Flores/);
await pg.click('#btn-olho-lista');   // olho fechado: esconde de novo
assert.doesNotMatch(await pg.locator('#lista-pac').textContent(), /CPF|Rua das Flores/);
await pg.click('[data-pag="pacientes:2"]');
assert.equal(await pg.locator('#lista-pac .local').count(), 2);
await buscar('genoveva');
assert.deepEqual(await pg.locator('#lista-pac .local b').allTextContents(), ['Paginacao Teste 03']);   // pelo nome da mãe
await buscar('03/05/1980');
assert.ok((await pg.locator('#lista-pac .local').count()) >= 1);   // pela data de nascimento
await pg.evaluate(() => { window.__prescricao.pacientes = window.__prescricao.pacientes.filter(p => !String(p.id).startsWith('pg')); });
await buscar('');
step('busca explícita: nome da mãe, nascimento, paginação de 10 e CPF antigo formatado');

// inatividade: avisa antes de fechar; tocar cancela; parado, a busca e a ficha somem
await pg.evaluate(() => { const a = window.__prescricao; a.inativoMs = 1600; a.avisoInativoMs = 900; a.reiniciarInatividade(); });
await buscar('jose conceicao');   // (a digitação também reinicia o relógio)
await pg.locator('#aviso-inatividade').waitFor({ timeout: 3000 });
await pg.click('#btn-continuar-inativo');
assert.equal(await pg.locator('#aviso-inatividade').count(), 0);
assert.equal(await pg.locator('#lista-pac .local').count(), 1);   // tocar em Continuar mantém a busca
await pg.locator('#aviso-inatividade').waitFor({ timeout: 3000 });   // parado de novo: avisa
await pg.waitForFunction(() => !document.querySelector('#aviso-inatividade') && !document.querySelector('#lista-pac .local'), null, { timeout: 4000 });
assert.match(await pg.locator('#lista-pac').textContent(), /Digite ao menos 3 letras/);
await pg.evaluate(() => { const a = window.__prescricao; a.inativoMs = 600000; a.avisoInativoMs = 60000; a.reiniciarInatividade(); });
step('inatividade: aviso antes de fechar, Continuar mantém a busca, parado fecha');

// Parte A: máscara, nome da mãe, duplicata e arquivar
await buscar(''); await pg.click('#btn-novo-pac');
await pg.fill('#pc-name', 'Jose da Conceicao'); await pg.fill('#pc-birth', '2020-02-10'); await pg.fill('#pc-mae', 'Rita'); await pg.fill('#pc-cpf', '529.982.247-25');
await pg.locator('#pc-tel').pressSequentially('85999998888');
assert.equal(await pg.inputValue('#pc-tel'), '(85) 99999-8888');
let avisou = '';
globalThis.__responder = (m) => { avisou = m; return false; };
await pg.click('#btn-salvar-pac'); await pg.waitForTimeout(300);
assert.match(avisou, /mesma pessoa/); assert.match(avisou, /mesmo CPF/);
assert.equal((await fs_('user_profiles/u1/pacientes/')).length, 14);   // recusou: nada novo (12 do teste de paginação)
globalThis.__responder = null;
step('duplicata avisa e, se o médico recusa, não grava');
await pg.click('#btn-fechar-pac');
await buscar('jose conceicao'); await pg.locator('#lista-pac .local', { hasText: 'José' }).click(); await pg.click('#btn-arquivar-pac');
await buscar('jose conceicao');
assert.match(await pg.locator('#lista-pac').textContent(), /Nenhum paciente encontrado/);
await pg.check('#ver-arquivados');
assert.match(await pg.locator('#lista-pac').textContent(), /arquivado/);
await pg.locator('#lista-pac .local', { hasText: 'José' }).click(); await pg.click('#btn-arquivar-pac');   // reativar
await pg.click('#btn-fechar-pac');
await pg.uncheck('#ver-arquivados');
assert.deepEqual(await pg.locator('#lista-pac .local b').allTextContents(), ['José da Conceição']);
step('arquivar tira da busca, "mostrar arquivados" e reativar devolvem');

// Parte B: alergia por substância
await pg.evaluate(() => { globalThis.__fs.set('active_catalog/a_dipirona', { kind: 'ativo', nome: 'Dipirona' }); globalThis.__fs.set('active_catalog/a_penicilina_g', { kind: 'ativo', nome: 'Penicilina G' }); });
await pg.click('#btn-novo-pac');
await pg.locator('input[placeholder^="🔎 Buscar substância"]').fill('dipir');
await pg.locator('[data-nome="Dipirona"]').click();
await pg.locator('input[placeholder^="🔎 Buscar substância"]').fill('penicilin');
await pg.locator('[data-nome="Penicilinas"]').click();
assert.equal(await pg.inputValue('#pc-allergies'), 'Dipirona, Penicilinas');
await pg.click('#btn-fechar-pac');
step('alergia por substância: busca no catálogo e soma ao campo (sem repetir)');

// Parte C: data do peso e aviso de peso antigo
await pg.click('#btn-novo-pac'); await pg.fill('#pc-name', 'Bebê Teste'); await pg.fill('#pc-weight', '8,5'); await pg.click('#btn-salvar-pac');
await pg.locator('#btn-receita-pac').waitFor();
assert.match(await pg.locator('#conteudo').textContent(), /Peso de \d{2}\/\d{2}\/\d{4}/);
assert.equal(await pg.locator('#conteudo .aviso').count(), 0);   // peso de hoje: sem aviso
await pg.evaluate(() => { const k = [...globalThis.__fs.keys()].find(x => globalThis.__fs.get(x).name === 'Bebê Teste'); const d = globalThis.__fs.get(k); d.pesoData = '2025-01-10'; d.medidas = [{ data: '2025-01-10', peso: '8,5' }]; });
await pg.click('#btn-fechar-pac'); await abrirPac('Bebê');
assert.match(await pg.locator('#conteudo .aviso').first().textContent(), /Peso medido em 10\/01\/2025/);
// histórico de medidas: peso/altura atuais vêm da medida mais recente
assert.match(await pg.locator('#quadro-medidas summary').textContent(), /1 registro/);
await pg.locator('#quadro-medidas summary').click();
await pg.fill('#pc-name', 'Bebê Teste Editado');   // o que está digitado na ficha não se perde ao registrar uma medida
await pg.fill('#m-data', '2026-12-05'); await pg.fill('#m-peso', '9,2'); await pg.fill('#m-altura', '71'); await pg.fill('#m-fc', '130'); await pg.fill('#m-pa', '90/60');
await pg.click('#btn-registrar-medida');
await pg.waitForFunction(() => document.querySelector('#pc-weight').value === '9,2');
assert.equal(await pg.inputValue('#pc-height'), '71'); assert.equal(await pg.inputValue('#pc-name'), 'Bebê Teste Editado');
assert.match(await pg.locator('#quadro-medidas').textContent(), /05\/12\/2026[\s\S]*9,2[\s\S]*71[\s\S]*18,3/);   // IMC calculado
const guardado = await pg.evaluate(() => { const k = [...globalThis.__fs.keys()].find(x => globalThis.__fs.get(x).name === 'Bebê Teste'); return globalThis.__fs.get(k); });
assert.deepEqual(guardado.medidas.map((m) => [m.data, m.peso]), [['2026-12-05', '9,2'], ['2025-01-10', '8,5']]);
assert.equal(guardado.weight, '9,2'); assert.equal(guardado.pesoData, '2026-12-05');
await pg.fill('#m-data', '2025-06-01'); await pg.fill('#m-peso', '8,8'); await pg.click('#btn-registrar-medida');   // medida antiga (retroativa) não vira a atual
await pg.waitForFunction(() => /01\/06\/2025/.test(document.querySelector('#quadro-medidas').textContent));
assert.equal(await pg.inputValue('#pc-weight'), '9,2');
await pg.locator('[data-del-medida="0"]').click();   // apagar a mais recente: o peso atual volta para a anterior
await pg.waitForFunction(() => document.querySelector('#pc-weight').value === '8,8');
await pg.locator('[data-del-medida="0"]').click(); await pg.waitForFunction(() => document.querySelector('#pc-weight').value === '8,5');   // volta ao peso original (10/01/2025)
step('histórico de medidas: peso/altura atuais = a mais recente; registrar, retroativo, IMC e apagar sem perder o que está digitado');
await pg.fill('#pc-name', 'Bebê Teste');
// salvar a ficha não pode perder o histórico de medidas
await pg.fill('#m-data', '2026-12-05'); await pg.fill('#m-peso', '9,2'); await pg.click('#btn-registrar-medida');
await pg.waitForFunction(() => document.querySelector('#pc-weight').value === '9,2');
await pg.click('#btn-salvar-pac'); await pg.locator('#btn-receita-pac').waitFor(); await pg.waitForTimeout(300);
const medSalvas = await pg.evaluate(() => { const k = [...globalThis.__fs.keys()].find(x => globalThis.__fs.get(x).name === 'Bebê Teste'); return globalThis.__fs.get(k).medidas.map((m) => [m.data, m.peso]); });
assert.deepEqual(medSalvas, [['2026-12-05', '9,2'], ['2025-01-10', '8,5']], 'Salvar a ficha mantém o histórico');
await pg.locator('#quadro-medidas summary').click(); await pg.locator('[data-del-medida="0"]').click(); await pg.waitForFunction(() => document.querySelector('#pc-weight').value === '8,5');
step('salvar a ficha preserva o histórico de medidas');

// dados clínicos: alergias e comorbidades com data e situação; o texto de alergias vem das ativas e latentes
await pg.locator('#quadro-clinicos summary').click();
await pg.fill('#d-nome', 'Dipirona'); await pg.fill('#d-data', '2020-03-01'); await pg.click('#btn-registrar-dado');
await pg.waitForFunction(() => document.querySelector('#pc-allergies').value === 'Dipirona');
await pg.selectOption('#d-tipo', 'comorbidade'); await pg.fill('#d-nome', 'Asma'); await pg.click('#btn-registrar-dado');
await pg.waitForFunction(() => /Asma/.test(document.querySelector('#quadro-clinicos').textContent));
assert.equal(await pg.inputValue('#pc-allergies'), 'Dipirona', 'comorbidade não vai para o texto de alergias');
await pg.locator('[data-sit-dado="0"]').selectOption('resolvida');                       // resolvida sai do alerta
await pg.waitForFunction(() => document.querySelector('#pc-allergies').value === '');
let clin = await pg.evaluate(() => { const k = [...globalThis.__fs.keys()].find(x => globalThis.__fs.get(x).name === 'Bebê Teste'); const d = globalThis.__fs.get(k); return { a: d.allergies, l: d.dadosClinicos.map((x) => [x.nome, x.situacao, !!x.fim, x.data]) }; });
assert.equal(clin.a, ''); assert.deepEqual(clin.l, [['Dipirona', 'resolvida', true, '2020-03-01'], ['Asma', 'ativa', false, '']]);
await pg.fill('#pc-allergies', 'Penicilina'); await pg.click('#btn-salvar-pac'); await pg.locator('#btn-receita-pac').waitFor(); await pg.waitForTimeout(300);
clin = await pg.evaluate(() => { const k = [...globalThis.__fs.keys()].find(x => globalThis.__fs.get(x).name === 'Bebê Teste'); const d = globalThis.__fs.get(k); return { a: d.allergies, l: d.dadosClinicos.map((x) => [x.nome, x.situacao]) }; });
assert.equal(clin.a, 'Penicilina'); assert.deepEqual(clin.l, [['Penicilina', 'ativa'], ['Dipirona', 'resolvida'], ['Asma', 'ativa']]);   // digitar no campo cria a alergia ativa
await pg.fill('#pc-allergies', ''); await pg.click('#btn-salvar-pac'); await pg.locator('#btn-receita-pac').waitFor(); await pg.waitForTimeout(300);
assert.equal(await pg.evaluate(() => { const k = [...globalThis.__fs.keys()].find(x => globalThis.__fs.get(x).name === 'Bebê Teste'); return globalThis.__fs.get(k).dadosClinicos.find((x) => x.nome === 'Penicilina').situacao; }), 'resolvida', 'tirar do campo não apaga: vira resolvida');
await pg.locator('#quadro-clinicos summary').click();
for (let i = 0; i < 3; i++) { await pg.locator('[data-del-dado="0"]').click(); await pg.waitForTimeout(250); }   // limpa (o teste aceita a pergunta)
step('dados clínicos: registrar com data e situação, alergia resolvida sai do texto, digitar/tirar no campo sincroniza, nada se perde sem pedir');
const [baixadoPac] = await Promise.all([pg.waitForEvent('download'), pg.click('#btn-exportar-pac')]);   // LGPD: exportar os dados do paciente
assert.equal(baixadoPac.suggestedFilename(), 'paciente-bebe-teste.json');
await pg.click('#btn-receita-pac');
assert.match(await pg.locator('#presc-weight-note').textContent(), /Peso medido em 10\/01\/2025/);
await pg.fill('#presc-weight', '9');
assert.equal(await pg.locator('#presc-weight-note').count(), 0);
// aviso de alergia ao adicionar medicamento com o mesmo ativo (só avisa; o item entra)
const avisosAlergia = []; const ouvir = (m) => { if (/alergia a/.test(m.text())) avisosAlergia.push(m.text()); }; pg.on('console', ouvir);
await pg.fill('#presc-allergies', 'Xarope caseiro');
await pg.fill('#input-med-name', 'Xarope caseiro'); await pg.press('#input-med-name', 'Enter');
await pg.locator('#input-med-usage').waitFor();
await pg.fill('#input-med-usage', 'Tomar 5 mL de 8/8 h'); await pg.press('#input-med-usage', 'Control+Enter');
await pg.waitForTimeout(300);
assert.equal(avisosAlergia.length, 1); assert.match(avisosAlergia[0], /Xarope caseiro/);
pg.off('console', ouvir);
await pg.click('#btn-cancel');
await pg.evaluate(() => { for (const k of [...globalThis.__fs.keys()]) if (k.includes('/pacientes/') && globalThis.__fs.get(k).name === 'Bebê Teste') globalThis.__fs.delete(k); window.__prescricao.pacientes = window.__prescricao.pacientes.filter(x => x.name !== 'Bebê Teste'); });   // limpa para os testes seguintes
step('peso com data: aviso na ficha e na receita quando passa de 6 meses; some ao digitar outro peso; aviso de alergia ao adicionar');

await abrirPac('José');
await pg.click('#btn-receita-pac');
await pg.locator('#presc-name').waitFor();
assert.equal(await pg.inputValue('#presc-name'), 'José da Conceição');
assert.equal(await pg.inputValue('#presc-weight'), '18');
assert.equal(await pg.inputValue('#presc-allergies'), 'dipirona');
step('nova receita abre com os dados do paciente já preenchidos');

// Receita em página inteira: barra fina fixa ao rolar, rodapé fixo, voltar restaura o módulo
assert.ok(await pg.evaluate(() => document.body.classList.contains('presc-page-on')));
assert.ok(await pg.evaluate(() => getComputedStyle(document.querySelector('main#conteudo')).display === 'none'));
assert.ok(await pg.locator('#presc-thin-bar').isHidden());
await pg.evaluate(() => { const m = window.__prescricao.modal; m.items = Array.from({ length: 14 }, (_, i) => ({ name: 'Medicamento ' + (i + 1), usage: 'Tomar 1 comprimido de 8/8 h', total: '21 comprimidos' })); m.refreshList(); });
await pg.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await pg.locator('#presc-thin-bar').waitFor({ state: 'visible' });
const barra = await pg.locator('#presc-thin-bar').textContent();
assert.match(barra, /José da Conceição/); assert.match(barra, /anos/); assert.match(barra, /18 kg/); assert.match(barra, /dipirona/);
const geo = await pg.evaluate(() => { const vh = innerHeight, t = document.getElementById('presc-thin-bar').getBoundingClientRect(), f = document.getElementById('presc-sticky-bottom').getBoundingClientRect(); return { barraNoTopo: t.top >= 0 && t.bottom < 140, rodapeVisivel: f.bottom <= vh + 1 && f.top > vh / 2, itens: document.getElementById('presc-count').textContent }; });
assert.ok(geo.barraNoTopo && geo.rodapeVisivel, JSON.stringify(geo)); assert.match(geo.itens, /14 itens/);
await pg.click('#presc-bar-edit');
await pg.waitForFunction(() => scrollY < 5);
assert.ok(await pg.locator('#presc-thin-bar').isHidden());
await pg.fill('#presc-weight', '20.5');
await pg.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await pg.locator('#presc-thin-bar').waitFor({ state: 'visible' });
assert.match(await pg.locator('#presc-thin-bar').textContent(), /20\.5 kg/);
await pg.fill('#presc-weight', '18');
await pg.evaluate(() => { const m = window.__prescricao.modal; m.items = []; m.refreshList(); });
step('receita em página inteira: barra fina ao rolar (nome, idade, peso, altura, alergia), rodapé fixo e "editar" volta ao topo');

// Botão ENVIAR ao lado de IMPRIMIR (envio digital): existe no módulo do médico e abre a janela de envio sem abrir a impressão
assert.equal(await pg.locator('#btn-print').locator('xpath=preceding-sibling::button[@data-rx-enviar]').count(), 1);
const envio = await pg.evaluate(async () => {
    const { PrintUtils } = await import('/src/ui/PrintUtils.js');
    const antes = PrintUtils.envioHandler; const abrir = window.open;
    let chamadas = 0, janelas = 0;
    PrintUtils.envioHandler = () => { chamadas++; }; window.open = () => { janelas++; return null; };
    PrintUtils.openPrintWindow('<p>x</p>', { tipo: 'receita', enviarDireto: true });
    PrintUtils.envioHandler = antes; window.open = abrir;
    return { chamadas, janelas };
});
assert.deepEqual(envio, { chamadas: 1, janelas: 0 });
step('botão ENVIAR na receita (módulo do médico) abre o envio sem abrir a impressão');

// Entrada guiada: só a busca até escolher; item sobe e a caixa volta para o fim; editar no próprio lugar
const itens = () => pg.evaluate(() => window.__prescricao.modal.items.map(i => i.name + '|' + i.usage));
const caixaAbaixo = () => pg.evaluate(() => { const p = document.getElementById('presc-add-panel'), l = document.getElementById('medication-list'); return !l.contains(p) && !!(l.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING); });
assert.ok(await pg.locator('#presc-entry-toggle').isVisible());
assert.ok(await pg.locator('#input-med-name').isVisible());
assert.ok(await pg.locator('#input-med-usage').isHidden()); assert.ok(await pg.locator('#input-med-qty').isHidden()); assert.ok(await pg.locator('#btn-add-obs').isVisible());
assert.ok(await caixaAbaixo());
await pg.fill('#input-med-name', 'Xarope caseiro'); await pg.press('#input-med-name', 'Enter');
await pg.locator('#input-med-usage').waitFor();
await pg.fill('#input-med-usage', 'Tomar 5 mL de 8/8 h'); await pg.press('#input-med-usage', 'Control+Enter');
assert.deepEqual(await itens(), ['Xarope caseiro|Tomar 5 mL de 8/8 h']);
assert.ok(await pg.locator('#input-med-usage').isHidden()); assert.equal(await pg.inputValue('#input-med-name'), ''); assert.ok(await caixaAbaixo());
await pg.fill('#input-med-name', 'Segundo remédio'); await pg.press('#input-med-name', 'Enter');
await pg.fill('#input-med-usage', 'Tomar 1 comprimido'); await pg.press('#input-med-usage', 'Control+Enter');
assert.equal((await itens()).length, 2);
step('modo guiado: só a busca aparece; Enter em nome livre abre a posologia; Ctrl+Enter adiciona e a caixa volta vazia para o fim');

await pg.locator('#medication-list [title="Editar"]').first().click();
assert.equal(await pg.inputValue('#input-med-name'), 'Xarope caseiro');
assert.ok(await pg.locator('#presc-edit-banner').isVisible());
assert.ok(!(await caixaAbaixo()));
assert.match(await pg.evaluate(() => document.getElementById('presc-add-panel').nextElementSibling.textContent), /Segundo remédio/);
await pg.fill('#input-med-usage', 'Tomar 10 mL de 12/12 h'); await pg.press('#input-med-usage', 'Control+Enter');
assert.deepEqual(await itens(), ['Xarope caseiro|Tomar 10 mL de 12/12 h', 'Segundo remédio|Tomar 1 comprimido']);
assert.ok(await caixaAbaixo());
await pg.locator('#medication-list [title="Editar"]').nth(1).click();
await pg.press('#input-med-usage', 'Escape');
assert.deepEqual(await itens(), ['Xarope caseiro|Tomar 10 mL de 12/12 h', 'Segundo remédio|Tomar 1 comprimido']);
assert.ok(await pg.locator('#presc-edit-banner').isHidden()); assert.ok(await caixaAbaixo());
step('modo guiado: editar acontece no próprio lugar (mantém a ordem); Esc cancela e o item volta como estava');

await pg.click('#presc-entry-toggle [data-m="classica"]');
assert.ok(!(await caixaAbaixo())); assert.ok(await pg.locator('#input-med-usage').isVisible());
await pg.click('#presc-entry-toggle [data-m="guiada"]');
assert.ok(await caixaAbaixo()); assert.ok(await pg.locator('#input-med-usage').isHidden());
await pg.evaluate(() => { const m = window.__prescricao.modal; m.items = []; m.refreshList(); });
step('interruptor Entrada Guiada | Clássica alterna a posição e o painel');

// Atestado a partir da receita: mesma identificação do paciente, página inteira, voltar devolve a receita como estava
await pg.evaluate(() => { const m = window.__prescricao.modal; m.items = [{ name: 'Dipirona 500 mg', usage: '1 cp se dor', total: '10 comprimidos' }]; m.refreshList(); });
await pg.click('#btn-open-cert');
await pg.locator('#cert-patient-name').waitFor();
assert.equal(await pg.inputValue('#cert-patient-name'), 'José da Conceição');
assert.equal(await pg.inputValue('#cert-patient-weight'), '18');
assert.equal(await pg.inputValue('#cert-patient-allergies'), 'dipirona');
assert.ok(await pg.evaluate(() => document.body.classList.contains('cert-page-on') && getComputedStyle(document.getElementById('presc-modal-overlay')).display === 'none'));
await pg.evaluate(() => document.getElementById('presc-modal-overlay').click()); await pg.waitForTimeout(100);
assert.equal(await pg.locator('#presc-modal-overlay').count(), 1, 'clique fora não fecha a receita em página inteira');
assert.ok(await pg.locator('#cert-thin-bar').isHidden());
await pg.setViewportSize({ width: 1100, height: 520 });   // janela baixa: a página rola e a identificação sai de vista
await pg.waitForTimeout(150);
await pg.waitForFunction(() => { window.scrollTo(0, document.body.scrollHeight); return !document.getElementById('cert-thin-bar').hidden; });
assert.match(await pg.locator('#cert-thin-bar').textContent(), /José da Conceição.*18 kg.*dipirona/);
await pg.waitForFunction(() => { const f = document.getElementById('cert-sticky-bottom').getBoundingClientRect(); return f.bottom <= innerHeight + 1 && f.top > innerHeight / 2; });
await pg.click('#btn-close-cert-modal');
await pg.setViewportSize({ width: 1100, height: 900 });
await pg.locator('#presc-name').waitFor({ state: 'visible' });
assert.ok(await pg.evaluate(() => !document.body.classList.contains('cert-page-on') && window.__prescricao.modal.items.length === 1));
assert.equal(await pg.inputValue('#presc-name'), 'José da Conceição');
await pg.evaluate(() => { const m = window.__prescricao.modal; m.items = []; m.refreshList(); });
step('atestado a partir da receita: página inteira com o paciente atendido e a barra fina; Voltar devolve a receita intacta');

// Esquema do tratamento para o paciente: quadro do dia + linha do tempo, a partir da posologia em blocos da receita
await pg.evaluate(() => {
  window.open = (...a) => ({ document: { open() {}, write(h) { window.__ultimoHtml = h; }, close() {} }, focus() {}, print() {}, close() {} });
  const m = window.__prescricao.modal;
  m.items = [
    { name: 'Amoxicilina 500 mg', usage: '1 cápsula de 8/8 horas por 7 dias.', posology: { dose: { qty: '1', unit: 'cápsula' }, frequency: { kind: 'interval', value: '8' }, duration: { value: '7', unit: 'dias' }, timing: 'apos_refeicoes' } },
    { name: 'Losartana 50 mg', usage: '1 comprimido pela manhã.', catalog: { therapeutic_class: 'C09C - Antagonistas da Angiotensina II' }, posology: { dose: { qty: '1', unit: 'comprimido' }, frequency: { kind: 'daily', value: '1' }, duration: { value: '', unit: 'continuo' } } },
    { name: 'Pomada X', usage: 'Passar na lesão à noite.' },
  ];
  m.refreshList(); window.__ultimoHtml = '';
});
assert.ok(await pg.locator('#btn-open-plano').isVisible());
await pg.click('#btn-open-plano');
await pg.locator('#plano-overlay').waitFor();
assert.equal(await pg.inputValue('[data-fin="1"]'), 'Controlar a pressão e proteger o coração', 'finalidade sugerida pela classe');
assert.equal(await pg.inputValue('[data-fin="0"]'), '', 'sem classe: em branco');
await pg.fill('[data-fin="0"]', 'Tratar a infecção da garganta');
await pg.fill('#plano-retorno-txt', '21/12/2030'); await pg.fill('#plano-exames', 'hemograma e glicemia');
await pg.click('#plano-imprimir');
await pg.waitForFunction(() => /Seu tratamento/.test(window.__ultimoHtml || ''));
const htmlPlano = await pg.evaluate(() => window.__ultimoHtml);
assert.match(htmlPlano, /Quando tomar, no dia a dia/); assert.match(htmlPlano, /Amoxicilina 500 mg/); assert.match(htmlPlano, /06h · 14h|06h/);
assert.match(htmlPlano, /Para: Tratar a infecção da garganta/); assert.match(htmlPlano, /Para: Controlar a pressão/); assert.match(htmlPlano, /uso contínuo, sem data para parar/); assert.match(htmlPlano, /Passar na lesão à noite/); assert.match(htmlPlano, /Retorno:/); assert.match(htmlPlano, /21\/12\/2030/); assert.match(htmlPlano, /Exames para levar:<\/b> hemograma e glicemia/);

// LME (medicamento de alto custo do SUS): botão na receita; só os itens com selo LME entram; imprime o formulário oficial de fundo
await pg.evaluate(() => {
  window.open = (...a) => ({ document: { open() {}, write(h) { window.__ultimoHtml = h; }, close() {} }, focus() {}, print() {}, close() {} });
  const m = window.__prescricao.modal;
  m.items = [{ name: 'Humira 40 mg', usage: '1 caneta a cada 15 dias', total: '2 canetas', catalog: { ativos_ids: ['a_adalimumabe'] } }, { name: 'Dipirona 500 mg', usage: '1 cp se dor', total: '10 comprimidos' }];
  m.refreshList(); window.__ultimoHtml = '';
});
assert.ok(await pg.locator('#btn-open-lme').isVisible());
await pg.click('#btn-open-lme');
await pg.locator('#lme-overlay').waitFor();
assert.equal(await pg.inputValue('#lme-nome'), 'JOSÉ DA CONCEIÇÃO');   // nome na impressão: MAIÚSCULAS (padrão do médico)
assert.equal(await pg.inputValue('#lme-med-0'), 'Humira 40 mg');
assert.equal(await pg.inputValue('#lme-med-1'), '', 'Dipirona não é LME: fica fora');
await pg.fill('#lme-q-0-0', '2'); await pg.click('#lme-repetir');
assert.equal(await pg.inputValue('#lme-q-0-5'), '2');
// documentos exigidos: ficha da SES-SP do adalimumabe; o CID digitado escolhe a condição
assert.ok(await pg.locator('#lme-ficha option').count() >= 5);
await pg.fill('#lme-cid', 'M07.0');
assert.match(await pg.locator('#lme-ficha option:checked').textContent(), /Artrite Psoriásica \(1A\)/);
assert.match(await pg.locator('#lme-fichas').textContent(), /Termo de Esclarecimento/);
await pg.selectOption('#lme-quando', 'renovacao');
assert.ok(await pg.locator('#lme-fichas .cf-lista').isVisible());
await pg.locator('#lme-fichas [data-cid="M07.3"]').click();
assert.equal(await pg.inputValue('#lme-cid'), 'M07.3'); assert.equal(await pg.inputValue('#lme-diag'), 'Artrite Psoriásica');
await pg.evaluate(() => { window.__ultimoHtml = ''; });
await pg.click('#lme-lista-imp');
await pg.waitForFunction(() => /Documentos para a renovação/.test(window.__ultimoHtml || ''));
await pg.evaluate(() => { window.__ultimoHtml = ''; });
await pg.fill('#lme-cid', 'M05.8'); await pg.fill('#lme-anam', 'Artrite reumatoide ativa'); await pg.selectOption('#lme-trat', 'SIM');
assert.ok(await pg.locator('#lme-trat-rel').isVisible());
await pg.fill('#lme-trat-rel', 'Metotrexato 20 mg/sem'); await pg.selectOption('#lme-raca', 'Parda');
globalThis.__ultimaPergunta = '';
await pg.click('#lme-print');   // campos obrigatórios em branco: pergunta (o teste confirma) e imprime
await pg.waitForFunction(() => /lme-6m/.test(window.__ultimoHtml || ''));
const htmlLme = await pg.evaluate(() => window.__ultimoHtml);
assert.match(globalThis.__ultimaPergunta, /Campos obrigatórios em branco[\s\S]*4 - Nome da mãe/);
assert.match(htmlLme, /lme-6m\.png/); assert.match(htmlLme, /Humira 40 mg/); assert.match(htmlLme, /M05\.8/); assert.match(htmlLme, /Metotrexato 20 mg\/sem/);
await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
assert.equal(await pg.locator('#lme-overlay').count(), 0, 'Esc fecha só a janela do LME');
assert.ok(await pg.locator('#presc-name').isVisible());
await pg.evaluate(() => { const m = window.__prescricao.modal; m.items = []; m.refreshList(); window.__ultimoHtml = ''; });
step('LME a partir da receita: só itens com selo LME, aviso de obrigatórios, impressão com o formulário de fundo');

await pg.fill('#presc-weight', '19');
await pg.evaluate(() => { const m = window.__prescricao.modal; m.items = [{ name: 'Amoxicilina 500 mg cápsula', usage: 'Tomar 1 cápsula de 8/8 h por 7 dias', total: '21 cápsulas' }]; return m.copyPrescriptionText(); });
await pg.waitForTimeout(400);
assert.equal((await fs_('user_profiles/u1/receitas_emitidas/')).length, 0);
step('copiar texto NÃO cria receita nova no histórico');

// Só imprimir grava no histórico (o botão de imprimir chama notifyIssued('impressa'))
await pg.evaluate(() => window.__prescricao.modal.notifyIssued('impressa', { tipos: [] }));
await pg.waitForFunction(() => [...globalThis.__fs.keys()].some(k => k.startsWith('user_profiles/u1/receitas_emitidas/')));
const rec = await pg.evaluate(() => [...globalThis.__fs.entries()].filter(([k]) => k.includes('receitas_emitidas'))[0][1]);
assert.equal(rec.pacienteNome, 'José da Conceição');
assert.equal(rec.acao, 'impressa');
assert.match(rec.texto, /1\. Amoxicilina 500 mg cápsula/);
assert.equal(rec.localNome, 'Consultório Centro');
await pg.waitForFunction(() => [...globalThis.__fs.values()].some(v => v.name === 'José da Conceição' && v.weight === '19'));
step('imprimir grava a receita no histórico e atualiza o peso do paciente');

await pg.evaluate(() => window.__prescricao.modal.notifyIssued('impressa', { tipos: [] }));
await pg.waitForTimeout(300);
assert.equal((await fs_('user_profiles/u1/receitas_emitidas/')).length, 1);
step('repetir a ação na mesma receita não duplica o histórico');

await pg.click('#btn-close-modal');
assert.ok(await pg.evaluate(() => !document.body.classList.contains('presc-page-on') && getComputedStyle(document.querySelector('main#conteudo')).display !== 'none'));   // voltar restaura o módulo
await aba('Receita');   // o banco em memória não sobrevive a recarregar a página; trocar de aba já busca tudo de novo
await aba('Pacientes'); await abrirPac('José');
await pg.locator('details.hist').waitFor();
assert.match(await pg.locator('details.hist').textContent(), /Impressa[\s\S]*Amoxicilina 500 mg cápsula/);
await abrirPac('Maria');
assert.match(await pg.locator('section.card').last().textContent(), /Nenhuma receita emitida ainda/);
await aba('Receita');
await pg.locator('details.hist').first().waitFor();
assert.match(await pg.locator('details.hist').first().textContent(), /José da Conceição/);
step('histórico aparece no paciente certo e em "Últimas receitas"');

await aba('Receita'); await pg.click('#btn-nova-receita');
await pg.locator('#presc-name').waitFor();
assert.equal(await pg.inputValue('#presc-name'), '');
await pg.type('#presc-name', 'jose conc');
await pg.locator('#presc-patient-lookup [data-i]').first().waitFor();
assert.match(await pg.locator('#presc-patient-lookup').textContent(), /José da Conceição/);
assert.doesNotMatch(await pg.locator('#presc-patient-lookup').textContent(), /CPF/);   // escondido por padrão
await pg.locator('#presc-patient-lookup [data-olho]').dispatchEvent('mousedown');       // olho: mostra os dados pessoais
assert.match(await pg.locator('#presc-patient-lookup').textContent(), /José da Conceição[\s\S]*CPF 529\.982\.247-25/);
await pg.locator('#presc-patient-lookup [data-i]').first().dispatchEvent('mousedown');
assert.equal(await pg.inputValue('#presc-name'), 'José da Conceição');
assert.equal(await pg.inputValue('#presc-cpf'), '529.982.247-25');
assert.equal(await pg.inputValue('#presc-weight'), '19');
assert.equal(await pg.inputValue('#presc-gender'), 'Masculino');
assert.match(await pg.locator('#presc-age').textContent(), /anos/);
assert.equal(await pg.inputValue('#presc-dob-txt'), '10/02/2020');   // o campo digitável acompanha o escolhido
assert.notEqual(await pg.evaluate(() => window.__prescricao.modal.patientData.id), 'novo');
step('campo Nome busca pacientes cadastrados e preenche os dados ao escolher');
await pg.fill('#presc-name', 'Paciente Avulso');
assert.equal(await pg.evaluate(() => window.__prescricao.modal.patientData.id), 'novo');
assert.equal(await pg.inputValue('#presc-cpf'), ''); assert.equal(await pg.inputValue('#presc-weight'), '');
step('mudar o nome depois de escolher solta o vínculo e limpa os dados do paciente anterior');
await pg.evaluate(() => { const m = window.__prescricao.modal; m.items = [{ name: 'Dipirona 500 mg', usage: '1 cp se dor', total: '10 comprimidos' }]; return m.notifyIssued('impressa', { tipos: [] }); });
await pg.waitForFunction(() => [...globalThis.__fs.values()].some(v => v.name === 'Paciente Avulso'));
const novoPac = await pg.evaluate(() => [...globalThis.__fs.entries()].find(([, v]) => v.name === 'Paciente Avulso'));
assert.equal(novoPac[1].cpf, ''); assert.equal(novoPac[1].birthdate, '');
await pg.waitForFunction((id) => [...globalThis.__fs.values()].some(v => v.pacienteNome === 'Paciente Avulso' && v.pacienteId === id), novoPac[0].split('/').pop());
step('receita com nome avulso: ao confirmar, cadastra o paciente só com o nome e liga o histórico a ele');
await pg.evaluate(() => window.__prescricao.modal.notifyIssued('impressa', { tipos: [] }));
await pg.waitForTimeout(1200);
assert.equal((await fs_('user_profiles/u1/pacientes/')).length, 15);
step('mesma receita de novo não pergunta nem cadastra outra vez');
await pg.click('#btn-close-modal');
await aba('Pacientes'); await abrirPac('Paciente Avulso');
await pg.locator('details.hist').waitFor();
await pg.fill('#pc-cpf', '529.982.247-25'); await pg.click('#btn-salvar-pac');
await pg.locator('#btn-receita-pac').waitFor();
step('cadastro criado só com o nome pode ser completado depois');

// --- Modelos pessoais: do usuário, com exportação e importação ---
await aba('Receita'); await pg.click('#btn-nova-receita');
await pg.locator('#presc-name').waitFor();
await pg.evaluate(() => { const m = window.__prescricao.modal; m.items = [{ name: 'Amoxicilina 500 mg cápsula', usage: 'Tomar 1 cápsula de 8/8 h por 7 dias', total: '21 cápsulas' }]; m.handleSaveTemplate(); });
assert.equal(await pg.locator('#inline-template-scope option').count(), 1);   // sem unidade não há modelo "Clínica"
await pg.fill('#inline-template-name', 'Infecção leve'); await pg.click('#btn-inline-confirm');
await pg.waitForFunction(() => [...globalThis.__fs.keys()].some(k => k.startsWith('user_profiles/u1/modelos_receita/')));
step('modelo pessoal fica no perfil do usuário (vale em qualquer módulo)');

await pg.evaluate(() => window.__prescricao.modal.openTemplateManager());
const [baixado] = await Promise.all([pg.waitForEvent('download'), pg.click('#btn-export-templates')]);
const arquivo = JSON.parse(fs.readFileSync(await baixado.path(), 'utf8'));
assert.equal(arquivo.formato, 'regexmed-modelos-receita');
assert.deepEqual(arquivo.modelos.map(m => m.name), ['Infecção leve']);
step('exportar baixa um arquivo com os modelos pessoais');

await pg.setInputFiles('#input-import-templates', { name: 'm.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(arquivo)) });
await pg.waitForFunction(() => [...globalThis.__fs.keys()].filter(k => k.startsWith('user_profiles/u1/modelos_receita/')).length === 2);
const nomesModelos = await pg.evaluate(() => [...globalThis.__fs.entries()].filter(([k]) => k.includes('modelos_receita')).map(([, v]) => v.name).sort());
assert.deepEqual(nomesModelos, ['Infecção leve', 'Infecção leve (2)']);
step('importar grava como modelo pessoal e não sobrescreve nome repetido');

await pg.setInputFiles('#input-import-templates', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"qualquer":"coisa"}') });
await pg.waitForTimeout(500);
assert.equal((await fs_('user_profiles/u1/modelos_receita/')).length, 2);
step('arquivo que não é do sistema é recusado sem gravar nada');
await pg.evaluate(() => document.getElementById('template-manager-overlay')?.remove());
await pg.click('#btn-close-templates');
await pg.click('#btn-close-modal');

// Copiar/imprimir sem nome do paciente é bloqueado
await aba('Receita'); await pg.click('#btn-nova-receita');
await pg.locator('#presc-name').waitFor();
const antes = (await fs_('user_profiles/u1/receitas_emitidas/')).length;
await pg.evaluate(() => { window.__prescricao.modal.items = [{ name: 'Dipirona 500 mg', usage: '1 cp se dor', total: '10 comprimidos' }]; window.__prescricao.modal.refreshList(); });
await pg.evaluate(() => window.__prescricao.modal.copyPrescriptionText());
await pg.waitForTimeout(400);
assert.equal((await fs_('user_profiles/u1/receitas_emitidas/')).length, antes);
assert.ok(await pg.evaluate(() => document.getElementById('presc-name').classList.contains('border-red-400')));
step('copiar sem nome do paciente é bloqueado e não grava no histórico');

// Modo teste: liberado sem nome, não grava histórico nem cadastra paciente
const pacsAntes = (await fs_('user_profiles/u1/pacientes/')).length;
await pg.check('#presc-test-mode');
assert.equal(await pg.evaluate(() => window.__prescricao.modal.ensureRequirements()), true);
await pg.evaluate(() => window.__prescricao.modal.notifyIssued('impressa', { tipos: [] }));
await pg.waitForTimeout(500);
assert.equal((await fs_('user_profiles/u1/receitas_emitidas/')).length, antes);
assert.equal((await fs_('user_profiles/u1/pacientes/')).length, pacsAntes);
await pg.uncheck('#presc-test-mode');
assert.equal(await pg.evaluate(() => window.__prescricao.modal.ensureRequirements()), false);
step('modo teste libera a receita sem nome do paciente e não grava nada; desligado, volta a exigir o nome');
await pg.click('#btn-close-modal');

// Paginação: 12 receitas a mais para o José -> 10 por página
await pg.evaluate(() => {
    const jose = [...globalThis.__fs.entries()].find(([k, v]) => k.includes('/pacientes/') && v.name === 'José da Conceição')[0].split('/').pop();
    for (let i = 0; i < 12; i++) globalThis.__fs.set(`user_profiles/u1/receitas_emitidas/fake${i}`, { pacienteId: jose, pacienteNome: 'José da Conceição', acao: 'impressa', tipos: [], localNome: '', itens: [{ name: 'Item ' + i, usage: 'u' }], texto: '1. Item ' + i, emitida_em_ms: 1000 + i });
});
await aba('Receita'); await aba('Pacientes'); await abrirPac('José');
await pg.locator('[data-pager="historico"]').waitFor();
assert.equal(await pg.locator('details.hist').count(), 10);
assert.match(await pg.locator('[data-pager="historico"]').textContent(), /1–10 de 13/);
await pg.click('[data-pag="historico:2"]');
assert.equal(await pg.locator('details.hist').count(), 3);
assert.ok(await pg.locator('[data-pag="historico:3"]').isDisabled());
await aba('Receita');
assert.equal(await pg.locator('details.hist').count(), 10);
assert.ok(await pg.locator('[data-pager="recentes"]').count() === 1);
step('histórico paginado de 10 em 10 (no paciente e em "Últimas receitas")');

// Reimprimir: reabre a receita emitida, com o paciente e os itens, pronta para imprimir
await pg.locator('details.hist summary').first().click();
await pg.locator('[data-reimprimir]').first().click();
await pg.locator('#presc-name').waitFor();
assert.ok((await pg.inputValue('#presc-name')).length > 0);
const reit = await pg.evaluate(() => window.__prescricao.modal.items.map(i => i.name + '|' + i.usage));
assert.ok(reit.length >= 1 && reit.every(x => x.includes('|')));
assert.ok(await pg.locator('#btn-print').isVisible());
await pg.click('#btn-close-modal');
step('reimprimir reabre a receita emitida (paciente e itens) pronta para imprimir');

// Atestado do médico: editor com nome do paciente, período por extenso, histórico ao imprimir, reimprimir e modo teste
await pg.evaluate(() => { window.__aberturas = []; window.open = (...a) => { window.__aberturas.push(a); return { document: { open() {}, write(h) { window.__ultimoHtml = h; }, close() {} }, focus() {}, print() {}, close() {} }; }; });
// Documentos personalizados: curva glicêmica e curva pressórica (grade em branco, histórico, reimprimir)
await aba('Documentos');
assert.equal(await pg.locator('[data-doc-novo]').count(), 3);
await pg.click('[data-doc-novo="curva-glicemica"]');
await pg.fill('#doc-paciente', 'Maria Souza');
await pg.fill('#doc-dias', '3');
await pg.click('#btn-doc-imprimir');
await pg.waitForFunction(() => [...globalThis.__fs.keys()].some(k => k.startsWith('user_profiles/u1/documentos_emitidos/')));
const htmlGlic = await pg.evaluate(() => window.__ultimoHtml);
assert.match(htmlGlic, /CURVA GLICÊMICA/); assert.match(htmlGlic, /MARIA SOUZA/); assert.equal((htmlGlic.match(/<tr style="height/g) || []).length, 3);
step('documentos: curva glicêmica imprime a grade de 3 dias com o paciente e grava no histórico');
await pg.click('#btn-doc-voltar');
await pg.click('[data-doc-novo="curva-pressorica"]');
await pg.fill('#doc-paciente', 'Maria Souza');
await pg.click('#btn-doc-imprimir');
await pg.waitForFunction(() => [...globalThis.__fs.keys()].filter(k => k.startsWith('user_profiles/u1/documentos_emitidos/')).length === 2);
assert.match(await pg.evaluate(() => window.__ultimoHtml), /CURVA PRESSÓRICA/);
await pg.click('#btn-doc-voltar');
assert.equal(await pg.locator('details.hist').count(), 2);
await pg.locator('details.hist > summary').first().click();
await pg.locator('[data-reimprimir-doc]').first().click();
await pg.locator('#doc-paciente').waitFor();
assert.equal(await pg.inputValue('#doc-paciente'), 'Maria Souza');
step('documentos: curva pressórica emitida, histórico com 2 e reimprimir reabre o formulário');
await pg.click('#btn-doc-voltar');
await pg.click('[data-doc-novo="acompanhamento-glicemia-pa"]');
await pg.fill('#doc-paciente', 'Maria Souza');
await pg.fill('#doc-dias', '4');
await pg.click('#btn-doc-imprimir');
await pg.waitForFunction(() => /ACOMPANHAMENTO DE GLICEMIA E PRESSÃO ARTERIAL/.test(window.__ultimoHtml || ''));
assert.equal(((await pg.evaluate(() => window.__ultimoHtml)).match(/<tr style="height/g) || []).length, 4);
step('documentos: folha de glicemia e pressão juntas imprime a grade de 4 dias');
await pg.evaluate(() => { window.__ultimoHtml = ''; window.__aberturas = []; });   // o passo do atestado espera uma impressão nova
// Laudos de ultrassonografia: abrir exame, marcar alterado, medidas, sugerir impressão, imprimir, histórico, reimprimir
await aba('Laudos de exames');
await pg.click('[data-us-novo="tireoide"]');
await pg.click('#btn-us-imprimir');   // sem nome: avisa e não imprime
assert.equal(await pg.evaluate(() => window.__ultimoHtml), '');
await pg.fill('#us-paciente', 'Maria Souza');
await pg.click('#btn-us-imprimir');   // sem impressão diagnóstica
assert.ok((await pg.locator('.aviso').first().textContent()).includes('impressão diagnóstica'));
await pg.click('[data-us-estado="lobo_direito"][value="alterado"]');
await pg.check('[data-us-opcao="lobo_direito:nodulo"]');
await pg.fill('[data-us-medida="lobo_direito:comp"]', '5');
await pg.fill('[data-us-medida="lobo_direito:larg"]', '2');
await pg.fill('[data-us-medida="lobo_direito:ap"]', '2');
assert.match(await pg.locator('[data-us-calc]').first().textContent(), /9,6 mL/);
assert.equal(await pg.inputValue('#us-paciente'), 'Maria Souza');
await pg.click('#btn-us-sugerir');
assert.match(await pg.inputValue('#us-impressao'), /Nódulo no lobo direito/);
await pg.click('#btn-us-imprimir');
await pg.waitForFunction(() => [...globalThis.__fs.keys()].some(k => k.startsWith('user_profiles/u1/laudos_us/')));
const htmlUs = await pg.evaluate(() => window.__ultimoHtml);
assert.match(htmlUs, /ULTRASSONOGRAFIA DE TIREOIDE/i); assert.match(htmlUs, /MARIA SOUZA/); assert.match(htmlUs, /IMPRESSÃO DIAGNÓSTICA/);
await pg.click('#btn-us-voltar');
await pg.locator('details.hist > summary').first().click();
await pg.locator('[data-reimprimir-us]').first().click();
await pg.locator('#us-paciente').waitFor();
assert.equal(await pg.inputValue('#us-paciente'), 'Maria Souza');
assert.equal(await pg.isChecked('[data-us-opcao="lobo_direito:nodulo"]'), true);
// Reimpressão sem mudança não grava laudo novo; "Revisar e editar" abre a folha editável e imprime o texto editado
const nLaudos = await pg.evaluate(() => [...globalThis.__fs.keys()].filter(k => k.startsWith('user_profiles/u1/laudos_us/')).length);
await pg.click('#btn-us-imprimir');
await pg.waitForTimeout(400);
assert.equal(await pg.evaluate(() => [...globalThis.__fs.keys()].filter(k => k.startsWith('user_profiles/u1/laudos_us/')).length), nLaudos);
await pg.click('#btn-us-revisar');
const fr = pg.frameLocator('#us-rev-frame');
await fr.locator('.content-text').waitFor();
await pg.waitForFunction(() => document.getElementById('us-rev-frame')?.contentDocument?.body?.getAttribute('contenteditable') === 'true');
await fr.locator('.content-text p').first().evaluate(e => { e.textContent = 'TEXTO EDITADO NA REVISAO'; });
await pg.click('#us-rev-imprimir');
await pg.waitForFunction(() => /TEXTO EDITADO NA REVISAO/.test(window.__ultimoHtml || ''));
step('laudos US: tireoide com nódulo e volume calculado, impressão sugerida, imprime, grava e reimprime');
// Laudos US: nódulo estruturado e comparação com o exame anterior da mesma paciente
await pg.click('#btn-us-voltar');
await pg.click('[data-us-novo="tireoide"]');
await pg.fill('#us-paciente', 'Maria Souza');
await pg.click('[data-us-estado="lobo_direito"][value="alterado"]');
await pg.fill('[data-us-medida="lobo_direito:comp"]', '6');
await pg.fill('[data-us-medida="lobo_direito:larg"]', '3');
await pg.fill('[data-us-medida="lobo_direito:ap"]', '3');
await pg.waitForFunction(() => /Volume estimado/.test(document.getElementById('us-comparacao')?.textContent || ''));
const cmpUs = await pg.locator('#us-comparacao').textContent();
assert.match(cmpUs, /9,6/); assert.match(cmpUs, /25,9/); assert.match(cmpUs, /\+16,3 mL/);
await pg.click('[data-us-les-add="lobo_direito"]');
await pg.fill('[data-us-les="lobo_direito:0:local"]', 'terço médio');
await pg.fill('[data-us-les="lobo_direito:0:comp"]', '12');
assert.equal(await pg.inputValue('[data-us-les="lobo_direito:0:local"]'), 'terço médio');
assert.equal(await pg.inputValue('[data-us-medida="lobo_direito:comp"]'), '6');
step('laudos US: nódulo estruturado (local e medidas) e comparação com o exame anterior da paciente');
// Laudos US: mamas com o léxico do BI-RADS 2013 na lista de nódulos
await pg.click('#btn-us-voltar');
await pg.locator('[data-us-novo="mamas"]').click();
await pg.fill('#us-paciente', 'Maria Souza');
await pg.click('[data-us-estado="mama_direito"][value="alterado"]');
await pg.click('[data-us-les-add="mama_direito"]');
await pg.selectOption('[data-us-lex="mama_direito:0:forma"]', 'oval');
await pg.selectOption('[data-us-lex="mama_direito:0:orientacao"]', 'paralela');
await pg.check('[data-us-lex-m="mama_direito:0:circunscrita"]');
await pg.fill('[data-us-les="mama_direito:0:comp"]', '10');
assert.equal(await pg.inputValue('[data-us-lex="mama_direito:0:forma"]'), 'oval');
step('laudos US: léxico BI-RADS 2013 (forma, orientação, margem) na lesão da mama');
await pg.evaluate(() => { window.__ultimoHtml = ''; window.__aberturas = []; });
// Laudos US: modelo pessoal (copiar para editar, validar, salvar, usar, imprimir, histórico guarda cópia, excluir)
await pg.click('#btn-us-voltar');
await pg.locator('[data-usm-copiar="tireoide"]').click();
await pg.fill('#ml-titulo', '');
await pg.click('#btn-ml-salvar');
assert.ok((await pg.locator('.aviso').first().textContent()).includes('Dê um título'));
await pg.fill('#ml-titulo', 'Minha tireoide');
await pg.fill('[data-ml-orgao="0:normal"]', 'Lobo direito sem particularidades (frase minha).');
await pg.click('#btn-ml-salvar');
await pg.waitForFunction(() => [...globalThis.__fs.keys()].some(k => k.startsWith('user_profiles/u1/modelos_laudo_us/')));
await pg.locator('[data-usm-usar]').first().click();
await pg.fill('#us-paciente', 'Maria Souza');
assert.match(await pg.locator('.card').first().textContent(), /Lobo direito sem particularidades \(frase minha\)/);
await pg.fill('#us-impressao', 'Sem alterações.');
await pg.click('#btn-us-imprimir');
await pg.waitForFunction(() => [...globalThis.__fs.entries()].some(([k, v]) => k.startsWith('user_profiles/u1/laudos_us/') && v.modelo?.titulo === 'Minha tireoide'));
assert.match(await pg.evaluate(() => window.__ultimoHtml), /frase minha/);
await pg.click('#btn-us-voltar');
await pg.locator('[data-usm-excluir]').first().click();
await pg.waitForFunction(() => ![...globalThis.__fs.keys()].some(k => k.startsWith('user_profiles/u1/modelos_laudo_us/')));
step('laudos US: modelo pessoal copiado, editado, usado e impresso; histórico guarda a cópia; excluir');
// Laudos US obstétrico: datação (DPP pela DUM e pelo 1º USG) e posição nos centis atualizam ao digitar
await pg.locator('[data-us-novo="obstetrico-2-3-trimestre"]').click();
await pg.locator('#us-data').waitFor();
await pg.evaluate(() => { const i = document.getElementById('us-data'); i.value = '2026-06-01'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
await pg.evaluate(() => { const i = document.querySelector('[data-us-medida="datacao:dum"]'); i.value = '2026-01-10'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
await pg.waitForFunction(() => /DPP pela DUM: 17\/10\/2026/.test(document.querySelector('[data-us-calc="datacao:dpp_dum"]')?.textContent || ''));
assert.match(await pg.locator('[data-us-calc="datacao:ig_dum"]').textContent(), /20s 2d/);
await pg.fill('[data-us-medida="biometria:hc"]', '26,04');
await pg.fill('[data-us-medida="biometria:ig_ref_sem"]', '28');
await pg.fill('[data-us-medida="biometria:ig_ref_dias"]', '0');
await pg.waitForFunction(() => /no P50/.test(document.querySelector('[data-us-calc="biometria:centil_hc"]')?.textContent || ''));
step('laudos US: obstetrícia calcula DPP pela DUM e posição nos centis na tela');
await pg.click('#btn-us-voltar');
// Laudos de exames: sub-abas por categoria (RX só com Meus modelos; modelo fica na categoria certa)
await pg.selectOption('#us-filtro-esp', 'urologia');
const cardUro = (await pg.locator('.locais .local').allTextContents()).join(' ');
assert.match(cardUro, /bolsa escrotal/i); assert.doesNotMatch(cardUro, /tireoide/i);
await pg.selectOption('#us-filtro-esp', '');
assert.match((await pg.locator('.locais .local').allTextContents()).join(' '), /tireoide/i);
// RX: modelos prontos osteoarticulares (OMS); laudo de joelho com fratura sai em texto corrido
await pg.click('[data-modlaudo="rx"]');
assert.match(await pg.locator('.card').first().textContent(), /Radiografia de joelho/);
await pg.click('[data-us-novo="rx-joelho"]');
await pg.fill('#us-paciente', 'Maria Souza');
await pg.click('[data-us-estado="joelho_direito"][value="alterado"]');
await pg.check('[data-us-opcao="joelho_direito:fratura_desviada"]');
assert.match(await pg.locator('.card').first().textContent(), /Fratura com desvio/);
assert.match(await pg.locator('h2').first().textContent(), /Radiografia de joelho \(bilateral\)/);
await pg.check('[data-us-lado][value="esquerdo"]');
assert.match(await pg.locator('h2').first().textContent(), /Radiografia de joelho \(esquerdo\)/);
assert.equal(await pg.locator('[data-us-estado="joelho_direito"][value="nao"]').isChecked(), true);
await pg.check('[data-us-lado][value="bilateral"]');
assert.match(await pg.locator('h2').first().textContent(), /\(bilateral\)/);
await pg.click('#btn-us-voltar');
// ECG: valores em mm viram ms, critérios da diretriz geram sugestões e "Aplicar" marca as estruturas
await pg.click('[data-modlaudo="ecg"]');
await pg.click('[data-us-novo="ecg-repouso"]');
await pg.fill('#us-paciente', 'Maria Souza');
await pg.fill('[data-ecg="fc"]', '45');
await pg.fill('[data-ecg="pr"]', '5.5');
await pg.waitForFunction(() => /Bradicardia sinusal/.test(document.querySelector('#ecg-analise')?.textContent || '') && /bloqueio atrioventricular de 1º grau/i.test(document.querySelector('#ecg-analise')?.textContent || ''));
await pg.click('#btn-ecg-aplicar');
assert.equal(await pg.locator('[data-us-estado="onda_p_pr"][value="alterado"]').isChecked(), true);
assert.equal(await pg.inputValue('[data-us-medida="onda_p_pr:pr"]'), '220');
await pg.check('[data-ecg-papel][value="0"]');
assert.equal(await pg.inputValue('[data-ecg="pr"]'), '220');
await pg.locator('summary', { hasText: 'Ajuda para o eixo do QRS' }).click();
await pg.fill('[data-eixo="qdi"]', '4'); await pg.fill('[data-eixo="qavf"]', '-10');
await pg.waitForFunction(() => /≈ −68°/.test(document.querySelector('#ecg-eixo-box')?.textContent || '') && /fora de −30° a \+90°/.test(document.querySelector('#ecg-eixo-box')?.textContent || ''));
assert.equal(await pg.inputValue('[data-us-medida="eixo:eixo_qrs"]'), '-68');
assert.equal(await pg.inputValue('[data-ecg="eixo_qrs"]'), '-68');
await pg.locator('summary', { hasText: 'Minicalculadora de frequência' }).click();
await pg.fill('[data-fc="rrmm"]', '20');
await pg.waitForFunction(() => /75 bpm/.test(document.querySelector('#ecg-fc-box')?.textContent || ''));
assert.equal(await pg.inputValue('[data-us-medida="ritmo:fc"]'), '75');
assert.equal(await pg.inputValue('[data-ecg="fc"]'), '75');
step('laudos ECG: minicalculadora de frequência cardíaca pelo RR e cópia para os campos');
// as entradas das ajudas ficam guardadas: redesenhar o laudo (troca de unidade) não apaga nada
await pg.check('[data-ecg-papel][value="1"]');
assert.equal(await pg.inputValue('[data-eixo="qdi"]'), '4'); assert.equal(await pg.inputValue('[data-eixo="qavf"]'), '-10'); assert.equal(await pg.inputValue('[data-fc="rrmm"]'), '20');
assert.equal(await pg.inputValue('[data-ecg="eixo_qrs"]'), '-68'); assert.equal(await pg.inputValue('[data-us-medida="eixo:eixo_qrs"]'), '-68');
// o eixo obtido já entra nos critérios (BDAS: eixo do QRS além de −45° não é o caso aqui; só confere que o campo alimenta a análise)
await pg.fill('[data-eixo="qdi"]', '10'); await pg.fill('[data-eixo="qavf"]', '-12');
await pg.waitForFunction(() => document.querySelector('[data-ecg="eixo_qrs"]')?.value === '-50');
step('laudos ECG: ajuda calcula o eixo do QRS por DI e aVF e copia para os campos');
step('laudos ECG: mm convertidos em ms, critérios da diretriz e aplicação ao laudo');
await pg.click('#btn-us-voltar');
await pg.click('[data-modlaudo="tc"]');
assert.match(await pg.locator('.card').first().textContent(), /Ainda não há modelos prontos de tomografia/);
await pg.click('#btn-usm-novo');
assert.equal(await pg.inputValue('#ml-modalidade'), 'tc');
await pg.fill('#ml-titulo', 'Tomografia de tórax (teste)');
await pg.fill('[data-ml-orgao="0:nome"]', 'Campos pulmonares');
await pg.fill('[data-ml-orgao="0:normal"]', 'Campos pulmonares sem alterações (frase minha).');
await pg.click('#btn-ml-salvar');
await pg.waitForFunction(() => /Tomografia de tórax \(teste\)/.test(document.querySelector('.card')?.textContent || ''));
await pg.click('[data-modlaudo="us"]');
assert.doesNotMatch(await pg.locator('.card').first().textContent(), /Tomografia de tórax \(teste\)/);
await pg.click('[data-modlaudo="tc"]');
await pg.locator('[data-usm-excluir]').first().click();
await pg.waitForFunction(() => !/Tomografia de tórax \(teste\)/.test(document.querySelector('.card')?.textContent || ''));
step('laudos de exames: sub-abas por categoria (RX com modelos prontos, TC só Meus modelos, modelo próprio só na sua categoria)');
await pg.click('[data-modlaudo="us"]');
await pg.evaluate(() => { window.__ultimoHtml = ''; window.__aberturas = []; });
// Construtor de modelos próprios: criar, validar, usar, imprimir, duplicar, excluir
await aba('Documentos');
await pg.click('#btn-modelo-novo');
await pg.click('#btn-mod-salvar');
assert.ok((await pg.locator('.aviso').first().textContent()).includes('Dê um nome'));
await pg.fill('#mod-nome', 'Declaração de comparecimento própria');
await pg.fill('#mod-titulo', 'declaração de teste');
await pg.click('#btn-mod-add');
await pg.fill('[data-mod-rotulo]', 'Motivo da consulta');
await pg.click('#btn-mod-add');
await pg.locator('[data-mod-rotulo]').nth(1).fill('Retorno');
await pg.locator('[data-mod-tipo]').nth(1).selectOption('sim');
await pg.fill('#mod-corpo', 'Declaro que @{Nome do paciente} esteve em consulta por {{motivo_da_consulta}}. Retorno: {{retorno}}.');
await pg.click('#btn-mod-salvar');
await pg.waitForFunction(() => [...globalThis.__fs.keys()].some(k => k.startsWith('user_profiles/u1/modelos_documento/')));
await pg.locator('[data-modelo-usar]').first().waitFor();
await pg.click('[data-modelo-usar]');
await pg.fill('#doc-paciente', 'Carlos Lima');
await pg.fill('#doc-motivo_da_consulta', 'dor de cabeça');
await pg.locator('#doc-retorno').evaluate(e => e.click());
await pg.click('#btn-doc-imprimir');
await pg.waitForFunction(() => /DECLARAÇÃO DE TESTE/.test(window.__ultimoHtml || ''));
const htmlMod = await pg.evaluate(() => window.__ultimoHtml);
assert.match(htmlMod, /CARLOS LIMA esteve em consulta por dor de cabeça\. Retorno: Sim\./);
await pg.waitForFunction(() => [...globalThis.__fs.values()].some(v => v.tipoId === 'modelo' && v.modelo));
step('documentos: modelo próprio criado, usado e impresso com os campos preenchidos; histórico guarda cópia do modelo');
await pg.click('#btn-doc-voltar');
await pg.click('[data-modelo-duplicar]');
await pg.waitForFunction(() => [...globalThis.__fs.keys()].filter(k => k.startsWith('user_profiles/u1/modelos_documento/')).length === 2);
step('documentos: duplicar modelo');
await pg.click('#btn-modelo-exemplos');
await pg.click('[data-modelo-inicial="0"]');
await pg.waitForFunction(() => [...globalThis.__fs.values()].some(v => v.nome === 'Declaração de comparecimento' && v.campos));
assert.equal(await pg.locator('[data-modelo-inicial="0"]').isDisabled(), true);
step('documentos: modelo de exemplo é copiado para os meus modelos (e não duplica)');
await pg.evaluate(() => { window.__ultimoHtml = ''; window.__aberturas = []; });

await aba('Atestado');
await pg.fill('#at-paciente', 'José da Conceição');
await pg.click('#btn-novo-atestado');
await pg.locator('#cert-patient-name').waitFor();
assert.equal(await pg.inputValue('#cert-patient-name'), 'José da Conceição');
assert.ok(await pg.locator('#btn-open-cert-templates').isVisible());
// Modelos pessoais de atestado: salvar (sem escopo "Local"), exportar, importar e aplicar
await pg.click('#btn-save-cert-template');
assert.equal(await pg.locator('#inline-cert-scope option').count(), 1);
await pg.fill('#inline-cert-name', 'Padrão'); await pg.click('#btn-inline-cert-confirm');
await pg.waitForFunction(() => [...globalThis.__fs.keys()].some(k => k.startsWith('user_profiles/u1/modelos_atestado/')));
step('atestado: modelo pessoal fica no perfil do médico');
await pg.click('#btn-manage-cert-templates');
const [baixadoAt] = await Promise.all([pg.waitForEvent('download'), pg.click('#btn-export-cert-templates')]);
const arqAt = JSON.parse(fs.readFileSync(await baixadoAt.path(), 'utf8'));
assert.equal(arqAt.formato, 'regexmed-modelos-atestado');
assert.deepEqual(arqAt.modelos.map(m => m.name), ['Padrão']);
await pg.setInputFiles('#file-import-cert-templates', { name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(arqAt)) });
await pg.waitForFunction(() => [...globalThis.__fs.keys()].filter(k => k.startsWith('user_profiles/u1/modelos_atestado/')).length === 2);
assert.deepEqual(await pg.evaluate(() => [...globalThis.__fs.entries()].filter(([k]) => k.includes('modelos_atestado')).map(([, v]) => v.name).sort()), ['Padrão', 'Padrão (2)']);
await pg.setInputFiles('#file-import-cert-templates', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"formato":"regexmed-modelos-receita"}') });
await pg.waitForTimeout(400);
assert.equal((await fs_('user_profiles/u1/modelos_atestado/')).length, 2);
await pg.click('#btn-close-cert-manager');
step('atestado: exportar e importar modelos (nome repetido ganha (2); arquivo errado é recusado)');
await pg.locator('#cert-template-list-container .template-row').first().click();
// Busca de CID-10 opcional: soma o código ao campo
await pg.evaluate(() => { globalThis.__fs.set('official_cid10_catalog/a', { code: 'J03.9', name: 'Amigdalite aguda não especificada', search_terms: ['amigdalite'] }); });
await pg.click('#btn-toggle-cid');
await pg.fill('#cert-cid-search', 'amigdalite');
await pg.locator('#cert-cid-results div', { hasText: 'J03.9' }).click();
assert.equal(await pg.inputValue('#cert-cid'), 'J03.9');
step('atestado: busca de CID-10 por nome soma o código ao campo');
await pg.click('#btn-inc-days'); await pg.click('#btn-inc-days');
await pg.click('#btn-print-cert');
await pg.waitForFunction(() => window.__aberturas.length === 1 || !!window.__ultimoHtml);
const atest = await fs_('user_profiles/u1/atestados_emitidos/');
assert.equal(atest.length, 1);
const reg = await pg.evaluate((k) => globalThis.__fs.get(k), atest[0]);
assert.equal(reg.pacienteNome, 'José da Conceição'); assert.match(reg.texto, /3 \(TRÊS\) DIAS/); assert.match(reg.html, /@\{Dias de afastamento\}/);
assert.match(await pg.evaluate(() => window.__ultimoHtml), /JOSÉ DA CONCEIÇÃO/);   // impressão: nome em MAIÚSCULAS (padrão do médico); o histórico guarda como digitado
step('atestado: imprime com o período por extenso e grava no histórico com o paciente');

await pg.click('#btn-cancel-cert');
await pg.locator('[data-reimprimir-atest]').first().waitFor({ state: 'attached' });
await pg.locator('details.hist summary').first().click();
await pg.locator('[data-reimprimir-atest]').first().click();
await pg.locator('#cert-patient-name').waitFor();
assert.equal(await pg.inputValue('#cert-days'), '03');
await pg.click('#btn-cancel-cert');
step('reimprimir atestado reabre o texto e os parâmetros do atestado emitido');

await pg.fill('#at-paciente', ''); await pg.click('#btn-novo-atestado');
await pg.locator('#cert-patient-name').waitFor();
await pg.click('#btn-print-cert');
assert.equal((await fs_('user_profiles/u1/atestados_emitidos/')).length, 1);
await pg.check('#cert-test-mode'); await pg.click('#btn-print-cert');
assert.equal((await fs_('user_profiles/u1/atestados_emitidos/')).length, 1);
await pg.click('#btn-cancel-cert');
step('atestado sem nome é bloqueado; com modo teste imprime e não grava nada');

// campo Nome do atestado também pesquisa pacientes cadastrados
await pg.fill('#at-paciente', ''); await pg.click('#btn-novo-atestado');
await pg.locator('#cert-patient-name').waitFor();
await pg.locator('#cert-patient-name').pressSequentially('concei');
await pg.locator('#cert-patient-lookup [data-i]').first().waitFor();
await pg.locator('#cert-patient-lookup [data-i]').first().dispatchEvent('mousedown');
assert.match(await pg.inputValue('#cert-patient-name'), /Concei/);
assert.notEqual(await pg.evaluate(() => window.__prescricao.certModal.patientData.id), 'novo');
await pg.click('#btn-cancel-cert');
step('atestado: digitar o nome pesquisa e preenche o paciente cadastrado');

// Campo de paciente IGUAL em todos os lugares: mesmo mínimo, mesmas sugestões (nome parecido, olho) e Esc fecha
const checarCampoPaciente = async (campo, lista, nome) => {
  await pg.evaluate(() => { window.__prescricao.revelar = false; if (window.__prescricao.certModal) window.__prescricao.certModal.revealSensitive = false; if (window.__prescricao.modal) window.__prescricao.modal.revealSensitive = false; });
  await pg.fill(campo, 'jo');
  await pg.waitForTimeout(450);
  assert.equal(await pg.locator(lista + ' .ac-item').count(), 0, nome + ': 2 letras é pouco');
  await pg.fill(campo, 'jose conceisao');
  await pg.locator(lista + ' .ac-item', { hasText: 'José da Conceição' }).waitFor();
  assert.equal(await pg.locator(lista + ' [data-olho]').count(), 1, nome + ': tem o olho');
  assert.equal(await pg.locator(lista + ' [data-cadastrar]').count(), 1, nome + ': o botão Cadastrar paciente aparece também com resultados');
  assert.doesNotMatch(await pg.locator(lista).textContent(), /CPF/, nome + ': dados escondidos por padrão');
  await pg.press(campo, 'Escape');
  assert.equal(await pg.locator(lista + ' .ac-item').count(), 0, nome + ': Esc fecha');
  await pg.fill(campo, 'jose conceisao');
  await pg.locator(lista + ' .ac-item', { hasText: 'José da Conceição' }).first().dispatchEvent('mousedown');
  await pg.waitForTimeout(600);                                                         // a caixa não pode reabrir sozinha depois de escolher
  assert.equal(await pg.locator(lista + ' .ac-item').count(), 0, nome + ': escolher fecha a caixa e ela não volta');
  assert.equal(await pg.locator(lista + ' [data-cadastrar]').count(), 0, nome + ': rodapé também some');
};
await pg.evaluate(() => { window.__prescricao.revelar = false; });
await aba('Receita');
await pg.evaluate(() => { const b = document.getElementById('btn-nova-receita'); b.click(); b.click(); b.click(); });   // cliques repetidos enquanto carrega
await pg.locator('#presc-name').waitFor();
assert.equal(await pg.locator('#presc-test-mode').count(), 1, 'só uma receita abre');
{ const msgs = []; const f = (m) => { if (m.text().includes('Modo teste ligado')) msgs.push(1); }; pg.on('console', f);
  await pg.locator('#presc-test-mode').click(); await pg.waitForTimeout(300); await pg.locator('#presc-test-mode').click();
  pg.off('console', f); assert.equal(msgs.length, 1, 'Modo teste: um único aviso'); }
await checarCampoPaciente('#presc-name', '#presc-patient-lookup', 'janela da receita');
await pg.click('#btn-cancel');
await pg.evaluate(() => { window.__prescricao.revelar = false; });
await aba('Atestado'); await checarCampoPaciente('#at-paciente', '.ac-lista', 'aba Atestado');
await aba('Exames'); await checarCampoPaciente('#ex-paciente', '.ac-lista', 'aba Exames');
await pg.evaluate(() => { window.__prescricao.revelar = false; });
await aba('Atestado'); await pg.fill('#at-paciente', ''); await pg.click('#btn-novo-atestado');
await pg.locator('#cert-patient-name').waitFor();
await checarCampoPaciente('#cert-patient-name', '#cert-patient-lookup', 'janela do atestado');
await pg.click('#btn-cancel-cert');
step('campo de paciente igual na receita, no atestado e nas abas Atestado e Exames');

// X dentro do campo: limpa o nome e solta o paciente escolhido (receita, atestado, abas)
await pg.evaluate(() => { window.__prescricao.revelar = false; });
await aba('Exames');
await pg.fill('#ex-paciente', '');
assert.equal(await pg.locator('#ex-paciente ~ [data-limpar-paciente]:visible').count(), 0);   // sem texto, sem X
await pg.fill('#ex-paciente', 'jose conceisao');
await pg.locator('#ex-paciente ~ [data-limpar-paciente]').click();
assert.equal(await pg.inputValue('#ex-paciente'), '');
assert.equal(await pg.locator('.ac-lista .ac-item').count(), 0);
await aba('Atestado'); await pg.fill('#at-paciente', ''); await pg.click('#btn-novo-atestado');
await pg.locator('#cert-patient-name').waitFor();
await pg.locator('#cert-patient-name').pressSequentially('jose conceisao');
await pg.locator('#cert-patient-lookup .ac-item').first().waitFor();
await pg.locator('#cert-patient-lookup .ac-item').first().dispatchEvent('mousedown');
assert.notEqual(await pg.evaluate(() => window.__prescricao.certModal.patientData.id), 'novo');
assert.equal(await pg.inputValue('#cert-patient-weight'), '19');
await pg.locator('#cert-patient-name ~ [data-limpar-paciente]').click();
assert.equal(await pg.inputValue('#cert-patient-name'), '');
assert.equal(await pg.evaluate(() => window.__prescricao.certModal.patientData.id), 'novo');
await pg.click('#btn-cancel-cert');
await aba('Receita'); await pg.click('#btn-nova-receita');
await pg.locator('#presc-name').waitFor();
await pg.locator('#presc-name').pressSequentially('jose conceisao');
await pg.locator('#presc-patient-lookup .ac-item').first().waitFor();
await pg.locator('#presc-patient-lookup .ac-item').first().dispatchEvent('mousedown');
assert.equal(await pg.inputValue('#presc-weight'), '19');
await pg.locator('#presc-name ~ [data-limpar-paciente]').click();
assert.equal(await pg.inputValue('#presc-name'), '');
assert.equal(await pg.inputValue('#presc-weight'), '');                                      // dados do paciente solto saem junto
assert.equal(await pg.evaluate(() => window.__prescricao.modal.patientData.id), 'novo');
await pg.click('#btn-cancel');
await aba('Atestado');
step('X no campo de nome: limpa o nome e solta o paciente na receita, no atestado e nas abas');

// Não achou: botão dentro da caixa abre o painel lateral de cadastro; salvar já usa o paciente no campo
const cadastrarPeloCampo = async (campo, lista, nome, nomeNovo) => {
  await pg.fill(campo, nomeNovo);
  await pg.locator(lista + ' .ac-rodape [data-cadastrar]').waitFor();
  assert.equal(await pg.locator(lista + ' .ac-item').count(), 0, nome + ': sem resultado, só o botão');
  await pg.locator(lista + ' [data-cadastrar]').dispatchEvent('mousedown');
  await pg.locator('#painel-paciente').waitFor();
  assert.equal(await pg.inputValue('#pp-name'), nomeNovo, nome + ': nome digitado já vem no painel');
};
const antesPac = (await fs_('user_profiles/u1/pacientes/')).length;
await aba('Exames');
await cadastrarPeloCampo('#ex-paciente', '.ac-lista', 'aba Exames', 'Xavier Inexistente');
await pg.click('#pp-cancelar');
assert.equal(await pg.locator('#painel-paciente').count(), 0);
assert.equal((await fs_('user_profiles/u1/pacientes/')).length, antesPac);   // cancelar não cadastra
await cadastrarPeloCampo('#ex-paciente', '.ac-lista', 'aba Exames', 'Xavier Inexistente');
await pg.fill('#pp-birth', '2001-04-05'); await pg.fill('#pp-mae', 'Helena Inexistente'); await pg.locator('#pp-cpf').pressSequentially('11144477735');
await pg.click('#pp-salvar');
await pg.waitForFunction(() => !document.getElementById('painel-paciente'));
assert.equal((await fs_('user_profiles/u1/pacientes/')).length, antesPac + 1);
assert.equal(await pg.inputValue('#ex-paciente'), 'Xavier Inexistente');
assert.ok((await pg.evaluate(() => [...globalThis.__fs.values()].find(v => v.name === 'Xavier Inexistente').buscaChaves)).includes('b:2001-04-05'));
await aba('Atestado'); await pg.fill('#at-paciente', ''); await pg.click('#btn-novo-atestado');
await pg.locator('#cert-patient-name').waitFor();
await cadastrarPeloCampo('#cert-patient-name', '#cert-patient-lookup', 'janela do atestado', 'Yara Sem Cadastro');
await pg.fill('#pp-weight', '60'); await pg.click('#pp-salvar');
await pg.waitForFunction(() => !document.getElementById('painel-paciente'));
assert.equal(await pg.inputValue('#cert-patient-weight'), '60');
assert.notEqual(await pg.evaluate(() => window.__prescricao.certModal.patientData.id), 'novo');
await pg.click('#btn-cancel-cert');
step('não achou: botão na caixa abre painel lateral, cadastra e já usa o paciente (aba e janela)');
await aba('Receita'); await pg.click('#btn-nova-receita');
await pg.locator('#presc-name').waitFor();
await cadastrarPeloCampo('#presc-name', '#presc-patient-lookup', 'janela da receita', 'Zenaide Sem Cadastro');
await pg.click('#pp-salvar');
await pg.waitForFunction(() => !document.getElementById('painel-paciente'));
assert.equal(await pg.inputValue('#presc-name'), 'Zenaide Sem Cadastro');
assert.notEqual(await pg.evaluate(() => window.__prescricao.modal.patientData.id), 'novo');
await pg.click('#btn-cancel');
step('receita: o mesmo botão cadastra pelo painel lateral e vincula o paciente');
await aba('Atestado');

// declaração e encaminhamento: tipos do mesmo editor, com texto inicial próprio e lacunas
await pg.fill('#at-paciente', ''); await pg.click('#btn-novo-atestado');
await pg.locator('#cert-patient-name').waitFor();
assert.deepEqual(await pg.locator('#cert-title-preset option').allTextContents(), ['Atestado (Padrão)', 'Declaração', 'Laudo', 'Relatório', 'Declaração de comparecimento', 'Encaminhamento']);
await pg.selectOption('#cert-title-preset', 'ENCAMINHAMENTO MÉDICO');
assert.equal(await pg.inputValue('#cert-title-text'), 'ENCAMINHAMENTO MÉDICO');
await pg.waitForFunction(() => /ENCAMINHO @\{Nome do paciente\}/.test(document.querySelector('#cert-quill-editor').textContent));
await pg.selectOption('#cert-title-preset', 'ATESTADO MÉDICO');
await pg.waitForFunction(() => /ATESTO PARA FINS/.test(document.querySelector('#cert-quill-editor').textContent));
await pg.click('#btn-cancel-cert');
step('atestado: tipos Declaração de comparecimento e Encaminhamento trazem texto inicial próprio (e voltam ao atestado)');

// Pedido de exames do médico: laboratório e imagem, histórico, reimprimir; nome obrigatório
await aba('Exames');
await pg.focus('#ex-paciente');
assert.equal(await pg.locator('.ac-lista .ac-item').count(), 0);   // só focar não lista ninguém
await pg.fill('#ex-paciente', 'j');
assert.equal(await pg.locator('.ac-lista .ac-item').count(), 0);   // 1 letra é pouco
await pg.fill('#ex-paciente', 'jose conceisao');                   // erro de digitação: sugere o nome parecido
await pg.locator('.ac-lista .ac-item', { hasText: 'José da Conceição' }).waitFor();
await pg.locator('.ac-lista .ac-item', { hasText: 'José da Conceição' }).dispatchEvent('mousedown');
assert.equal(await pg.inputValue('#ex-paciente'), 'José da Conceição');
step('paciente nos exames: só sugere depois de digitar e acha nome parecido');
await pg.fill('#ex-paciente', '');
await pg.click('#btn-novo-exame-lab');
assert.equal(await pg.locator('#lab-exam-modal-overlay').count(), 0);
step('exames: sem nome do paciente a janela não abre');
await pg.fill('#ex-paciente', 'José da Conceição');
await pg.click('#btn-novo-exame-lab');
await pg.locator('#lab-exam-modal-overlay').waitFor();
assert.ok(await pg.evaluate(() => document.body.classList.contains('lab-page-on')));   // página inteira
assert.ok(await pg.locator('#lab-mais-pedidos-box').isHidden());   // ainda sem histórico: sem "mais pedidos"
assert.ok(await pg.locator('#lab-btn-open-templates').isVisible() && await pg.locator('#lab-btn-save-template').isHidden());   // "Modelos" abre os modelos pessoais do médico
await pg.evaluate(() => { const m = window.__prescricao.examModal; m.selectedExams.push({ name: 'Hemograma Completo', tuss: '40304361', category: 'Hematologia', observation: '', isCustom: false }); m._refreshSelectedList(); });
// busca no catálogo grande: por nome e por código TUSS; mostra o SUS e guarda os dois códigos
await pg.fill('#lab-exam-search', 'tireoestimulante');
await pg.locator('#lab-search-results label', { hasText: '40316521' }).first().waitFor();
await pg.fill('#lab-exam-search', '40302580');
await pg.locator('#lab-search-results label', { hasText: 'SUS 0202010694' }).first().locator('input').check();
assert.equal(await pg.evaluate(() => window.__prescricao.examModal.selectedExams.at(-1).sus), '0202010694');
await pg.fill('#lab-exam-search', 'vitamina d 25');
await pg.locator('#lab-search-results label', { hasText: '40302830' }).first().waitFor();   // nome com aspas no TUSS não quebra o HTML
await pg.click('#btn-save-lab');
await pg.waitForFunction(() => [...globalThis.__fs.keys()].some(k => k.startsWith('user_profiles/u1/exames_emitidos/')));
await pg.click('#btn-save-lab');   // salvar de novo na mesma janela atualiza a mesma linha
await pg.waitForTimeout(200);
const exLab = await fs_('user_profiles/u1/exames_emitidos/');
assert.equal(exLab.length, 1);
const regLab = await pg.evaluate((k) => globalThis.__fs.get(k), exLab[0]);
assert.equal(regLab.tipo, 'lab'); assert.equal(regLab.pacienteNome, 'José da Conceição'); assert.match(regLab.resumo, /^Hemograma Completo, /);
assert.ok(regLab.pedido.exams.some(x => x.tuss === '40302580' && x.sus === '0202010694'));
assert.equal(regLab.pedido.exams[0].tuss, '40304361'); assert.equal(regLab.pedido.destination, 'externo');
await pg.evaluate(() => { window.__ultimoHtml = ''; });
await pg.click('#btn-save-print-lab');
await pg.waitForFunction(() => /SUS 0202010694/.test(window.__ultimoHtml || ''));
assert.match(await pg.evaluate(() => window.__ultimoHtml), /class="ex-cod"[^>]*>.*SUS 0202010694/s);   // TUSS e SUS na mesma linha do exame
{   // impressão compacta: 14 exames cabem em 1 folha A4 (antes passavam para a 2ª)
  const html = await pg.evaluate(() => window.__ultimoHtml);
  const pp = await browser.newPage(); await pp.setContent(html); await pp.emulateMedia({ media: 'print' });
  const pdf = await pp.pdf({ preferCSSPageSize: true }); await pp.close();
  assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length, 1);
}
assert.match(await pg.evaluate(() => window.__ultimoHtml), /JOSÉ DA CONCEIÇÃO/);   // pedido de exames impresso: nome em MAIÚSCULAS
await pg.click('#btn-cancel-lab');
step('exames de laboratório: salva com o paciente, sem modelos da unidade; salvar duas vezes não duplica');
assert.ok(await pg.evaluate(() => !document.body.classList.contains('lab-page-on')));   // fechar devolve o módulo

// Página inteira, "meus mais pedidos", Enter na busca, sigla, erro de digitação e CID-10
await pg.fill('#ex-paciente', 'José da Conceição');
await pg.click('#btn-novo-exame-lab');
await pg.locator('#lab-exam-modal-overlay').waitFor();
await pg.locator('#lab-mais-pedidos button', { hasText: 'Hemograma Completo' }).waitFor();   // veio do histórico salvo acima
await pg.locator('#lab-mais-pedidos button', { hasText: 'Hemograma Completo' }).click();
assert.equal(await pg.evaluate(() => window.__prescricao.examModal.selectedExams.length), 1);
await pg.locator('#lab-mais-pedidos button', { hasText: 'Hemograma Completo' }).click();   // de novo: não repete
assert.equal(await pg.evaluate(() => window.__prescricao.examModal.selectedExams.length), 1);
await pg.click('#lab-exam-search'); await pg.keyboard.type('EAS'); await pg.keyboard.press('Enter');
assert.match(await pg.evaluate(() => window.__prescricao.examModal.selectedExams.at(-1).name), /urina rotina/i);   // sigla: Enter adiciona o primeiro
assert.equal(await pg.inputValue('#lab-exam-search'), '');
assert.equal(await pg.evaluate(() => document.activeElement?.id), 'lab-exam-search');   // o cursor continua na busca
await pg.fill('#lab-exam-search', 'hemogrma');
await pg.locator('#lab-search-results', { hasText: 'Mostrando resultados para' }).waitFor();   // erro de digitação
await pg.evaluate(() => { globalThis.__fs.set('official_cid10_catalog/J189', { code: 'J18.9', name: 'Pneumonia não especificada', search_terms: ['pneumonia', 'nao', 'especificada'] }); });
await pg.fill('#lab-cid-busca', 'pneumonia');
await pg.locator('#lab-cid-lista [data-i]', { hasText: 'J18.9' }).waitFor();
await pg.locator('#lab-cid-lista [data-i]', { hasText: 'J18.9' }).dispatchEvent('mousedown');
assert.match(await pg.inputValue('#lab-justification'), /CID-10 J18\.9/);
assert.ok(await pg.locator('#lab-justification').isVisible() && await pg.locator('#lab-obs').isVisible());   // sempre à vista
await pg.mouse.click(2, 300);   // clicar fora do cartão não fecha nem perde o pedido
assert.equal(await pg.locator('#lab-exam-modal-overlay').count(), 1);
await pg.click('#btn-cancel-lab');
step('exames de laboratório: página inteira, mais pedidos, Enter, sigla, erro de digitação e CID-10');

await pg.fill('#ex-paciente', 'José da Conceição');   // a lista foi redesenhada ao salvar: o campo voltou vazio
await pg.click('#btn-novo-exame-img');
await pg.locator('#exam-modal-overlay').waitFor();
// clicar na área cinza (fora do cartão) não pode fechar o módulo nem perder o pedido
await pg.evaluate(() => { document.getElementById('exam-modal-overlay').click(); });
await pg.waitForTimeout(150);
assert.equal(await pg.locator('#exam-modal-overlay').count(), 1, 'clique fora não fecha o pedido de imagem');
await pg.fill('#modal-tuss-search', 'ecg');   // ECG e outros métodos diagnósticos estão neste pedido (título do documento: "Solicitação de exames")
await pg.locator('#modal-tuss-results [data-i]', { hasText: '40101010' }).waitFor();
assert.match(await pg.textContent('#exam-modal-header'), /Solicitação de Exames/);
const ys = await pg.evaluate(() => ({ exames: document.querySelector('#exam-modal-pending-count').getBoundingClientRect().top, cid: document.querySelector('#exam-modal-cid').getBoundingClientRect().top, just: document.querySelector('#exam-modal-justification').getBoundingClientRect(), tag: document.querySelector('#exam-modal-justification').tagName }));
assert.ok(ys.exames < ys.cid, 'exames solicitados vêm antes da indicação clínica');
assert.equal(ys.tag, 'TEXTAREA'); assert.ok(ys.just.height >= 70, 'justificativa com mais espaço');
await pg.fill('#modal-tuss-search', 'torax 2 incid');
await pg.locator('#modal-tuss-results [data-i]', { hasText: '40805026' }).click();
assert.equal(await pg.evaluate(() => window.__prescricao.examModal.pendingExams[0].sus), '0204030153');   // RX de tórax: único SIGTAP mapeado pela ANS
await pg.fill('#modal-tuss-search', 'tc cranio');
await pg.locator('#modal-tuss-results [data-i]').first().click();
assert.equal(await pg.evaluate(() => window.__prescricao.examModal.pendingExams.length), 2);
await pg.click('#btn-save-exam-request');   // sem justificativa não grava
await pg.waitForTimeout(200);
assert.equal((await fs_('user_profiles/u1/exames_emitidos/')).length, 1);
await pg.fill('#exam-modal-justification', 'Tosse persistente');
await pg.click('#btn-save-exam-request');
await pg.waitForFunction(() => [...globalThis.__fs.keys()].filter(k => k.startsWith('user_profiles/u1/exames_emitidos/')).length === 2);
const regImg = await pg.evaluate(() => [...globalThis.__fs.values()].find(v => v.tipo === 'imagem'));
assert.match(regImg.resumo, /^RX Tórax - 2 incidências, TC /); assert.equal(regImg.pedido.justification, 'Tosse persistente');
await pg.click('#btn-cancel-exam');
step('exames de imagem: justificativa obrigatória; grava o pedido no histórico');

// pedido de imagem do médico: CID-10 com busca, sem Externo/Interno, catálogo primeiro, complementos editáveis
await pg.fill('#ex-paciente', 'José da Conceição'); await pg.click('#btn-novo-exame-img'); await pg.locator('#exam-modal-overlay').waitFor();
{   // nomes com "ou" viram itens distintos com o mesmo código; a busca acha pelo nome completo
    await pg.fill('#modal-tuss-search', 'tomografia computadorizada de sela turcica');
    await pg.locator('#modal-tuss-results [data-i]').first().waitFor();
    const txt = await pg.locator('#modal-tuss-results [data-i]').first().textContent();
    assert.match(txt, /TC - Sela túrcica/); assert.match(txt, /41001010/);
    await pg.locator('#modal-tuss-results [data-i]').first().click();
    await pg.fill('#modal-tuss-search', 'tc orbitas'); await pg.locator('#modal-tuss-results [data-i]', { hasText: 'TC - Órbitas' }).first().click();
    const lst = await pg.evaluate(() => window.__prescricao.examModal.pendingExams.map(e => [e.tuss, e.bodyPart]));
    assert.deepEqual(lst, [['41001010', 'Sela túrcica'], ['41001010', 'Órbitas']]);   // mesmo código, dois itens
    assert.match(await pg.locator('.pending-exam-item').first().textContent(), /Tomografia computadorizada de sela túrcica/);
    await pg.fill('#modal-tuss-search', 'tc orbitas'); await pg.locator('#modal-tuss-results [data-i]', { hasText: 'TC - Órbitas' }).first().click();
    assert.equal(await pg.evaluate(() => window.__prescricao.examModal.pendingExams.length), 2, 'o mesmo item não entra duas vezes');
    await pg.click('#btn-cancel-exam'); await pg.waitForTimeout(150);
    const dlg = pg.locator('.swal2-confirm'); if (await dlg.count()) await dlg.click();
    await pg.waitForTimeout(150);
}
await pg.click('#btn-novo-exame-img'); await pg.locator('#exam-modal-overlay').waitFor();
{   // a largura da página do pedido não muda com o conteúdo da lista de busca
    const larg = () => pg.evaluate(() => Math.round(document.querySelector('#exam-modal-overlay > div').getBoundingClientRect().width));
    const w0 = await larg();
    await pg.fill('#modal-tuss-search', 'tc de'); await pg.waitForTimeout(250); assert.equal(await larg(), w0, 'com lista aberta');
    await pg.fill('#modal-tuss-search', 'zzzzqq'); await pg.waitForTimeout(250); assert.equal(await larg(), w0, 'sem resultado');
    await pg.fill('#modal-tuss-search', '');
    await pg.click('#btn-cancel-exam'); await pg.waitForTimeout(200);
}
await pg.evaluate(() => { globalThis.__fs.set('official_cid10_catalog/J189', { code: 'J18.9', name: 'Pneumonia não especificada', search_terms: ['pneumonia', 'nao', 'especificada'] }); });
await pg.fill('#ex-paciente', 'José da Conceição');
await pg.click('#btn-novo-exame-img');
await pg.locator('#exam-modal-overlay').waitFor();
assert.ok(await pg.locator('#exam-modal-destino').isHidden(), 'sem Externo/Interno');
assert.ok(await pg.locator('#exam-modal-manual').isHidden(), 'formulário manual recolhido');
await pg.fill('#exam-modal-cid', 'pneumonia');
await pg.locator('#exam-modal-cid-lista [data-i]').first().click();
assert.equal(await pg.inputValue('#exam-modal-cid'), 'J18.9 - Pneumonia não especificada');
assert.equal(await pg.inputValue('#exam-modal-justification'), 'Investigação de pneumonia não especificada');
await pg.fill('#exam-modal-justification', 'Tosse há 3 semanas');
await pg.fill('#exam-modal-justification', 'Tosse há 3 semanas'); await pg.fill('#exam-modal-cid', 'J18.9 - Pneumonia não especificada');
await pg.fill('#modal-tuss-search', 'torax 2 incid'); await pg.locator('#modal-tuss-results [data-i]', { hasText: '40805026' }).click();
await pg.fill('#modal-tuss-search', 'tc cranio'); await pg.locator('#modal-tuss-results [data-i]').first().click();
assert.equal(await pg.locator('.toastify').count(), 0);   // sem aviso verde a cada exame
const linhas = pg.locator('.pending-exam-item');
assert.equal(await linhas.count(), 2);
await linhas.nth(0).locator('[data-lado="Direito"]').click();                            // complementos: lado e incidências no RX
await linhas.nth(0).locator('[data-inc="PA"]').click(); await linhas.nth(0).locator('[data-inc="Perfil"]').click();
assert.equal(await linhas.nth(0).locator('[data-contraste]').count(), 0, 'RX não tem contraste');
assert.equal(await linhas.nth(1).locator('[data-tipo-contraste]').count(), 0, 'sem contraste, sem tipo');
await linhas.nth(1).locator('[data-contraste="com"]').click();
await linhas.nth(1).locator('[data-tipo-contraste]').selectOption('Iodado EV');
let ex = await pg.evaluate(() => window.__prescricao.examModal.pendingExams.map(e => ({ side: e.side, inc: e.incidences, c: e.contrast, t: e.contrastType })));
assert.deepEqual(ex[0], { side: 'Direito', inc: ['PA', 'Perfil'], c: undefined, t: undefined });
assert.deepEqual(ex[1], { side: 'N/A', inc: undefined, c: 'com', t: 'Iodado EV' });
await linhas.nth(1).locator('[data-contraste="sem"]').click();                              // voltar a "sem" apaga o tipo
assert.equal(await pg.evaluate(() => window.__prescricao.examModal.pendingExams[1].contrastType), '');
await linhas.nth(0).locator('[data-lado="Direito"]').click();                              // clicar de novo desmarca
assert.equal(await pg.evaluate(() => window.__prescricao.examModal.pendingExams[0].side), 'N/A');
await linhas.nth(1).locator('[data-obs-exame]').fill('Comparar com exame anterior');         // observação por exame: fica no item, sem refazer a lista
assert.equal(await pg.evaluate(() => window.__prescricao.examModal.pendingExams[1].observation), 'Comparar com exame anterior');
assert.equal(await linhas.nth(0).locator('[data-obs-exame]').inputValue(), '');
const htmlImg = await pg.evaluate(async () => { const { ExamView } = await import('/src/ui/ExamView.js'); const ex = window.__prescricao.examModal.pendingExams; return ExamView.getPrintHTML({ patient: { name: 'X' }, cid: '', justification: 'j', exams: ex }, window.state.config, { uid: 'u1' }); });
assert.equal((htmlImg.match(/Obs: /g) || []).length, 1, 'a observação só sai na impressão do exame em que foi preenchida');
assert.match(htmlImg, /Obs: Comparar com exame anterior/);
// laudo APAC (SUS): botão só no módulo do médico; abre conferência preenchida; imprime com código SIGTAP, CID e campos do formulário
assert.ok(await pg.locator('#btn-apac-exam').isVisible());
await pg.evaluate(() => { window.__ultimoHtml = ''; });   // o stub de window.open (acima) guarda o último HTML impresso
// cadastro completo do paciente: CNS, mãe, endereço em campos e responsável vão para o laudo
await pg.evaluate(() => Object.assign(window.__prescricao.examModal.patientData, { cns: '700000000000005', nomeMae: 'Maria da Conceição', telefone: '(88) 99999-0000',
  enderecoDet: { logradouro: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Mucambo', uf: 'CE', cep: '62170000', ibge: '2309706' }, contatoNome: 'Ana', contatoTelefone: '(88) 98888-0000' }));
await pg.click('#btn-apac-exam');
await pg.locator('#apac-overlay').waitFor();
assert.equal(await pg.inputValue('#apac-mae'), 'Maria da Conceição'); assert.equal(await pg.inputValue('#apac-end'), 'Rua A, 10 — Centro');
assert.equal(await pg.inputValue('#apac-ibge'), '2309706');
assert.equal(await pg.inputValue('#apac-mun'), 'Mucambo'); assert.equal(await pg.inputValue('#apac-uf'), 'CE'); assert.equal(await pg.inputValue('#apac-cep'), '62170-000');
assert.equal(await pg.inputValue('#apac-resp'), 'Ana'); assert.equal(await pg.inputValue('#apac-telresp'), '(88) 98888-0000');
assert.match(await pg.inputValue('#apac-cid1'), /^J18\.9$/);
assert.ok(await pg.locator('#apac-procs [data-inc]').count() >= 1, 'lista os exames com código SUS');
await pg.fill('#apac-prontuario', '12345'); await pg.selectOption('#apac-raca', 'Parda'); await pg.fill('#apac-cep', '62170-000');
await pg.click('#apac-print');
await pg.waitForFunction(() => /apac-fls1/.test(window.__ultimoHtml || ''));
const htmlApac = await pg.evaluate(() => window.__ultimoHtml);
assert.match(htmlApac, /apac-fls1\.png/); assert.match(htmlApac, /12345/); assert.match(htmlApac, /Parda/);
assert.match(htmlApac, /Maria da Conceição/); assert.match(htmlApac, /Rua A, 10/);
await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
assert.equal(await pg.locator('#apac-overlay').count(), 0, 'Esc fecha só a janela do APAC');
assert.ok(await pg.locator('#exam-modal-overlay').isVisible(), 'o pedido de exames continua aberto');
await pg.locator('.pending-exam-item').nth(1).locator('.btn-up').click();                  // reordenar
assert.match(await pg.evaluate(() => window.__prescricao.examModal.pendingExams[0].bodyPart), /Crânio/);
await pg.click('#btn-manual-exam');                                                         // formulário manual com parte do corpo em lista fechada
assert.ok(await pg.locator('#exam-modal-manual').isVisible());
assert.equal(await pg.evaluate(() => document.getElementById('modal-exam-body').tagName), 'SELECT');
await pg.selectOption('#modal-exam-body', 'Joelho'); await pg.click('#btn-add-exam-to-pending');
assert.equal(await pg.locator('.pending-exam-item').count(), 3);
globalThis.__recusar = 1; globalThis.__perguntou = 0;
await pg.click('#btn-cancel-exam');                                                          // "Cancelar" na pergunta: continua com o pedido
await pg.waitForTimeout(200);
assert.equal(globalThis.__perguntou, 1); assert.equal(await pg.locator('#exam-modal-overlay').count(), 1);
await pg.click('#btn-cancel-exam');                                                          // pergunta antes de descartar (o teste aceita a pergunta)
assert.equal(await pg.locator('#exam-modal-overlay').count(), 0);
step('pedido de imagem do médico: CID com busca, sem Externo/Interno, catálogo primeiro, complementos editáveis, reordenar, confirma ao cancelar');

// etapa 2: página inteira, código por incidências, alerta de contraste, urgência e observação
await pg.fill('#ex-paciente', 'José da Conceição');
await pg.click('#btn-novo-exame-img');
await pg.locator('#exam-modal-overlay').waitFor();
assert.ok(await pg.evaluate(() => document.body.classList.contains('exam-page-on') && getComputedStyle(document.querySelector('main#conteudo')).display === 'none'), 'página inteira');
await pg.evaluate(() => { window.__prescricao.examModal.patientData.allergies = 'Dipirona, Contraste iodado, Frutos do mar'; });
await pg.fill('#modal-tuss-search', 'tc cranio'); await pg.locator('#modal-tuss-results [data-i]').first().click();
const l0 = pg.locator('.pending-exam-item').nth(0);
await l0.locator('[data-contraste="com"]').click();
assert.equal(await pg.locator('[data-aviso-alergia]').count(), 1, 'contraste sem tipo, com alergia a iodo: avisa');
await pg.locator('.pending-exam-item').nth(0).locator('[data-tipo-contraste]').selectOption('Iodado EV');
assert.match(await pg.locator('[data-aviso-alergia]').textContent(), /iodo/);
await pg.locator('.pending-exam-item').nth(0).locator('[data-tipo-contraste]').selectOption('Gadolínio EV');
assert.equal(await pg.locator('[data-aviso-alergia]').count(), 0, 'gadolínio: sem alergia a gadolínio, sem aviso');
await pg.fill('#modal-tuss-search', 'torax 2 incid'); await pg.locator('#modal-tuss-results [data-i]', { hasText: '40805026' }).click();
const rx = () => pg.locator('.pending-exam-item').nth(1);
for (const i of ['PA', 'Perfil', 'Oblíqua']) await rx().locator(`[data-inc="${i}"]`).click();
let rxEx = await pg.evaluate(() => window.__prescricao.examModal.pendingExams[1]);
assert.equal(rxEx.tuss, '40805034'); assert.equal(rxEx.bodyPart, 'Tórax - 3 incidências');   // o código acompanha as 3 incidências marcadas
await rx().locator('[data-inc="Axial"]').click();
assert.equal(await pg.evaluate(() => window.__prescricao.examModal.pendingExams[1].tuss), '40805042');
await rx().locator('[data-inc="AP"]').click();                                                 // 5 incidências: não existe código; mantém e avisa
assert.equal(await pg.evaluate(() => window.__prescricao.examModal.pendingExams[1].tuss), '40805042');
assert.match(await pg.locator('[data-aviso-incidencias]').textContent(), /5 incidências.*existem: 1, 2, 3, 4/);
await rx().locator('[data-inc="AP"]').click();
await pg.selectOption('#exam-modal-urgencia', 'urgente'); await pg.fill('#exam-modal-obs-geral', 'Jejum de 4 h');
await pg.fill('#exam-modal-cid', 'J18.9'); await pg.fill('#exam-modal-justification', 'Tosse há 3 semanas');
await pg.evaluate(() => { window.__ultimoHtml = ''; });
await pg.click('#btn-save-print-exam');
await pg.waitForFunction(() => /URGENTE/.test(window.__ultimoHtml || ''));
assert.match(await pg.evaluate(() => window.__ultimoHtml), /Jejum de 4 h/);
const regUrg = await pg.evaluate(() => [...globalThis.__fs.values()].find(v => v.tipo === 'imagem' && v.pedido?.urgencia === 'urgente'));
assert.equal(regUrg.pedido.observacaoGeral, 'Jejum de 4 h');
await pg.click('#btn-cancel-exam');
assert.ok(await pg.evaluate(() => !document.body.classList.contains('exam-page-on') && getComputedStyle(document.querySelector('main#conteudo')).display !== 'none'), 'voltar restaura o módulo');
await pg.locator('details.hist', { hasText: 'Imagem' }).first().locator('summary').click();
assert.match(await pg.locator('details.hist[open] pre').first().textContent(), /URGENTE/);
await pg.locator('details.hist', { hasText: 'Imagem' }).first().locator('summary').click();   // fecha de novo
step('pedido de imagem: página inteira, código por incidências, alerta de contraste, urgência e observação');

await pg.locator('details.hist', { hasText: 'Laboratório' }).first().locator('summary').click();
assert.match(await pg.locator('details.hist[open] pre').first().textContent(), /1\. Hemograma Completo/);
await pg.locator('[data-reimprimir-exame]').last().click();
await pg.locator('#lab-exam-modal-overlay').waitFor();
assert.equal(await pg.evaluate(() => window.__prescricao.examModal.selectedExams.length), 2);
await pg.click('#btn-cancel-lab');
step('exames: histórico mostra a lista e Reimprimir reabre o pedido para conferir');

// Uso contínuo: nome igual -> o médico decide (o diálogo é aceito = passa a valer a nova)
await aba('Pacientes'); await abrirPac('José');
await pg.locator('[data-pager="historico"]').waitFor();
await pg.locator('details.hist', { hasText: 'Amoxicilina' }).first().locator('summary').click();
await pg.locator('[data-uso-continuo]', { hasText: 'Amoxicilina' }).first().click();
await pg.waitForFunction(() => [...globalThis.__fs.values()].some(v => v.name === 'José da Conceição' && v.usoContinuo?.length === 1));
assert.match(await pg.locator('section.card').last().textContent(), /Medicações de uso contínuo[\s\S]*Amoxicilina/);
await pg.evaluate(() => {
    const j = [...globalThis.__fs.entries()].find(([k, v]) => k.includes('/pacientes/') && v.name === 'José da Conceição');
    const id = j[0].split('/').pop();
    globalThis.__fs.set('user_profiles/u1/receitas_emitidas/fakeUC', { pacienteId: id, pacienteNome: 'José da Conceição', acao: 'impressa', tipos: [], localNome: '', itens: [{ name: 'AMOXICILINA 500 mg cápsula', usage: 'NOVA posologia 8/8 h', total: '' }], texto: 'NOVA posologia 8/8 h', emitida_em_ms: 9999 });
});
await aba('Receita'); await aba('Pacientes'); await abrirPac('José');
await pg.locator('[data-pager="historico"]').waitFor();
await pg.locator('details.hist', { hasText: 'NOVA posologia' }).locator('summary').click();
await pg.locator('[data-uso-continuo^="fakeUC"]').click();
await pg.waitForFunction(() => [...globalThis.__fs.values()].some(v => v.name === 'José da Conceição' && v.usoContinuo?.[0]?.usage === 'NOVA posologia 8/8 h'));
assert.equal(await pg.evaluate(() => [...globalThis.__fs.values()].find(v => v.name === 'José da Conceição').usoContinuo.length), 1);
step('uso contínuo: guarda a medicação e, com nome igual, o médico escolhe qual posologia vale');

// editar a posologia na própria lista do uso contínuo
await pg.locator('[data-editar-uc="0"]').click();
await pg.fill('#uc-usage', 'Posologia editada 6/6 h'); await pg.fill('#uc-total', '40 cápsulas');
await pg.click('[data-salvar-uc="0"]');
await pg.waitForFunction(() => [...globalThis.__fs.values()].some(v => v.name === 'José da Conceição' && v.usoContinuo?.[0]?.usage === 'Posologia editada 6/6 h' && v.usoContinuo[0].total === '40 cápsulas'));
assert.match(await pg.locator('section.card').last().textContent(), /Posologia editada 6\/6 h — 40 cápsulas/);
await pg.locator('[data-editar-uc="0"]').click(); await pg.fill('#uc-name', ''); await pg.click('[data-salvar-uc="0"]');
assert.ok(await pg.locator('[data-uc-form="0"]').isVisible());   // nome vazio: recusa e o formulário continua aberto
await pg.click('[data-cancelar-uc]');
assert.equal(await pg.locator('[data-uc-form]').count(), 0);
step('uso contínuo: editar nome, posologia e quantidade na lista (recusa nome vazio)');

await aba('Pacientes'); await abrirPac('José');
assert.equal(await pg.locator('#btn-excluir-pac').count(), 0);   // só arquivado pode ser excluído de vez
await pg.click('#btn-arquivar-pac'); await pg.check('#ver-arquivados'); await buscar('jose'); await pg.locator('#lista-pac .local', { hasText: 'José' }).click(); await pg.click('#btn-excluir-pac');
await pg.waitForFunction(() => ![...globalThis.__fs.values()].some(v => v.pacienteNome === 'José da Conceição'));
assert.ok((await fs_('user_profiles/u1/receitas_emitidas/')).length >= 1);   // a receita do outro paciente fica
assert.equal((await fs_('user_profiles/u1/pacientes/')).length, 17);
step('excluir paciente apaga também as receitas e os atestados dele');


// Super Admin > Exames TUSS/SUS: importar planilha (leitor de xlsx de mentira), publicar, editar SUS; e as telas passam a usar o publicado
await pg.evaluate(async () => {
    const mod = await import('/src/ui/ExamesCatalogoPage.js');
    const svc = await import('/src/services/catalogoExamesService.js');
    const div = document.createElement('div'); div.id = 'sa-teste'; document.body.appendChild(div);
    const tuss = [['Código', '', 'Termo']];
    for (let i = 1; i <= 1100; i++) tuss.push([String(40300000 + i), '', 'Exame de teste ' + i]);
    tuss.push(['40805026', '', 'RX - Tórax']);
    const mapa = [['TUSS', '', 'SIGTAP', 'Nome', 'Situação'], ['40300001', '', 202010090, 'DOSAGEM X', 'Mapeado']];
    const xlsx = { read: () => ({ SheetNames: ['Mapeamento ativos', 'TUSS 22 201606'], Sheets: { m: mapa, t: tuss } }),
        utils: { sheet_to_json: (ws) => ws } };
    const wb = { SheetNames: ['Mapeamento ativos', 'TUSS 22 201606'], Sheets: { 'Mapeamento ativos': mapa, 'TUSS 22 201606': tuss } };
    xlsx.read = () => wb;
    window.__sa = new mod.ExamesCatalogoPage(div, { xlsx });
    window.__saSvc = svc;
    await window.__sa.render();
});
assert.match(await pg.locator('[data-cartao="lab"]').textContent(), /Embutido[\s\S]*1558 exames/);
assert.match(await pg.locator('[data-cartao="imagem"]').textContent(), /689 exames/);
await pg.evaluate(() => window.__sa.importar({ name: 'planilha-teste.xlsx', arrayBuffer: async () => new ArrayBuffer(1) }));
await pg.locator('[data-previa]').waitFor();
assert.match(await pg.locator('[data-previa]').textContent(), /planilha-teste[\s\S]*Laboratório[\s\S]*1100/);
await pg.click('#ec-publicar');
await pg.waitForFunction(() => globalThis.__fs.has('exam_catalog/lab') && globalThis.__fs.has('exam_catalog/imagem'));
const pubLab = await pg.evaluate(() => globalThis.__fs.get('exam_catalog/lab'));
assert.equal(pubLab.total, 1100); assert.equal(pubLab.versao, 'planilha-teste');
assert.ok(pubLab.itens.every(x => !Array.isArray(x)));
assert.equal(pubLab.itens.find(x => x.t === '40300001').s, '0202010090');
step('super admin: importa a planilha da ANS, mostra a pré-visualização e publica');

await pg.selectOption('#ec-tipo', 'lab');
await pg.fill('#ec-busca', '40300002');
await pg.locator('[data-sus="40300002"]').fill('123');
await pg.click('[data-salvar="40300002"]');
assert.match(await pg.locator('[data-erro]').textContent(), /10 dígitos/);
await pg.fill('#ec-busca', '40300002');
await pg.locator('[data-sus="40300002"]').fill('0202019999');
await pg.click('[data-salvar="40300002"]');
await pg.waitForFunction(() => globalThis.__fs.get('exam_catalog/lab').itens.find(x => x.t === '40300002').s === '0202019999');
assert.equal(await pg.evaluate(() => globalThis.__fs.get('exam_catalog/lab').itens.find(x => x.t === '40300002').man), true);
step('super admin: edita o SUS de um exame (10 dígitos) e marca como feito à mão');

// nome do pedido + apelidos (colunas 1) e pacote que junta vários exames
await pg.fill('#ec-busca', '40300002');
await pg.locator('[data-nome="40300002"]').fill('Exame dois');
await pg.locator('[data-apel="40300002"]').fill('segundo, 2o exame, segundo');
await pg.click('[data-salvar="40300002"]');
await pg.waitForFunction(() => globalThis.__fs.get('exam_catalog/lab').itens.find(x => x.t === '40300002').p === 'Exame dois');
assert.deepEqual(await pg.evaluate(() => globalThis.__fs.get('exam_catalog/lab').itens.find(x => x.t === '40300002').a), ['segundo', '2o exame']);
assert.equal(await pg.evaluate(() => globalThis.__fs.get('exam_catalog/lab').itens.find(x => x.t === '40300002').s), '0202019999');   // o SUS não se perde
step('super admin: nome do pedido e apelidos (sem repetir) ficam guardados no item');
await pg.click('#pk-novo');
await pg.fill('#pk-nome', 'Pacote teste');
await pg.fill('#pk-apel', 'combo');
await pg.click('#pk-salvar');
assert.match(await pg.locator('[data-erro]').textContent(), /2 exames/);   // pacote precisa de ao menos 2 (o formulário continua aberto)
await pg.fill('#pk-nome', 'Pacote teste');
await pg.fill('#pk-apel', 'combo');
await pg.fill('#pk-busca', '40300001');
await pg.locator('[data-pk-add="40300001"]').click();
await pg.fill('#pk-busca', 'Exame dois');
await pg.locator('[data-pk-add="40300002"]').click();
await pg.click('#pk-salvar');
await pg.waitForFunction(() => globalThis.__fs.get('exam_catalog/pacotes')?.itens?.length === 1);
assert.deepEqual(await pg.evaluate(() => { const x = globalThis.__fs.get('exam_catalog/pacotes').itens[0]; return [x.n, x.tp, x.t, x.a]; }), ['Pacote teste', 'lab', ['40300001', '40300002'], ['combo']]);
step('super admin: cria pacote com vários exames (mínimo 2) e apelido');

// modelos de protocolo (JSON gerado por IA): importa, recusa TUSS inexistente, entra "a conferir" e preenche justificativa/CID no pedido
await pg.evaluate(() => { globalThis.__fs.set('official_cid10_catalog/E11.9', { code: 'E11.9' }); });   // Z13.1 não existe no catálogo: é removido com aviso
await pg.locator('#md-arquivo').setInputFiles({ name: 'modelos.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([
    { nome: 'Rastreio teste', tipo: 'lab', apelidos: ['rastreio'], indicacao: 'Rastreio de teste', cid10: ['E11.9', 'Z13.1'], fonte: 'Fonte X', exames: ['40300001', '40300002'] },
    { nome: 'Modelo com TUSS falso', tipo: 'lab', exames: ['40300001', '99999999'] },
])) });
await pg.locator('[data-md-previa]').waitFor();
assert.equal(await pg.locator('[data-md-erro]').count(), 1);
assert.equal(await pg.locator('[data-md-aviso]').count(), 1);
await pg.click('#md-publicar');
await pg.waitForFunction(() => globalThis.__fs.get('exam_catalog/pacotes')?.itens?.length === 2);
assert.deepEqual(await pg.evaluate(() => { const x = globalThis.__fs.get('exam_catalog/pacotes').itens.find(i => i.k === 'modelo'); return [x.n, x.rev === true, x.d, x.fonte]; }), ['Rastreio teste', false, 'Rastreio de teste', 'Fonte X']);
step('super admin: importa modelos de protocolo (recusa TUSS inexistente; entram a conferir)');
await pg.click('[data-pk-rev]');
await pg.waitForFunction(() => globalThis.__fs.get('exam_catalog/pacotes').itens.find(i => i.k === 'modelo').rev === true);
step('super admin: marca o modelo como revisado');

await pg.evaluate(async () => { await window.__saSvc.carregarCatalogoExames({ recarregar: true }); });
await aba('Exames');
await pg.fill('#ex-paciente', 'José da Conceição');
await pg.click('#btn-novo-exame-lab');
await pg.locator('#lab-exam-modal-overlay').waitFor();
await pg.fill('#lab-exam-search', '40300002');
await pg.locator('#lab-search-results label', { hasText: 'SUS 0202019999' }).first().waitFor();
await pg.fill('#lab-exam-search', 'segundo');   // apelido acha o exame
await pg.locator('#lab-search-results label', { hasText: 'Exame dois' }).first().waitFor();
await pg.fill('#lab-exam-search', 'combo');       // apelido do pacote: adiciona todos de uma vez
await pg.locator('#lab-search-results [data-pacote]').first().waitFor();
await pg.locator('#lab-search-results [data-pacote] button').click();
assert.deepEqual(await pg.evaluate(() => window.__prescricao.examModal.selectedExams.map(x => x.tuss).filter(t => t.startsWith('4030000'))), ['40300001', '40300002']);
await pg.locator('#lab-search-results [data-pacote] button').click();   // de novo não duplica
assert.equal(await pg.evaluate(() => window.__prescricao.examModal.selectedExams.filter(x => x.tuss.startsWith('4030000')).length), 2);
await pg.fill('#lab-exam-search', 'rastreio');
await pg.locator('#lab-search-results [data-pacote]').first().waitFor();
await pg.locator('#lab-search-results [data-pacote] button').click();
assert.match(await pg.inputValue('#lab-justification'), /Rastreio de teste \(CID-10: E11\.9/);
await pg.click('#btn-cancel-lab');
step('o pedido de exames passa a usar o catálogo publicado pelo Super Admin (nome, apelido e pacote)');
// pacote de imagem (catálogo embutido): escolher o pacote adiciona todos os exames dele
await pg.evaluate(async () => {
    globalThis.__fs.delete('exam_catalog/lab'); globalThis.__fs.delete('exam_catalog/imagem');
    globalThis.__fs.set('exam_catalog/pacotes', { itens: [{ id: 'pk_img', n: 'RX de crânio e tórax', tp: 'imagem', t: ['40801012', '40805026'], a: ['raio x cabeca'] }] });
    await window.__saSvc.carregarCatalogoExames({ recarregar: true });
    document.getElementById('sa-teste').remove();
});
await aba('Exames');
await pg.fill('#ex-paciente', 'José da Conceição');
await pg.click('#btn-novo-exame-img');
await pg.locator('#exam-modal-overlay').waitFor();
await pg.fill('#modal-tuss-search', 'raio x cabeca');
await pg.locator('#modal-tuss-results [data-pk]').click();
assert.deepEqual(await pg.evaluate(() => window.__prescricao.examModal.pendingExams.map(x => x.tuss)), ['40801012', '40805026']);
await pg.click('#btn-cancel-exam');
step('pacote de imagem adiciona todos os exames de uma vez');
await pg.evaluate(async () => { globalThis.__fs.delete('exam_catalog/pacotes'); await window.__saSvc.carregarCatalogoExames({ recarregar: true }); });

// Buscar duplicados
await aba('Pacientes');
if (await pg.locator('#btn-fechar-pac').count()) await pg.click('#btn-fechar-pac');
await pg.evaluate(() => { for (const [id, name] of [['dupA', 'Dulce Teste Ramos'], ['dupB', 'Dulce Teste Ramos']]) globalThis.__fs.set('user_profiles/u1/pacientes/' + id, { name, birthdate: '1980-05-05' }); });
await pg.click('#btn-duplicados');
await pg.locator('text=Possíveis duplicados').waitFor();
assert.ok((await pg.locator('[data-abrir-pac="dupA"]').count()) === 1 && (await pg.locator('[data-abrir-pac="dupB"]').count()) === 1);
step('Buscar duplicados lista o grupo');

// Completar código IBGE: só cadastros com CEP e sem código; uma consulta por CEP; cidade divergente não é alterada; grava só depois do "sim"
await pg.evaluate(() => { for (const [id, name, det] of [['ibgeA', 'Ibge Alfa Teste', { cep: '62170000', cidade: 'Mucambo', uf: 'CE' }], ['ibgeB', 'Ibge Beta Teste', { cep: '62170-000' }], ['ibgeC', 'Ibge Gama Teste', { cep: '60115000', cidade: 'Sobral' }], ['ibgeD', 'Ibge Delta Teste', { cep: '62170000', ibge: '2309706' }]]) globalThis.__fs.set('user_profiles/u1/pacientes/' + id, { name, enderecoDet: det }); });
let urlsIbge = [];
await pg.evaluate(() => localStorage.removeItem('cepCache:v2'));
await pg.route('https://brasilapi.com.br/api/cep/v2/*', (rota) => { const u = rota.request().url(); urlsIbge.push(u); const mucambo = /62170000/.test(u); rota.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mucambo ? { state: 'CE', city: 'Mucambo', neighborhood: 'Centro', street: 'Rua A' } : { state: 'CE', city: 'Fortaleza', neighborhood: 'Aldeota', street: 'Rua B' }) }); });
await pg.route('https://viacep.com.br/ws/**', (rota) => { const u = rota.request().url(); urlsIbge.push(u); rota.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(/62170000/.test(u) ? { localidade: 'Mucambo', uf: 'CE', ibge: '2309706' } : { localidade: 'Fortaleza', uf: 'CE', ibge: '2304400' }) }); });
globalThis.__recusar = 1; globalThis.__perguntou = 0;
await pg.click('#btn-ibge');                                                  // recusa a pergunta: nada é gravado
await pg.waitForFunction(() => globalThis.__ultimaPergunta !== undefined || true);
await pg.waitForTimeout(1500);
assert.equal(globalThis.__perguntou, 1);
assert.match(globalThis.__ultimaPergunta || '', /3 cadastro\(s\) com o código encontrado/); assert.match(globalThis.__ultimaPergunta || '', /1 com cidade diferente/); assert.match(globalThis.__ultimaPergunta || '', /Sobral → Fortaleza/);
assert.equal((await pg.evaluate(() => globalThis.__fs.get('user_profiles/u1/pacientes/ibgeA'))).enderecoDet.ibge || '', '', 'recusou: nada gravado');
assert.equal(urlsIbge.filter((u) => /brasilapi/.test(u) && /62170000/.test(u)).length, 1, 'um CEP, uma consulta, mesmo em dois cadastros');
await pg.click('#btn-ibge');                                                  // agora aceita
await pg.waitForFunction(() => globalThis.__fs.get('user_profiles/u1/pacientes/ibgeB').enderecoDet.ibge === '2309706', null, { timeout: 8000 });
const ibgeBase = await pg.evaluate(() => ['ibgeA', 'ibgeB', 'ibgeC'].map((i) => globalThis.__fs.get('user_profiles/u1/pacientes/' + i).enderecoDet));
assert.equal(ibgeBase[0].ibge, '2309706'); assert.equal(ibgeBase[1].cidade, 'Mucambo', 'cidade em branco recebe a do CEP');
assert.equal(ibgeBase[2].ibge, '2304400'); assert.equal(ibgeBase[2].cidade, 'Fortaleza', 'cidade diferente: passa a ser a do CEP');
await pg.unroute('https://viacep.com.br/ws/**'); await pg.unroute('https://brasilapi.com.br/api/cep/v2/*');
for (const i of ['ibgeA', 'ibgeB', 'ibgeC', 'ibgeD']) await pg.evaluate((i) => globalThis.__fs.delete('user_profiles/u1/pacientes/' + i), i);
step('Completar código IBGE: só quem tem CEP sem código, uma consulta por CEP, cidade diferente é trocada pela do CEP (com antes → depois), grava só após confirmar');

// Paginação em todas as listas: "Envios ao paciente" na ficha passa de 10 por página
await pg.evaluate(() => { for (let i = 0; i < 12; i++) globalThis.__fs.set('user_profiles/u1/envios_documentos/pg' + i, { pacienteId: 'dupA', pacienteNome: 'Dulce Teste Ramos', tipo: 'receita', canal: 'link', contato: '', linkId: '', expiraEm_ms: 0, enviado_em_ms: 1700000000000 + i * 1000 }); });
await pg.click('[data-abrir-pac="dupA"]');
await pg.locator('[data-pager="enviosPac"]').waitFor();
assert.equal(await pg.locator('h2:has-text("Envios ao paciente") ~ .hist').count(), 10);
assert.match(await pg.locator('[data-pager="enviosPac"]').textContent(), /1–10 de 12 · página 1\/2/);
await pg.click('[data-pag="enviosPac:2"]');
assert.equal(await pg.locator('h2:has-text("Envios ao paciente") ~ .hist').count(), 2);
step('paginação: envios da ficha do paciente (10 por página)');
await pg.click('#btn-fechar-pac').catch(() => {});
await pg.uncheck('[data-dup-motivo="nomeNasc"]');
await pg.waitForFunction(() => !document.querySelector('[data-abrir-pac="dupA"]'));
await pg.click('#btn-fechar-dup');

// Índice de busca: paciente antigo (sem chaves) ganha o índice uma vez e passa a ser achado sem ler todos
await pg.evaluate(() => { globalThis.__fs.set('user_profiles/u1/pacientes/legado1', { name: 'Zacarias Antigo Pereira', nomeMae: 'Olinda', birthdate: '1950-03-04' }); const perfil = globalThis.__fs.get('user_profiles/u1') || {}; delete perfil.pacientesIndiceV; globalThis.__fs.set('user_profiles/u1', perfil); });
const feitos = await pg.evaluate(async () => (await import('./src/services/medicoSoloService.js')).garantirIndicePacientes('u1'));
assert.ok(feitos >= 1);
assert.ok((await pg.evaluate(() => globalThis.__fs.get('user_profiles/u1/pacientes/legado1').buscaChaves)).includes('b:1950-03-04'));
assert.equal(await pg.evaluate(async () => (await import('./src/services/medicoSoloService.js')).garantirIndicePacientes('u1')), 0);   // segunda vez não refaz
if (await pg.locator('#btn-fechar-pac').count()) await pg.click('#btn-fechar-pac');
await buscar('zakarias');   // som parecido (z/k)
assert.deepEqual(await pg.locator('#lista-pac .local b').allTextContents(), ['Zacarias Antigo Pereira']);
await buscar('olinda');   // nome da mãe
assert.deepEqual(await pg.locator('#lista-pac .local b').allTextContents(), ['Zacarias Antigo Pereira']);
await buscar('04/03/1950');
assert.deepEqual(await pg.locator('#lista-pac .local b').allTextContents(), ['Zacarias Antigo Pereira']);
step('índice de busca: preenche uma vez e acha por nome parecido, mãe e nascimento');

// Campo de data digitável/colável (dd/mm/aaaa): digitar, colar, data impossível, futuro só fora do nascimento
await aba('Pacientes');
if (await pg.locator('#btn-fechar-pac').count()) await pg.click('#btn-fechar-pac');
await pg.click('#btn-novo-pac');
const colar = (sel, texto) => pg.evaluate(([s, t]) => { const dt = new DataTransfer(); dt.setData('text', t); document.querySelector(s).dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, [sel, texto]);
await pg.locator('#pc-birth-txt').pressSequentially('22091985');
assert.equal(await pg.inputValue('#pc-birth-txt'), '22/09/1985');   // barras entram sozinhas
assert.equal(await pg.inputValue('#pc-birth'), '1985-09-22');
assert.match(await pg.locator('#pc-birth-txt').evaluate(e => e.parentElement.textContent), /anos/);   // idade ao lado
for (const [colado, esperado] of [['22-09-1990', '1990-09-22'], ['22091991', '1991-09-22'], ['1992-03-04', '1992-03-04'], ['2/9/1993', '1993-09-02'], ['22/09/94', '1994-09-22']]) {
  await colar('#pc-birth-txt', colado);
  assert.equal(await pg.inputValue('#pc-birth'), esperado, 'colar ' + colado);
}
for (const [ruim, trecho] of [['02/13/2014', /Mês 13/], ['30/02/1986', /não tem dia 30/], ['29/02/2023', /não tem dia 29/], ['19/11/2099', /futuro/]]) {
  await colar('#pc-birth-txt', ruim);
  assert.equal(await pg.inputValue('#pc-birth'), '', 'recusa ' + ruim);               // valor vazio, nunca data impossível
  assert.match(await pg.locator('#pc-birth-txt').evaluate(e => e.parentElement.parentElement.querySelector('small').textContent), trecho);
}
await pg.fill('#pc-name', 'Teste Data Ruim');
await pg.click('#btn-salvar-pac');                                                     // com data inválida digitada: não salva em silêncio
assert.equal(await pg.locator('#btn-receita-pac').count(), 0);
await pg.fill('#pc-birth', '2015-05-05');                                              // vindo de fora (calendário/código): campo visível acompanha
assert.equal(await pg.inputValue('#pc-birth-txt'), '05/05/2015');
assert.equal(await pg.locator('#pc-birth-txt').getAttribute('aria-invalid'), 'false');
await pg.click('#btn-fechar-pac');
// outras datas aceitam futuro (data de início do atestado), mas nunca data impossível
await aba('Atestado'); await pg.fill('#at-paciente', ''); await pg.click('#btn-novo-atestado');
await pg.locator('#cert-start-date-txt').waitFor();
await colar('#cert-start-date-txt', '01/01/2030');
assert.equal(await pg.inputValue('#cert-start-date'), '2030-01-01');
await colar('#cert-start-date-txt', '31/04/2030');
assert.equal(await pg.inputValue('#cert-start-date'), '');
await colar('#cert-patient-dob-txt', '19/11/2099');
assert.equal(await pg.inputValue('#cert-patient-dob'), '');                            // nascimento não aceita futuro
await pg.click('#btn-cancel-cert');
step('campo de data: digita e cola dd/mm/aaaa; recusa data impossível; futuro só fora do nascimento');

// máscaras de CPF/CNS: digitar, colar, aviso de dígito errado, igual em todos os campos
{
  const msg = (id) => pg.locator('#' + id).evaluate(e => (e.nextElementSibling?.tagName === 'SMALL' ? e.nextElementSibling.textContent : ''));
  await aba('Atestado'); await pg.fill('#at-paciente', ''); await pg.click('#btn-novo-atestado');
  await pg.locator('#cert-patient-cpf').waitFor();
  await pg.fill('#cert-patient-cpf', '52998224725'); assert.equal(await pg.inputValue('#cert-patient-cpf'), '529.982.247-25');
  assert.equal(await msg('cert-patient-cpf'), '');
  await pg.fill('#cert-patient-cpf', '12345678900'); assert.match(await msg('cert-patient-cpf'), /CPF inválido/);
  await pg.fill('#cert-patient-cpf', 'abc529.982x'); assert.equal(await pg.inputValue('#cert-patient-cpf'), '529.982');
  await pg.fill('#cert-patient-cns', '898001251900007'); assert.equal(await pg.inputValue('#cert-patient-cns'), '898 0012 5190 0007');
  await pg.fill('#cert-patient-cns', '123456789012345'); assert.equal(await pg.inputValue('#cert-patient-cns'), '123 4567 8901 2345');
  await pg.click('#btn-cancel-cert');
  await aba('Receita'); await pg.click('#btn-nova-receita');
  await pg.locator('#presc-cpf').waitFor();
  await pg.fill('#presc-cpf', '123132131231'); assert.equal(await pg.inputValue('#presc-cpf'), '123.132.131-23');
  await pg.fill('#presc-cpf', '52998224725'); assert.equal(await pg.inputValue('#presc-cpf'), '529.982.247-25');
  await pg.keyboard.press('Escape');
}
step('máscara de CPF/CNS na receita e no atestado');

// Aba "Envios": lista os links enviados (todos os pacientes) com situação e filtros; revogar atualiza o registro
{
  const A = 'a'.repeat(64), B = 'b'.repeat(64), agora = Date.now();
  await pg.evaluate(async ({ A, B, agora }) => {
    const { registrarEnvioDocumento } = await import('/src/services/medicoSoloService.js');
    await registrarEnvioDocumento('u1', { pacienteId: 'p1', pacienteNome: 'JOSÉ ENVIO', tipo: 'receita', canal: 'email', contato: 'j***@x.com', linkId: A, expiraEm_ms: agora + 5 * 86400000, enviado_em_ms: agora });
    await registrarEnvioDocumento('u1', { pacienteId: 'p2', pacienteNome: 'MARIA VELHA', tipo: 'exame', canal: 'whatsapp', contato: '(11) *****-1234', linkId: B, expiraEm_ms: agora - 86400000, enviado_em_ms: agora - 8 * 86400000 });
  }, { A, B, agora });
  await pg.click('#btn-cancel');
  await aba('Envios');
  await pg.locator('#env-atualizar:not([disabled])').waitFor();
  assert.equal(await pg.locator('[data-revogar-envio-aba]').count(), 1);   // só o ativo tem "Revogar link"
  assert.equal(await pg.locator('[data-reenviar-envio]').count(), 1);   // e "Reenviar" (link novo a partir do PDF guardado)
  assert.match(await pg.locator('#conteudo').textContent(), /JOSÉ ENVIO[\s\S]*Ativo[\s\S]*MARIA VELHA[\s\S]*Expirado/);
  await pg.click('[data-env-filtro="expirado"]');
  assert.doesNotMatch(await pg.locator('#conteudo').textContent(), /JOSÉ ENVIO/);
  await pg.click('[data-env-filtro="todos"]');
  await pg.fill('#env-busca', 'jose'); await pg.press('#env-busca', 'Enter');
  assert.doesNotMatch(await pg.locator('#conteudo').textContent(), /MARIA VELHA/);
  await pg.click('[data-revogar-envio-aba]');
  await pg.locator('[data-revogar-envio-aba]').waitFor({ state: 'detached' });
  assert.match(await pg.locator('#conteudo').textContent(), /JOSÉ ENVIO[\s\S]*Cancelado/);
  assert.equal(await pg.locator('[data-revogar-envio-aba]').count(), 0);
  await aba('Receita');
}
step('aba Envios: lista, situação (ativo/expirado), filtros, busca por paciente e revogar');

// Modelos pessoais de pedido de exames (laboratório): salvar, usar, buscar, paginar, renomear e excluir
{
  await aba('Exames'); await pg.fill('#ex-paciente', 'José da Conceição'); await pg.click('#btn-novo-exame-lab');
  await pg.locator('#lab-exam-modal-overlay').waitFor();
  await pg.evaluate(() => { const m = window.__prescricao.examModal; m.selectedExams.push({ name: 'Hemograma Completo', tuss: '40304361', category: 'Hematologia', observation: '', isCustom: false }, { name: 'Glicose', tuss: '40302040', category: 'Bioquímica', observation: '', isCustom: false }); m._refreshSelectedList(); });
  await pg.fill('#lab-justification', 'Rotina anual');
  await pg.click('#lab-btn-open-templates'); await pg.locator('#md-nome').waitFor();
  await pg.click('#md-salvar'); await pg.waitForTimeout(100);
  assert.equal(await pg.locator('.md-item').count(), 0, 'sem nome não salva');
  await pg.fill('#md-nome', 'Check-up anual'); await pg.click('#md-salvar');
  await pg.locator('.md-item:has-text("Check-up anual")').waitFor();
  assert.match(await pg.locator('.md-item').first().textContent(), /2 exames: Hemograma Completo, Glicose/);
  const salvo = await pg.evaluate(() => [...globalThis.__fs.entries()].filter(([k]) => k.startsWith('user_profiles/u1/modelos_exames/')).map(([, v]) => v));
  assert.equal(salvo.length, 1); assert.equal(salvo[0].tipo, 'lab'); assert.equal(salvo[0].justification, 'Rotina anual'); assert.equal(salvo[0].itens.length, 2);
  // paginação (10 por página) e busca
  await pg.evaluate(() => { for (let i = 1; i <= 11; i++) globalThis.__fs.set('user_profiles/u1/modelos_exames/seed' + i, { tipo: 'lab', name: 'Modelo ' + String(i).padStart(2, '0'), itens: [{ name: 'Exame ' + i, tuss: '9000' + i }] }); });
  await pg.click('#md-fechar'); await pg.click('#lab-btn-open-templates');
  await pg.locator('.md-item').first().waitFor();
  assert.equal(await pg.locator('.md-item').count(), 10);
  assert.match(await pg.locator('.md-overlay').textContent(), /1–10 de 12 · página 1\/2/);
  await pg.click('[data-md-pag="2"]');
  assert.equal(await pg.locator('.md-item').count(), 2);
  await pg.fill('#md-busca', 'check'); await pg.press('#md-busca', 'Enter');
  assert.equal(await pg.locator('.md-item').count(), 1);
  // renomear
  await pg.evaluate(() => { window.__swalValor = 'Check-up 2026'; });
  await pg.click('[data-md-renomear]');
  await pg.locator('.md-item:has-text("Check-up 2026")').waitFor();
  // usar em um pedido novo: soma os exames e preenche a justificativa; o que já estava não repete
  await pg.click('#md-fechar'); await pg.click('#btn-cancel-lab');
  await pg.locator('#lab-exam-modal-overlay').waitFor({ state: 'detached' });
  await pg.click('#btn-novo-exame-lab'); await pg.locator('#lab-exam-modal-overlay').waitFor();
  await pg.click('#lab-btn-open-templates'); await pg.fill('#md-busca', '2026'); await pg.press('#md-busca', 'Enter');
  await pg.click('[data-md-usar]');
  assert.deepEqual(await pg.evaluate(() => window.__prescricao.examModal.selectedExams.map(e => e.name)), ['Hemograma Completo', 'Glicose']);
  assert.equal(await pg.inputValue('#lab-justification'), 'Rotina anual');
  assert.equal(await pg.locator('.md-overlay').count(), 0, 'a janela de modelos fecha depois de usar');
  // excluir
  await pg.click('#lab-btn-open-templates'); await pg.fill('#md-busca', '2026'); await pg.press('#md-busca', 'Enter');
  await pg.click('[data-md-excluir]');
  await pg.locator('.md-item').waitFor({ state: 'detached' });
  assert.equal((await pg.evaluate(() => [...globalThis.__fs.keys()].filter(k => k.startsWith('user_profiles/u1/modelos_exames/') && !k.includes('seed')))).length, 0);
  await pg.click('#md-fechar'); await pg.click('#btn-cancel-lab');
}
step('exames de laboratório: modelos pessoais (salvar, usar sem repetir, buscar, paginar, renomear, excluir)');

// Modelos pessoais de pedido de exames (imagem): o botão fica ao lado do contador; salva com CID e justificativa e volta a usar sem repetir
{
  await aba('Exames'); await pg.fill('#ex-paciente', 'José da Conceição'); await pg.click('#btn-novo-exame-img');
  await pg.locator('#exam-modal-pending-count').waitFor();
  await pg.evaluate(() => { const m = window.__prescricao.examModal; m.pendingExams.push({ modality: 'RX', bodyPart: 'Tórax PA e perfil', side: 'N/A', status: 'pendente', tuss: '40808033', sus: '', susNome: '' }); m.refreshPendingList(); });
  await pg.fill('#exam-modal-cid', 'J18.9'); await pg.fill('#exam-modal-justification', 'Tosse persistente');
  await pg.click('#btn-modelos-exame'); await pg.locator('#md-nome').waitFor();
  await pg.fill('#md-nome', 'RX de tórax'); await pg.click('#md-salvar');
  await pg.locator('.md-item:has-text("RX de tórax")').waitFor();
  const m = await pg.evaluate(() => [...globalThis.__fs.entries()].filter(([k]) => k.startsWith('user_profiles/u1/modelos_exames/') && !k.includes('seed')).map(([, v]) => v));
  assert.equal(m.length, 1); assert.equal(m[0].tipo, 'imagem'); assert.equal(m[0].cid, 'J18.9'); assert.equal(m[0].itens[0].tuss, '40808033');
  assert.equal(await pg.locator('.md-item').count(), 1, 'só aparecem os modelos de imagem (os de laboratório não)');
  await pg.click('[data-md-usar]');   // o exame já está no pedido: não repete
  assert.equal(await pg.evaluate(() => window.__prescricao.examModal.pendingExams.length), 1);
  await pg.click('#btn-cancel-exam');
  await pg.click('[data-md-excluir]').catch(() => {});
}
step('exames de imagem: modelos pessoais (salvar com CID e justificativa, só os de imagem aparecem, usar sem repetir)');

// Calculadoras clínicas: lista, busca, resultado ao vivo, preenchimento pelo cadastro do paciente, copiar texto, nada gravado
{
  await pg.evaluate(async () => { const { chavesIndice } = await import('./src/utils/indiceBusca.js'); const p = { name: 'Calculadora Teste Silva', birthdate: '1950-03-04', gender: 'Feminino' }; globalThis.__fs.set('user_profiles/u1/pacientes/calc1', { ...p, buscaChaves: chavesIndice(p) }); });
  const antes = await pg.evaluate(() => [...globalThis.__fs.keys()].length);
  await aba('Calculadoras');
  assert.equal(await pg.locator('[data-calc-abrir]').count(), 10, 'primeira página: 10 por página');
  await pg.click('[data-pag="calc:2"]');
  assert.equal(await pg.locator('[data-calc-abrir]').count(), 10);
  await aba('Receita'); await aba('Calculadoras');
  await pg.fill('#calc-busca', 'pneumonia');
  assert.equal(await pg.locator('[data-calc-abrir]').count(), 1);
  await pg.click('[data-calc-abrir="curb65"]');
  assert.match(await pg.locator('#calc-resultado').innerText(), /Para calcular, preencha: Frequência respiratória; Idade/);
  await pg.fill('[data-calc-campo="fr"]', '32'); await pg.fill('[data-calc-campo="idade"]', '70'); await pg.check('[data-calc-campo="confusao"]');
  const res = await pg.locator('#calc-resultado').innerText();
  assert.match(res, /3\s*de 5/); assert.match(res, /Risco alto/); assert.match(res, /Apoio à decisão clínica/);
  // paciente do cadastro preenche a idade (e marca "do cadastro"); o resultado muda junto
  await pg.fill('#calc-paciente', 'Calculadora Teste');
  await pg.locator('.ac-item').first().waitFor(); await pg.locator('.ac-item').first().dispatchEvent('mousedown');
  await pg.locator('.calc-cad').first().waitFor();
  assert.ok(Number(await pg.inputValue('[data-calc-campo="idade"]')) >= 70);
  // copiar texto: sem o nome do paciente
  await pg.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await pg.fill('[data-calc-campo="fr"]', '32'); await pg.check('[data-calc-campo="confusao"]').catch(() => {});
  const texto = await pg.evaluate(async () => { document.getElementById('calc-copiar').click(); await new Promise(r => setTimeout(r, 200)); try { return await navigator.clipboard.readText(); } catch { return ''; } });
  if (texto) { assert.match(texto, /CURB-65: \d\/5/); assert.doesNotMatch(texto, /Calculadora Teste/); assert.match(texto, /Conteúdo a conferir/); }
  // outras calculadoras e voltar (estado limpo ao reabrir a aba)
  await pg.click('#calc-voltar');
  await pg.fill('#calc-busca', ''); await pg.click('[data-calc-abrir="ckdepi2021"]');
  await pg.fill('[data-calc-campo="creatinina"]', '1,0'); await pg.fill('[data-calc-campo="idade"]', '50'); await pg.selectOption('[data-calc-campo="sexo"]', 'M');
  assert.match(await pg.locator('#calc-resultado').innerText(), /92 mL\/min\/1,73 m²/);
  await aba('Receita'); await aba('Calculadoras');
  assert.equal(await pg.locator('[data-calc-abrir]').count(), 10, 'reabrir a aba começa limpo');
  // gota: sem critério de entrada não há total; com entrada e crise típica soma pontos (inclui negativos e campo com padrão)
  await pg.fill('#calc-busca', 'gota'); await pg.click('[data-calc-abrir="gota"]');
  assert.match(await pg.locator('#calc-resultado').innerText(), /Critério de entrada não atendido/);
  await pg.check('[data-calc-campo="entrada"]'); await pg.selectOption('[data-calc-campo="articulacao"]', 'mtf1'); await pg.selectOption('[data-calc-campo="tempo"]', 'recorrente'); await pg.selectOption('[data-calc-campo="urato"]', '8a10');
  await pg.check('[data-calc-campo="eritema"]'); await pg.check('[data-calc-campo="toque"]');
  const gota = await pg.locator('#calc-resultado').innerText();
  assert.match(gota, /9\s*de 23/); assert.match(gota, /Classificada como gota \(8 ou mais\)/);
  // Wells: meio ponto aparece com vírgula
  await pg.click('#calc-voltar'); await pg.fill('#calc-busca', 'wells'); await pg.click('[data-calc-abrir="wells-tep"]'); await pg.check('[data-calc-campo="fc"]');
  assert.match(await pg.locator('#calc-resultado').innerText(), /1,5\s*de 12,5/);
  // LES 2019: domínio com "o mais alto presente" (escolha) e exigência de FAN; AR 2010 pede os campos de escolha
  await pg.click('#calc-voltar'); await pg.fill('#calc-busca', 'lupus'); await pg.click('[data-calc-abrir="les-2019"]');
  assert.match(await pg.locator('#calc-resultado').innerText(), /Critério de entrada não atendido/);
  await pg.check('[data-calc-campo="ana"]'); await pg.selectOption('[data-calc-campo="mucocutaneo"]', 'agudo'); await pg.check('[data-calc-campo="especificos"]');
  const les = await pg.locator('#calc-resultado').innerText();
  assert.match(les, /12\s*de 51/); assert.match(les, /Classificado como LES/);
  await pg.click('#calc-voltar'); await pg.fill('#calc-busca', 'artrite reumatoide'); await pg.click('[data-calc-abrir="ar-2010"]');
  await pg.check('[data-calc-campo="sinovite"]');
  assert.match(await pg.locator('#calc-resultado').innerText(), /Para calcular, preencha: Articulações acometidas/);
  // Critérios mais recentes (2022/2023): pré-requisito de vasculite e dois subtotais da SAF
  await pg.click('#calc-voltar'); await pg.fill('#calc-busca', 'granulomatose com poliangiite'); await pg.click('[data-calc-abrir="gpa-2022"]');
  await pg.check('[data-calc-campo="c_anca"]');
  assert.match(await pg.locator('#calc-resultado').innerText(), /Pré-requisito não atendido/);
  await pg.check('[data-calc-campo="vasculite"]'); await pg.check('[data-calc-campo="audicao"]');
  const gpa = await pg.locator('#calc-resultado').innerText();
  assert.match(gpa, /6\s*de 17/); assert.match(gpa, /Classificado como GPA/);
  await pg.click('#calc-voltar'); await pg.fill('#calc-busca', 'antifosfolip'); await pg.click('[data-calc-abrir="saf-2023"]');
  await pg.check('[data-calc-campo="entrada_clinica"]'); await pg.check('[data-calc-campo="entrada_apl"]');
  await pg.selectOption('[data-calc-campo="d1"]', '1'); await pg.selectOption('[data-calc-campo="d7"]', '5');
  assert.match(await pg.locator('#calc-resultado').innerText(), /Não classificado como SAF/);
  await pg.selectOption('[data-calc-campo="d1"]', '3');
  assert.match(await pg.locator('#calc-resultado').innerText(), /Classificado como SAF/);
  // Padrão de campos: interruptor Sim/Não (cinza, vermelho no achado de risco) e campo numérico que recusa letras
  await pg.click('#calc-voltar'); await pg.fill('#calc-busca', 'centor'); await pg.click('[data-calc-abrir="centor-mcisaac"]');
  const cor = () => pg.$eval('[data-calc-campo="exsudato"]', e => getComputedStyle(e).backgroundColor);
  assert.equal(await cor(), 'rgb(203, 213, 225)', 'Não = cinza');
  await pg.check('[data-calc-campo="exsudato"]'); await pg.waitForTimeout(300);   // espera a transição de cor
  assert.equal(await cor(), 'rgb(220, 38, 38)', 'Sim em achado de risco = vermelho');
  await pg.fill('[data-calc-campo="idade"]', ''); await pg.type('[data-calc-campo="idade"]', 'a4b5,6');
  assert.equal(await pg.inputValue('[data-calc-campo="idade"]'), '456', 'idade (inteiro) só aceita dígitos');
  await pg.screenshot({ path: '/tmp/claude-0/-home-user/17dc4153-ce86-5896-b6c0-c3cce5de5bae/scratchpad/calc-sw.png' });
  await pg.click('#calc-voltar'); await pg.fill('#calc-busca', 'imc'); await pg.click('[data-calc-abrir="imc"]');
  await pg.type('[data-calc-campo="peso"]', 'x72,5,3kg');
  assert.equal(await pg.inputValue('[data-calc-campo="peso"]'), '72,53', 'peso aceita um separador decimal');
  // Gerenciador clínico: recomendações desligadas por padrão; ligadas pelo Super Admin aparecem no resultado e no texto
  await pg.click('#calc-voltar'); await pg.fill('#calc-busca', 'gestacional'); await pg.click('[data-calc-abrir="idade-gestacional-dpp"]');
  await pg.fill('#calc-d-dum-txt', '01/01/2026'); await pg.fill('#calc-d-ref-txt', '01/03/2026');
  const igTxt = await pg.locator('#calc-resultado').innerText();
  assert.match(igTxt, /8 semanas e 3 dias/, 'IG pela DUM digitando a data dd/mm/aaaa'); assert.match(igTxt, /08\/10\/2026/, 'DPP pela DUM');
  assert.equal((await pg.locator('#calc-calcular').innerText()).trim(), 'Recalcular', 'botão vira Recalcular com resultado');
  await pg.click('#calc-calcular'); assert.match(await pg.locator('#calc-resultado').innerText(), /8 semanas e 3 dias/, 'Recalcular mantém o resultado');
  // Calendário da gestação: fechado por padrão; o botão faz a lista descer; filtro, ver todos e copiar
  assert.equal(await pg.locator('#cal-painel').count(), 0, 'calendário começa fechado');
  await pg.click('#cal-botao');
  assert.equal(await pg.locator('#cal-painel').count(), 1, 'botão abre o calendário');
  const nEss = await pg.locator('.cal-m').count();
  assert.match(await pg.locator('#cal-painel').innerText(), /Ultrassom morfológico/); assert.match(await pg.locator('#cal-painel').innerText(), /abre em/);
  await pg.check('#cal-todos'); assert.ok(await pg.locator('.cal-m').count() > nEss, 'ver todos mostra mais marcos');
  await pg.selectOption('#cal-grupo', 'vacina'); assert.ok(!/Ultrassom morfológico/.test(await pg.locator('#cal-painel').innerText()), 'filtro por tipo');
  await pg.fill('#calc-d-ref-txt', '15/06/2026'); assert.equal(await pg.locator('#cal-painel').count(), 1, 'calendário continua aberto ao recalcular');
  await pg.screenshot({ path: '/tmp/claude-0/-home-user/17dc4153-ce86-5896-b6c0-c3cce5de5bae/scratchpad/calendario-gestacao.png' });
  await pg.click('#cal-botao'); assert.equal(await pg.locator('#cal-painel').count(), 0, 'botão fecha o calendário');
  await pg.fill('#calc-d-ref-txt', '01/03/2026');
  await pg.click('#calc-limpar');
  assert.equal(await pg.inputValue('#calc-d-dum-txt'), '', 'Limpar zera os campos');
  assert.equal((await pg.locator('#calc-calcular').innerText()).trim(), 'Calcular', 'sem resultado o botão volta a Calcular');
  assert.match(await pg.locator('#calc-resultado').innerText(), /Para calcular, preencha/);
  await pg.click('#calc-voltar'); await pg.fill('#calc-busca', 'apgar'); await pg.click('[data-calc-abrir="apgar"]');
  assert.equal(await pg.locator('.calc-cartao svg').count(), 15, 'Apgar: 5 critérios x 3 opções, todas com figura');
  for (const campo of ['fc', 'resp', 'tonus', 'irrit', 'cor']) await pg.locator(`[data-calc-campo="${campo}"][value="2"]`).evaluate(el => el.click());
  assert.match(await pg.locator('#calc-resultado').innerText(), /Normal \(7 a 10\)/, 'cartões com figura calculam');
  await pg.screenshot({ path: '/tmp/claude-0/-home-user/17dc4153-ce86-5896-b6c0-c3cce5de5bae/scratchpad/apgar-cartoes.png', fullPage: true });
  await pg.click('#calc-voltar'); await pg.fill('#calc-busca', 'capurro'); await pg.click('[data-calc-abrir="capurro-somatico"]');
  await pg.screenshot({ path: '/tmp/claude-0/-home-user/17dc4153-ce86-5896-b6c0-c3cce5de5bae/scratchpad/capurro-cartoes.png', fullPage: true });
  await pg.click('#calc-voltar'); await pg.fill('#calc-busca', 'ballard'); await pg.click('[data-calc-abrir="new-ballard"]');
  assert.equal(await pg.locator('.calc-cartao svg').count(), 5 + 6 + 5 + 7 + 6 + 6, 'New Ballard: 6 critérios neuromusculares com figura');
  for (const c of ['postura', 'janela', 'recuo', 'poplitea', 'cachecol', 'calcanhar']) await pg.locator(`[data-calc-campo="${c}"][value="2"]`).evaluate(el => el.click());
  for (const c of ['pele', 'lanugo', 'plantar', 'mama', 'olho']) await pg.selectOption(`[data-calc-campo="${c}"]`, '2');
  await pg.selectOption('[data-calc-campo="genitais"]', 'm2');
  assert.match(await pg.locator('#calc-resultado').innerText(), /34\s*semanas/, 'New Ballard: 24 pontos = 34 semanas');
  await pg.screenshot({ path: '/tmp/claude-0/-home-user/17dc4153-ce86-5896-b6c0-c3cce5de5bae/scratchpad/ballard-cartoes.png', fullPage: true });
  await pg.click('#calc-voltar'); await pg.fill('#calc-busca', 'oms'); await pg.click('[data-calc-abrir="crescimento-oms"]');
  await pg.selectOption('[data-calc-campo="sexo"]', 'F');
  await pg.fill('#calc-d-nascimento-txt', '01/01/2025'); await pg.fill('#calc-d-dataMedida-txt', '01/01/2026');
  await pg.fill('[data-calc-campo="peso"]', '9'); await pg.fill('[data-calc-campo="estatura"]', '74'); await pg.fill('[data-calc-campo="pc"]', '45');
  const oms = await pg.locator('#calc-resultado').innerText();
  assert.match(oms, /Peso para a idade: z = /); assert.match(oms, /Perímetro cefálico para a idade: z = /); assert.match(oms, /IMC para a idade/); assert.match(oms, /Peso para o comprimento ou estatura/, 'crescimento OMS: 5 indicadores');
  await pg.fill('[data-calc-campo="pb"]', '14'); await pg.fill('[data-calc-campo="pt"]', '8'); await pg.fill('[data-calc-campo="ps"]', '6');
  await pg.fill('#calc-d-dataAnterior-txt', '01/07/2025'); await pg.fill('[data-calc-campo="pesoAnterior"]', '7.5'); await pg.fill('[data-calc-campo="estaturaAnterior"]', '68'); await pg.fill('[data-calc-campo="pcAnterior"]', '43');
  const oms2 = await pg.locator('#calc-resultado').innerText();
  assert.match(oms2, /Perímetro do braço para a idade: z = /); assert.match(oms2, /Prega cutânea tricipital para a idade/); assert.match(oms2, /Prega cutânea subescapular/);
  assert.match(oms2, /Velocidade de ganho de peso \(intervalo de 6 meses\)/); assert.match(oms2, /Velocidade de crescimento em comprimento/); assert.match(oms2, /Velocidade de crescimento do perímetro cefálico/, 'crescimento OMS: braço, pregas e velocidades');
  assert.ok(await pg.locator('#calc-resultado svg.calc-grafico').count() >= 10, 'crescimento OMS: um gráfico por indicador');
  assert.ok(await pg.locator('#calc-resultado svg.calc-grafico circle').count() >= 10, 'crescimento OMS: ponto da criança nos gráficos (z e percentis)');
  assert.match(await pg.locator('#calc-resultado svg.calc-grafico circle').first().evaluate((c) => c.nextElementSibling.textContent), /percentil/, 'crescimento OMS: percentil no ponto');
  await pg.check('input[name="calc-graf-modo"][value="p"]'); assert.ok(await pg.locator('#calc-resultado .g-p svg').first().isVisible() && !(await pg.locator('#calc-resultado .g-z svg').first().isVisible()), 'crescimento OMS: alterna escore z e percentis');
  await pg.screenshot({ path: '/tmp/claude-0/-home-user/17dc4153-ce86-5896-b6c0-c3cce5de5bae/scratchpad/crescimento-oms.png', fullPage: true });
  await pg.click('#calc-voltar'); await pg.fill('#calc-busca', 'pneumonia'); await pg.click('[data-calc-abrir="curb65"]');
  const curbCompleto = async () => { await pg.check('[data-calc-campo="confusao"]'); await pg.fill('[data-calc-campo="fr"]', '32'); await pg.fill('[data-calc-campo="idade"]', '70'); };
  await curbCompleto();
  assert.match(await pg.locator('#calc-resultado').innerText(), /Risco/, 'resultado completo');
  assert.ok(!/Recomendação/.test(await pg.locator('#calc-resultado').innerText()), 'padrão: sem recomendação');
  await pg.evaluate(() => { globalThis.__fs.set('clinical_settings/calculadoras', { recomendacoes: { ativas: true, porCalculadora: {} }, avisos: { populacao: true, cuidados: false, notas: true } }); });
  await aba('Receita'); await aba('Calculadoras'); await pg.fill('#calc-busca', 'pneumonia'); await pg.click('[data-calc-abrir="curb65"]');
  await curbCompleto();
  assert.match(await pg.locator('#calc-resultado').innerText(), /Recomendação \(a conferir\)/);
  assert.ok(!/Cuidados/.test(await pg.locator('section.card').innerText()), 'cuidados desligados no Gerenciador clínico');
  await pg.evaluate(() => { globalThis.__fs.delete('clinical_settings/calculadoras'); });
  // tela do Super Admin (mesma classe usada no painel), com serviços de teste
  const adm = await pg.evaluate(async () => {
    const { GerenciadorClinicoPage } = await import('./src/ui/GerenciadorClinicoPage.js');
    const div = document.createElement('div'); div.id = 'gc-teste'; document.body.appendChild(div);
    window.__gcSalvo = null;
    const pagina = new GerenciadorClinicoPage(div, { carregar: async () => null, salvar: async (c) => { window.__gcSalvo = JSON.parse(JSON.stringify(c)); }, carregarOcultas: async () => ['apgar'], salvarOcultas: async (o) => { window.__gcOcultas = o; }, origem: 'https://site.exemplo', toast: {} });
    await pagina.render();
    return div.querySelectorAll('input.sw[data-gc]:not([data-gc^="pub:"])').length;
  });
  assert.ok(adm >= 11, 'interruptores do Gerenciador clínico');
  assert.equal(await pg.locator('#gc-teste input[data-gc="calc:curb65"]').isDisabled(), true, 'por calculadora fica travado com a chave geral desligada');
  await pg.check('#gc-teste input[data-gc="rec:global"]');
  assert.equal(await pg.locator('#gc-teste input[data-gc="calc:curb65"]').isDisabled(), false);
  await pg.uncheck('#gc-teste input[data-gc="calc:curb65"]'); await pg.uncheck('#gc-teste input[data-gc="aviso:notas"]');
  await pg.click('#gc-teste #gc-salvar');
  assert.deepEqual(await pg.evaluate(() => window.__gcSalvo), { recomendacoes: { ativas: true, porCalculadora: { curb65: false } }, avisos: { populacao: true, cuidados: true, notas: false } });
  // links das calculadoras na página pública: lista paginada com link curto, ocultar/mostrar e salvar
  const mVis = (await pg.locator('#gc-publico').innerText()).match(/(\d+) de (\d+) visíveis/);   // não depende de quantas calculadoras existem
assert.ok(mVis && Number(mVis[2]) - Number(mVis[1]) === 1, 'uma oculta vinda do banco');
  assert.equal(await pg.locator('#gc-teste input[data-gc="pub:apgar"]').count() + await pg.locator('#gc-pub-lista input.sw').count() > 0, true);
  assert.equal(await pg.locator('#gc-pub-lista input.sw').count(), 10, 'lista paginada de 10 em 10');
  await pg.fill('#gc-pub-busca', 'curb'); assert.match(await pg.locator('#gc-pub-lista').innerText(), /https:\/\/site\.exemplo\/c\/curb65/);
  await pg.uncheck('#gc-teste input[data-gc="pub:curb65"]');
  assert.match(await pg.locator('#gc-publico').innerText(), new RegExp(`${Number(mVis[2]) - 2} de ${mVis[2]} visíveis`));
  await pg.fill('#gc-pub-busca', ''); await pg.selectOption('#gc-pub-filtro', 'ocultas');
  assert.equal(await pg.locator('#gc-pub-lista input.sw').count(), 2, 'filtro só ocultas');
  await pg.click('#gc-teste #gc-salvar');
  assert.deepEqual(await pg.evaluate(() => window.__gcOcultas.slice().sort()), ['apgar', 'curb65'], 'salva os códigos ocultos');
  await pg.click('#gc-pub-todas'); assert.match(await pg.locator('#gc-publico').innerText(), new RegExp(`${mVis[2]} de ${mVis[2]} visíveis`));
  await pg.evaluate(() => document.getElementById('gc-teste').remove());
  // Revisão das calculadoras (Super Admin): lista, janela com interruptores, nome/data/observação, histórico
  await pg.evaluate(async () => {
    const { RevisaoCalculadorasPage } = await import('./src/ui/RevisaoCalculadorasPage.js');
    const div = document.createElement('div'); div.id = 'rv-teste'; document.body.appendChild(div);
    window.__rvSalvo = null; window.__rvHist = [];
    const pagina = new RevisaoCalculadorasPage(div, {
      carregar: async () => ({}), historico: async () => window.__rvHist, toast: {}, usuario: 'Dra. Teste', uid: 'u1',
      salvar: async (id, doc, linhas) => { window.__rvSalvo = JSON.parse(JSON.stringify({ id, doc, linhas })); window.__rvHist = linhas.map(l => ({ ...l })).reverse(); },
    });
    await pagina.render();
  });
  assert.equal(await pg.locator('#rv-teste [data-rev-linha]').count(), 10, 'lista paginada (10 por página)');
  await pg.fill('#rv-teste #rev-busca', 'curb'); await pg.click('#rv-teste [data-rev-abrir="curb65"]');
  assert.equal(await pg.inputValue('#rv-teste #rev-nome'), 'Dra. Teste', 'nome do revisor vem do login');
  await pg.click('#rv-teste #rev-salvar'); assert.match(await pg.locator('#rv-teste [role=dialog]').innerText(), /Nada foi alterado/);
  await pg.click('#rv-teste [data-rev-item="regras"] summary');
  assert.match(await pg.locator('#rv-teste [data-rev-conteudo="regras"]').innerText(), /Campos:[\s\S]*Casos de teste/, 'janela mostra regras e testes');
  await pg.check('#rv-teste [data-rev-sw="regras"]'); await pg.fill('#rv-teste [data-rev-obs="regras"]', 'conferido na fonte');
  await pg.click('#rv-teste #rev-salvar');
  const rv = await pg.evaluate(() => window.__rvSalvo);
  assert.equal(rv.id, 'curb65'); assert.equal(rv.doc.itens.regras.revisado, true); assert.equal(rv.doc.itens.regras.revisor, 'Dra. Teste'); assert.equal(rv.doc.itens.regras.obs, 'conferido na fonte');
  assert.equal(rv.linhas.length, 2 - 1, 'histórico só do que mudou');
  assert.match(await pg.locator('#rv-teste [data-rev-linha="curb65"]').innerText(), /revisão parcial|1\/\d/, 'lista mostra o andamento');
  await pg.click('#rv-teste [data-rev-abrir="curb65"]'); await pg.click('#rv-teste [data-rev-aba="historico"]');
  assert.match(await pg.locator('#rv-teste [role=dialog]').innerText(), /Dra\. Teste marcou como revisado/, 'histórico de revisões');
  assert.match(await pg.locator('#rv-teste [role=dialog]').innerText(), /Ver o texto revisado/, 'histórico guarda o texto revisado');
  await pg.click('#rv-teste [data-rev-aba="mudancas"]'); await pg.click('#rv-teste #rev-fechar');
  await pg.evaluate(() => document.getElementById('rv-teste').remove());
  await aba('Receita'); await aba('Calculadoras');
  assert.equal(await pg.evaluate(() => [...globalThis.__fs.keys()].length), antes, 'nada foi gravado no banco');
}
step('calculadoras: busca, resultado ao vivo, preenchimento pelo cadastro, copiar texto sem nome, nada gravado');

// --- Navegação por endereço: aba/paciente no #, Voltar/Avançar, link aberto, LGPD e dado não salvo ---
{
  const hash = () => pg.evaluate(() => location.hash);
  const abaAtiva = () => pg.evaluate(() => window.__prescricao.aba);
  const irPeloEndereco = (h) => pg.evaluate((x) => { history.pushState(null, '', x); dispatchEvent(new PopStateEvent('popstate')); }, h);
  await aba('Receita'); await aba('Pacientes');
  assert.equal(await hash(), '#pacientes', 'aba no endereço');
  await aba('Atestado');
  assert.equal(await hash(), '#atestado');
  await pg.goBack(); await pg.waitForFunction(() => window.__prescricao.aba === 'pacientes');
  assert.equal(await hash(), '#pacientes', 'Voltar volta à aba anterior');
  await pg.goForward(); await pg.waitForFunction(() => window.__prescricao.aba === 'atestado');
  // link com paciente: só o id interno
  await irPeloEndereco('#resultados/pg1');
  await pg.waitForFunction(() => window.__prescricao.aba === 'resultados' && window.__prescricao.res.pacienteId === 'pg1');
  assert.equal(await hash(), '#resultados/pg1');
  assert.doesNotMatch(await hash(), /Paginacao|Teste/i, 'o nome do paciente nunca vai para o endereço');
  await irPeloEndereco('#pacientes/pg1');
  await pg.waitForFunction(() => window.__prescricao.aba === 'pacientes' && window.__prescricao.pacienteSel === 'pg1');
  assert.ok(await pg.locator('#btn-salvar-pac').count(), 'ficha aberta pelo endereço');
  // id que não existe: fica na aba, sem paciente
  await irPeloEndereco('#resultados/nao-existe');
  await pg.waitForFunction(() => window.__prescricao.aba === 'resultados');
  assert.equal(await pg.evaluate(() => window.__prescricao.res.pacienteId), '', 'sem acesso ao id: nenhum paciente');
  // endereço com nome (inseguro) ou aba desconhecida: cai na aba válida, sem erro
  await irPeloEndereco('#resultados/Maria%20Silva');
  await pg.waitForFunction(() => window.__prescricao.aba === 'resultados');
  await irPeloEndereco('#qualquer-coisa');
  await pg.waitForFunction(() => window.__prescricao.aba === 'receita');
  // dado não salvo: recusar a pergunta mantém a ficha e o endereço
  await irPeloEndereco('#pacientes/pg1');
  await pg.waitForFunction(() => window.__prescricao.pacienteSel === 'pg1');
  await pg.fill('#pc-mae', 'Mae Alterada');
  globalThis.__recusar = 1;
  await aba('Atestado');
  assert.equal(await abaAtiva(), 'pacientes', 'recusou: continua na ficha');
  assert.equal(await pg.inputValue('#pc-mae'), 'Mae Alterada', 'o que foi digitado continua');
  globalThis.__recusar = 1;
  await pg.goBack().catch(() => {});
  await pg.waitForTimeout(300);
  assert.equal(await hash(), '#pacientes/pg1', 'o endereço volta a ser o da ficha que continua aberta');
  assert.equal(await abaAtiva(), 'pacientes', 'Voltar com dado não salvo e resposta "ficar": nada muda');
  await aba('Atestado');   // aceita: sai
  assert.equal(await abaAtiva(), 'atestado');
}
step('navegação por endereço: aba e paciente no #, Voltar/Avançar, link, id inexistente, nome fora do endereço, dado não salvo');

assert.deepEqual(errors, []);
await browser.close(); srv.close();
console.log(`${n} verificações ok`);
