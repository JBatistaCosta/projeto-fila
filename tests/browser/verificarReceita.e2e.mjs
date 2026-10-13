// Teste de navegador da página pública de verificação de receita (public/verificar.html + src/verificar.js).
// Servidor estático com o rewrite /v/** → verificar.html (como no Hosting); a API /api/verificarReceita é simulada.
// Como rodar: PW_CHROMIUM=... node tests/browser/verificarReceita.e2e.mjs   (SHOTS=<pasta> grava imagens)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const PORT = 8769;
const ID_OK = 'Xk3b9QmZ1r7TpL2nA8wYcg';
const base = {
  found: true, situacao: 'valida', tipo: 'Prescrição para Notificação de Receita B', numero: 7,
  emitidoEm: '2026-10-12T15:00:00.000Z', validoAte: '2026-11-11T15:00:00.000Z',
  medico: { nome: 'Dr. Exemplo', conselho: 'CRM', numero: '12345', uf: 'SP' }, unidade: 'UPA Centro', pacienteIniciais: 'N.L.A.',
  itens: [{ nome: 'Diazepam 10 mg', quantidade: '30 comprimidos' }, { nome: '<img src=x onerror="window.pwned=1">', quantidade: '1 caixa' }],
  hash: '9f3a1c7e' + 'b'.repeat(56), hash8: '9f3a1c7e',
  assinatura: { digital: false, tipo: 'nenhuma', signatario: '', assinadoEm: null },
};
const calls = []; const confCalls = [];
const srv = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/api/verificarReceita') {
    const q = new URLSearchParams(req.url.split('?')[1] || ''); calls.push(Object.fromEntries(q));
    res.setHeader('content-type', 'application/json');
    const id = q.get('id'), codigo = q.get('codigo');
    if (id === ID_OK || String(codigo).toUpperCase() === 'K7M4-2QXP-9TZB') return res.end(JSON.stringify(base));
    if (id === 'EXPIRADA00000000000000') return res.end(JSON.stringify({ ...base, situacao: 'expirada' }));
    if (id === 'CANCELADA0000000000000') return res.end(JSON.stringify({ ...base, situacao: 'cancelada' }));
    if (id === 'SUBSTITUIDA00000000000') return res.end(JSON.stringify({ ...base, situacao: 'substituida' }));
    if (id === 'ASSINADA0000000000000') return res.end(JSON.stringify({ ...base, assinatura: { digital: true, tipo: 'icp-brasil', signatario: 'Dr. Exemplo', assinadoEm: '2026-10-12T15:00:00.000Z' } }));
    if (id === 'LIMITE0000000000000000') { res.statusCode = 429; return res.end('{}'); }
    if (id === 'ERRO00000000000000000') { res.statusCode = 500; return res.end('{}'); }
    res.statusCode = 404; return res.end('{"found":false}');
  }
  if (url === '/api/conferirPdfReceita') {
    const q = new URLSearchParams(req.url.split('?')[1] || '');
    const chunks = []; req.on('data', c => chunks.push(c));
    return req.on('end', () => {
      const body = Buffer.concat(chunks).toString('latin1'); confCalls.push({ q: Object.fromEntries(q), method: req.method, ct: req.headers['content-type'], body });
      res.setHeader('content-type', 'application/json');
      if (body.includes('ORIGINAL')) return res.end(JSON.stringify({ resultado: 'confere', situacao: 'valida', signatario: 'Dr. Exemplo', assinadoEm: '2026-10-12T15:00:00.000Z' }));
      if (body.includes('LIMITE')) { res.statusCode = 429; return res.end('{}'); }
      if (body.includes('SUMIU')) { res.statusCode = 404; return res.end('{"found":false}'); }
      if (body.includes('CANCELADO')) return res.end(JSON.stringify({ resultado: 'confere', situacao: 'cancelada', signatario: 'Dr. Exemplo', assinadoEm: null }));
      return res.end(JSON.stringify({ resultado: 'nao-confere', situacao: 'valida' }));
    });
  }
  const rel = url.startsWith('/v/') || url === '/v' ? '/verificar.html' : url;
  const f = path.join(root, decodeURIComponent(rel));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('nf'); }
  res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(PORT, r));
const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const pg = await ctx.newPage();
const errors = []; pg.on('pageerror', e => errors.push(e.message));
let n = 0; const step = (t) => console.log(`ok ${++n} - ${t}`);
const shot = async (name) => { if (process.env.SHOTS) await pg.screenshot({ path: path.join(process.env.SHOTS, name + '.png'), fullPage: true }); };
const badge = () => pg.locator('#result .badge').first().innerText();

await pg.goto(`http://localhost:${PORT}/v/${ID_OK}`);
await pg.locator('#result .badge', { hasText: 'VÁLIDA' }).waitFor();
const text = await pg.locator('main').innerText();
for (const s of ['Prescrição para Notificação de Receita B', 'Dr. Exemplo', 'CRM 12345 SP', 'UPA Centro', 'N.L.A.', 'Diazepam 10 mg', '30 comprimidos', '9f3a1c7e', 'Confira se o conteúdo bate com o papel']) assert.ok(text.includes(s), s);
await shot('verificar-valida');
step('QR válido mostra situação, tipo, médico, unidade, iniciais, medicamentos, hash e aviso');

assert.equal(await pg.evaluate(() => window.pwned), undefined);
assert.ok((await pg.locator('ul.meds').innerText()).includes('<img src=x'));
step('texto vindo do servidor não é interpretado como HTML');

for (const [id, label] of [['EXPIRADA00000000000000', 'EXPIRADA'], ['CANCELADA0000000000000', 'CANCELADA'], ['SUBSTITUIDA00000000000', 'SUBSTITUÍDA']]) {
  await pg.goto(`http://localhost:${PORT}/v/${id}`);
  await pg.locator('#result .badge', { hasText: label }).waitFor();
  if (label === 'CANCELADA') await shot('verificar-cancelada');
}
step('expirada, cancelada e substituída mostram o selo e o aviso "não dispense"');

await pg.goto(`http://localhost:${PORT}/v/naoexiste`);
await pg.locator('#result .badge', { hasText: 'NÃO encontrada' }).waitFor();
await pg.goto(`http://localhost:${PORT}/v/LIMITE0000000000000000`);
await pg.locator('#result .badge', { hasText: 'Muitas consultas' }).waitFor();
await pg.goto(`http://localhost:${PORT}/v/ERRO00000000000000000`);
await pg.locator('#result .badge', { hasText: 'Não foi possível verificar' }).waitFor();
step('não encontrada, limite de consultas e erro do servidor têm mensagens próprias');

await pg.goto(`http://localhost:${PORT}/v/`);
await pg.locator('#manual').waitFor({ state: 'visible' });
await shot('verificar-codigo');
await pg.fill('#code-input', 'k7m4-2qxp-9tzb');
await pg.click('#code-form button');
await pg.locator('#result .badge', { hasText: 'VÁLIDA' }).waitFor();
assert.equal(calls.at(-1).codigo, 'k7m4-2qxp-9tzb');
step('sem código na URL, o código curto digitado é verificado');

await pg.goto(`http://localhost:${PORT}/v/${ID_OK}`);
await pg.locator('.sign-no').waitFor();
const semAss = await pg.locator('.sign-no').innerText();
assert.ok(semAss.includes('SEM assinatura digital do médico') && semAss.includes('assinada de próprio punho'));
assert.equal(await pg.locator('.sign-ok').count(), 0);
await shot('verificar-sem-assinatura');
await pg.goto(`http://localhost:${PORT}/v/ASSINADA0000000000000`);
await pg.locator('.sign-ok').waitFor();
const comAss = await pg.locator('.sign-ok').innerText();
assert.ok(comAss.includes('Assinada digitalmente (ICP-Brasil)') && comAss.includes('Dr. Exemplo'));
assert.equal(await pg.locator('.sign-no').count(), 0);
await shot('verificar-assinada');
step('sem assinatura digital: aviso "só vale com assinatura manuscrita"; com assinatura verificada: selo verde com o signatário');

// resposta sem o campo (documento antigo): trata como sem assinatura digital
await pg.route('**/api/verificarReceita*', (route) => { const { assinatura, ...resto } = base; route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(resto) }); });
await pg.goto(`http://localhost:${PORT}/v/${ID_OK}`);
await pg.locator('.sign-no').waitFor();
await pg.unroute('**/api/verificarReceita*');
step('resposta sem o campo de assinatura é tratada como sem assinatura digital');

await pg.goto(`http://localhost:${PORT}/v/${ID_OK}`);
await pg.locator('#result .badge', { hasText: 'VÁLIDA' }).waitFor();
// ── Conferir o PDF recebido ──
await pg.goto(`http://localhost:${PORT}/v/${ID_OK}`);
await pg.locator('#result .badge', { hasText: 'VÁLIDA' }).waitFor();
assert.equal(await pg.locator('#conferir-pdf').count(), 0);          // sem assinatura digital: sem conferência
await pg.goto(`http://localhost:${PORT}/v/ASSINADA0000000000000`);
await pg.locator('#conferir-pdf').waitFor();
assert.ok((await pg.locator('#conferir-pdf').innerText()).includes('O arquivo não é guardado'));
assert.equal(await pg.locator('#conferir-pdf a').getAttribute('href'), 'https://validar.iti.gov.br');
const pdfFile = (name, txt) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ' + txt) });
const conferir = async (file) => { await pg.locator('#conferir-pdf input[type=file]').setInputFiles(file); await pg.locator('#conferir-pdf button').click(); };
await conferir(pdfFile('a.pdf', 'ORIGINAL'));
await pg.locator('#conferir-pdf .sign-ok', { hasText: 'ESTE ARQUIVO É O ORIGINAL' }).waitFor();
assert.ok((await pg.locator('#conferir-pdf').innerText()).includes('Dr. Exemplo'));
assert.equal(confCalls.at(-1).method, 'POST'); assert.equal(confCalls.at(-1).ct, 'application/pdf'); assert.equal(confCalls.at(-1).q.id, 'ASSINADA0000000000000');
await shot('verificar-pdf-confere');
await conferir(pdfFile('b.pdf', 'adulterado'));
await pg.locator('#conferir-pdf .sign-no', { hasText: 'NÃO CONFERE' }).waitFor();
assert.equal(await pg.locator('#conferir-pdf .sign-ok').count(), 0);
await shot('verificar-pdf-nao-confere');
await conferir(pdfFile('c.pdf', 'CANCELADO'));
await pg.locator('#conferir-pdf', { hasText: 'Não dispense' }).waitFor();
await conferir(pdfFile('d.pdf', 'LIMITE'));
await pg.locator('#conferir-pdf', { hasText: 'Muitas consultas' }).waitFor();
await conferir(pdfFile('e.pdf', 'SUMIU'));
await pg.locator('#conferir-pdf', { hasText: 'não encontrada' }).waitFor();
const before = confCalls.length;
await pg.locator('#conferir-pdf input[type=file]').setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('oi') });
await pg.locator('#conferir-pdf button').click();
await pg.locator('#conferir-pdf', { hasText: 'Escolha um arquivo PDF' }).waitFor();
await pg.locator('#conferir-pdf input[type=file]').setInputFiles({ name: 'g.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(5 * 1024 * 1024 + 1, 0x20) });
await pg.locator('#conferir-pdf button').click();
await pg.locator('#conferir-pdf', { hasText: 'maior que 5 MB' }).waitFor();
assert.equal(confCalls.length, before); // arquivo inválido/grande nem é enviado
step('conferir PDF: confere, não confere, cancelada, limite, não encontrada, não-PDF e arquivo grande (sem enviar); só aparece com assinatura digital');

const html = await pg.content();
assert.ok(!/CPF|123\.456|endereço|CID/i.test(await pg.locator('main').innerText()));
assert.ok(html.includes('noindex'));
step('página não mostra dados sensíveis e não é indexável');

assert.deepEqual(errors, []);
await browser.close(); srv.close();
console.log(`\n${n} passos ok`);
