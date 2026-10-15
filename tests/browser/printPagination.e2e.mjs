// Teste de navegador da paginação da impressão pela ALTURA REAL (ui/PrescriptionView.js + utils/printPagination.js).
// Garante: (1) nenhuma via passa da folha (assinatura, QR e rodapé sempre visíveis); (2) o teto de medicamentos por folha
// continua valendo (comum 9, especial 3); (3) posologia longa quebra a folha antes do teto. Sem Firebase.
// Como rodar: PW_CHROMIUM=/caminho/do/chromium node tests/browser/printPagination.e2e.mjs   (SHOTS=<pasta> grava imagens)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8' };
const PORT = 8771;
const page = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body>
<script type="module">
 import { PrescriptionView } from '/src/ui/PrescriptionView.js';
 localStorage.setItem('doctorSettings', JSON.stringify({ name: 'João da Silva', crm: '123456', uf: 'SP', room: 'Consultório 3' }));
 const LONGO = 'Tomar 1 comprimido pela manhã e 1 à noite, após as refeições, com um copo cheio de água. Não interromper o tratamento sem orientação médica. Evitar bebidas alcoólicas e dirigir veículos ou operar máquinas enquanto estiver em uso do medicamento. Retornar em 30 dias para reavaliação com exames laboratoriais e eletrocardiograma. Em caso de sonolência excessiva, reduzir a dose pela metade e procurar atendimento.';
 const qr = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#000"/></svg>');
 const ver = { qr, url: 'https://sistema.regexmed.com.br/v?c=AB12-CD34', codigoCurto: 'AB12-CD34', hash8: '9f3a1c7e', validoAte: '2026-11-12T00:00:00Z', assinatura: { digital: false } };
 const data = { name: 'Maria Aparecida dos Santos Oliveira', birthdate: '1984-03-12', age: '42 anos', gender: 'Feminino', cpf: '123.456.789-09', cns: '700 0000 0000 0000', cid: 'E66.9', address: 'Rua das Flores, 123 - Centro', items: [] };
 const config = { nomeMantenedora: 'PREFEITURA MUNICIPAL', nomeSecundaria: 'SECRETARIA DE SAÚDE', nomeInstituicao: 'UPA Dr. Fulano', endereco: 'Av. Principal, 1000', cidade: 'Exemplo', uf: 'SP', contato1: '(11) 3000-0000' };
 // monta o HTML de impressão de um documento e o abre num iframe: o teste mede cada folha do HTML real
 window.render = (n, usage, printType, withCid = printType === 'ESPECIAL', rich = false) => {
   const items = Array.from({ length: n }, (_, i) => ({ name: 'Medicamento ' + (i + 1), display: rich ? { brand: 'Succinato de Metoprolol Genérico Marca Longa XR ' + (i + 1), concentration: '150 mg', presentation: '500 mg · comprimido · CT BL 20', substances: [{ name: 'Princípio Ativo ' + (i + 1), dosage: '500 mg' }] } : null, usage, total: '30 comprimidos', cid: withCid ? 'F41.1' : '', cid_name: 'Ansiedade' }));
   const html = PrescriptionView.getPrintDocumentsHTML(data, config, { displayName: 'x' }, [{ items, printType, title: null, note: '', verification: ver }]);
   const f = document.createElement('iframe'); f.style.cssText = 'width:297mm;height:210mm;border:0'; document.body.appendChild(f);
   f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
   const d = f.contentDocument;
   const sheets = [...d.querySelectorAll('.sheet')].map(sh => {
     const via = sh.querySelector('.via');
     return { meds: sh.querySelectorAll('.via')[0].querySelectorAll('.med-num').length, over: via.scrollHeight - via.clientHeight,
       signature: !!sh.querySelector('.signature-area') && sh.querySelector('.signature-area').getBoundingClientRect().bottom <= sh.getBoundingClientRect().bottom,
       qr: !!sh.querySelector('.verify-qr'), footer: !!sh.querySelector('.system-footer'), comprador: !!sh.querySelector('.special-footer') };
   });
   // alinhamento: número, 1ª linha do nome e total na MESMA linha (o princípio ativo fica abaixo)
   const line = d.querySelector('.med-line');
   const r = (el) => el.getBoundingClientRect();
   const nameFirstLine = r(line.querySelector('.med-name'));
   const probe = { numTop: r(line.querySelector('.med-num')).top, qtyTop: r(line.querySelector('.med-qty')).top, nameTop: nameFirstLine.top, nameH: nameFirstLine.height, subTop: line.querySelector('.med-subst') ? r(line.querySelector('.med-subst')).top : null };
   // pontilhado: a borda inferior fica na linha de base do texto da 1ª linha do nome
   const sp = document.createElement('span'); sp.style.cssText = 'display:inline-block;width:0;height:0'; line.querySelector('.med-name').prepend(sp);
   probe.baseline = r(sp).bottom; sp.remove();
   probe.dotsBottom = r(line.querySelector('.med-dots')).bottom;
   probe.qtyRight = r(line.querySelector('.med-qty')).right; probe.boxRight = r(line.closest('.prescription-border')).right; probe.dotsW = r(line.querySelector('.med-dots')).width;
   sheets.probe = probe;
   return { sheets: [...sheets], probe };
 };
 window.ready = true;
</script></body></html>`;
const srv = http.createServer((req, res) => {
  if (req.url === '/t.html') { res.setHeader('content-type', types['.html']); return res.end(page); }
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('nf'); }
  res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(PORT, r));
const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
const pg = await (await browser.newContext({ viewport: { width: 1200, height: 900 } })).newPage();
const errors = []; pg.on('pageerror', e => errors.push(e.message));
pg.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(r.status() + ' ' + r.url()); });
await pg.goto(`http://localhost:${PORT}/t.html`); await pg.waitForFunction(() => window.ready);
let lastProbe = null;
const render = async (n, usage, type, withCid, rich) => { const r = await pg.evaluate(([a, b, c, d, e]) => window.render(a, b, c, d, e), [n, usage, type, withCid, rich]); lastProbe = r.probe; return r.sheets; };
const LONGO = 'Tomar 1 comprimido pela manhã e 1 à noite, após as refeições, com um copo cheio de água. Não interromper o tratamento sem orientação médica. Evitar bebidas alcoólicas e dirigir veículos ou operar máquinas enquanto estiver em uso do medicamento. Retornar em 30 dias para reavaliação com exames laboratoriais e eletrocardiograma. Em caso de sonolência excessiva, reduzir a dose pela metade e procurar atendimento.';
const completa = (s) => s.signature && s.qr && s.footer;
let n = 0; const step = (t) => console.log(`ok ${++n} - ${t}`);

let s = await render(9, 'Tomar 1 comprimido por dia.', 'SIMPLES');
assert.deepEqual(s.map(x => x.meds), [9]); assert.ok(s.every(x => x.over <= 1 && completa(x)));
step('comum: 9 itens curtos cabem numa folha (novo teto; usa o modo compacto)');

s = await render(10, 'Tomar 1 comprimido por dia.', 'SIMPLES');
assert.equal(s.length, 2, 'não precisa de mais de 2 folhas');
assert.ok(s.every(x => x.meds <= 9 && x.over <= 1 && completa(x)), JSON.stringify(s));
assert.equal(s.reduce((a, x) => a + x.meds, 0), 10);
step(`comum: 10 itens curtos em 2 folhas (${s.map(x => x.meds).join('+')}); o compacto só entra se reduzir folhas, aqui não reduz`);

s = await render(9, LONGO, 'SIMPLES');
assert.ok(s.length > 1, 'posologia longa não cabe em 9 itens: tem de quebrar');
assert.ok(s.every(x => x.meds <= 9 && x.over <= 1 && completa(x)), JSON.stringify(s));
assert.equal(s.reduce((a, x) => a + x.meds, 0), 9, 'nenhum item some');
step(`comum com posologia longa: quebra pela altura em ${s.length} folhas (${s.map(x => x.meds).join('+')}), sem estourar`);

s = await render(3, LONGO, 'ESPECIAL');
assert.ok(s.length > 1, 'o caso do estouro: 3 controlados com posologia longa');
assert.ok(s.every(x => x.meds <= 3 && x.over <= 1 && completa(x) && x.comprador), JSON.stringify(s));
assert.equal(s.reduce((a, x) => a + x.meds, 0), 3);
step(`especial com 3 itens longos (antes estourava a folha): ${s.length} folhas (${s.map(x => x.meds).join('+')}), assinatura/QR/rodapé/comprador em todas`);

s = await render(3, 'Tomar 1 comprimido por dia.', 'ESPECIAL', false);
assert.deepEqual(s.map(x => x.meds), [3]); assert.ok(s.every(x => x.over <= 1 && completa(x) && x.comprador));
step('especial: 3 itens curtos sem CID cabem numa folha (teto de 3)');

s = await render(4, 'Tomar 1 comprimido por dia.', 'ESPECIAL', false);
assert.ok(s.every(x => x.meds <= 3 && x.over <= 1 && completa(x)), JSON.stringify(s));
assert.equal(s.reduce((a, x) => a + x.meds, 0), 4); assert.equal(s.length, 2);
step(`especial: 4 itens em 2 folhas (${s.map(x => x.meds).join('+')}), teto de 3 respeitado`);

s = await render(3, 'Tomar 1 comprimido por dia.', 'ESPECIAL', true);
assert.ok(s.every(x => x.meds <= 3 && x.over <= 1 && completa(x)), JSON.stringify(s));
assert.equal(s.reduce((a, x) => a + x.meds, 0), 3);
step(`especial: 3 itens com linha de CID em ${s.length} folha(s) (${s.map(x => x.meds).join('+')}), sem estourar`);

// alinhamento do número do item (impressão): mesma linha do nome da medicação e do total; princípio ativo abaixo
await render(2, 'Tomar 1 comprimido por dia.', 'SIMPLES', false, true);
assert.ok(Math.abs(lastProbe.numTop - lastProbe.nameTop) <= 3, `número fora da linha do nome: ${JSON.stringify(lastProbe)}`);
assert.ok(Math.abs(lastProbe.qtyTop - lastProbe.nameTop) <= 3, `total fora da linha do nome: ${JSON.stringify(lastProbe)}`);
assert.ok(lastProbe.subTop > lastProbe.nameTop + 8, 'o princípio ativo continua abaixo do nome');
step('impressão: número do item, nome da medicação e total na mesma linha (princípio ativo abaixo)');
assert.ok(Math.abs(lastProbe.dotsBottom - lastProbe.baseline) <= 1, `pontilhado fora da base da linha: ${JSON.stringify(lastProbe)}`);
step('impressão: a linha pontilhada fica na base (linha de base) do texto da medicação');
assert.ok(lastProbe.qtyRight <= lastProbe.boxRight, `o total passou da caixa: ${JSON.stringify(lastProbe)}`);
assert.ok(lastProbe.dotsW >= 10, `pontilhado sumiu com forma longa: ${JSON.stringify(lastProbe)}`);
step('impressão: forma longa ("liberação prolongada") quebra de linha sem empurrar o total para fora da caixa e o pontilhado continua visível');

if (process.env.SHOTS) { await pg.setViewportSize({ width: 1200, height: 900 }); }
await browser.close(); srv.close();
assert.deepEqual(errors, []);
console.log(`\n${n} verificações ok`);
