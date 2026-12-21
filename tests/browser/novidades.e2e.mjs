// Teste de navegador da área de novidades (ui/NovidadesDialog.js). Como rodar: PW_CHROMIUM=... node tests/browser/novidades.e2e.mjs
// Capturas em /tmp/novidades-*.png (desktop e celular).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json' };
const LISTA = [
  { id: 'a', titulo: 'Laudos de ultrassonografia', resumo: 'Nova aba para montar laudos com frases prontas.', data: '2026-12-20', versao: '', mudancas: ['Modelos de abdome e tireoide.', 'Meus modelos em JSON.'], publicado: true },
  { id: 'b', titulo: 'Logo em código', resumo: 'Crie o logo sem enviar arquivo.', data: '2026-12-18', mudancas: ['Vetorizador colorido.'], publicado: true },
  { id: 'c', titulo: 'Rascunho secreto', resumo: 'não deve aparecer', data: '2026-12-19', mudancas: [], publicado: false },
  ...Array.from({ length: 5 }, (_, i) => ({ id: 'x' + i, titulo: 'Antiga ' + i, resumo: 'r', data: `2026-11-0${i + 1}`, mudancas: [], publicado: true })),
];
const PAGINA = `<!doctype html><meta charset="utf-8"><body><h1>Tela de teste</h1><script type="module">
  import { mostrarBotao } from '/src/ui/NovidadesDialog.js';
  import { NovidadesAdminPage } from '/src/ui/NovidadesAdminPage.js';
  window.__Admin = NovidadesAdminPage; window.__mostrar = mostrarBotao; window.__pronto = true;
</script></body>`;
const servidor = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/t.html') { res.setHeader('Content-Type', 'text/html'); return res.end(PAGINA); }
  const f = path.join(root, url.pathname);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
}).listen(8794);

const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
let n = 0; const step = (m) => console.log(`ok ${++n} - ${m}`);
try {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const pg = await ctx.newPage();
  await pg.goto('http://localhost:8794/t.html'); await pg.waitForFunction(() => window.__pronto);
  await pg.evaluate(() => window.__mostrar([{ id: 'c', titulo: 'x', resumo: 'x', data: '2026-01-01', publicado: false }]));
  assert.equal(await pg.locator('#btn-novidades').count(), 0);
  step('só rascunho: nenhum botão');

  await pg.evaluate((l) => window.__mostrar(l), LISTA);
  assert.match(await pg.locator('#btn-novidades').innerText(), /Novidades\s*\n?\s*7/);   // 7 publicadas não lidas
  assert.equal(await pg.locator('#janela-novidades').count(), 0);
  step('botão com bolinha 7; a janela NÃO abre sozinha');

  await pg.click('#btn-novidades');
  await pg.locator('#janela-novidades').waitFor();
  const txt = await pg.locator('#janela-novidades').innerText();
  assert.match(txt, /Laudos de ultrassonografia/); assert.doesNotMatch(txt, /Rascunho secreto/);
  assert.equal(await pg.locator('.nv-novo').count(), 5);   // 1ª página: 5 itens, todos "Novo"
  assert.ok(txt.indexOf('Laudos de ultra') < txt.indexOf('Logo em código'));
  step('janela lista só as publicadas, mais nova primeiro, com "Novo"');

  await pg.click('[data-nv-ver="a"]');
  assert.match(await pg.locator('.nv-item[data-nv-id="a"]').innerText(), /Meus modelos em JSON/);
  await pg.screenshot({ path: '/tmp/novidades-desktop.png' });
  await pg.click('[data-nv-pg="2"]');
  assert.match(await pg.locator('#janela-novidades').innerText(), /6–7 de 7/);
  step('ver mudanças e paginação funcionam');

  await pg.keyboard.press('Escape');
  assert.equal(await pg.locator('#janela-novidades').count(), 0);
  assert.equal(await pg.locator('#btn-novidades .nv-bol').count(), 0);
  step('Esc fecha; ao abrir tudo virou lido (sem bolinha)');

  await pg.reload(); await pg.waitForFunction(() => window.__pronto);
  await pg.evaluate((l) => window.__mostrar(l), LISTA);
  assert.equal(await pg.locator('#btn-novidades .nv-bol').count(), 0);
  step('depois de recarregar continua lido (fica no navegador)');
  await pg.evaluate((l) => window.__mostrar([...l, { id: 'novo', titulo: 'Coisa nova', resumo: 'r', data: '2026-12-21', mudancas: [], publicado: true }]), LISTA);
  assert.match(await pg.locator('#btn-novidades .nv-bol').innerText(), /1/);
  step('novidade nova volta a acender a bolinha');

  // Tela do Super Admin (serviços falsos em memória)
  await pg.evaluate(async () => {
    const banco = []; window.__banco = banco;
    const el = document.body.appendChild(document.createElement('div')); el.id = 'adm';
    const pagina = new window.__Admin(el, {
      carregar: async () => banco.map((x) => ({ ...x })),
      salvar: async (id, d) => { const i = banco.findIndex((x) => x.id === id); if (i >= 0) Object.assign(banco[i], d); else banco.push({ id: 'n' + banco.length, ...d, criadoMs: 1 }); return id; },
      semear: async (itens, ex) => { const novos = itens.filter((i) => !ex.some((e) => e.id === i.id)); novos.forEach((x) => banco.push({ ...x })); return novos.length; },
      toast: { show() {} },
    });
    await pagina.render();
  });
  await pg.click('#nov-semear'); await pg.waitForSelector('[data-nov-linha]');
  const total = await pg.evaluate(() => window.__banco.length);
  assert.ok(total >= 7 && await pg.evaluate(() => window.__banco.every((x) => x.publicado === false)));
  await pg.click('#nov-semear'); assert.equal(await pg.evaluate(() => window.__banco.length), total);
  step('admin: histórico inicial entra como rascunho e não duplica');
  await pg.click('#nov-nova'); await pg.click('#nov-salvar');
  assert.match(await pg.locator('#nov-form').innerText(), /Escreva o título/);
  await pg.fill('#nov-titulo', 'Teste <b>x</b>'); await pg.fill('#nov-resumo', 'Resumo curto.'); await pg.fill('#nov-mud', '- um\n- dois'); await pg.check('#nov-pub');
  await pg.click('#nov-salvar'); await pg.waitForSelector('#nov-form', { state: 'detached' });
  const novo = await pg.evaluate(() => window.__banco.find((x) => x.titulo.startsWith('Teste')));
  assert.deepEqual(novo.mudancas, ['um', 'dois']); assert.equal(novo.publicado, true);
  step('admin: valida, salva e publica');
  await pg.locator('[data-nov-linha]', { hasText: 'Teste' }).locator('[data-nov-pub]').click();
  await pg.waitForFunction(() => window.__banco.find((x) => x.titulo.startsWith('Teste')).publicado === false);
  step('admin: despublicar só esconde (nada é apagado)');

  const cel = await (await browser.newContext({ viewport: { width: 380, height: 760 }, deviceScaleFactor: 2 })).newPage();
  await cel.goto('http://localhost:8794/t.html'); await cel.waitForFunction(() => window.__pronto);
  await cel.evaluate((l) => window.__mostrar(l), LISTA);
  await cel.click('#btn-novidades'); await cel.click('[data-nv-ver="a"]');
  await cel.screenshot({ path: '/tmp/novidades-celular.png' });
  step('janela no celular (captura salva)');
} finally { await browser.close(); servidor.close(); }
