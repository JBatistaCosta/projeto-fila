// Navegador: aba "Modelos de prescrição" do Super Admin (filtro por lote, selecionar, marcar revisados, paginação).
// Uso: node tests/browser/revisaoModelos.e2e.mjs   (sobe um servidor estático em public/; Firebase é trocado por funções de teste)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const raiz = path.resolve('public');
const srv = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/t.html') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><body class="bg-slate-900"><div id="app"></div>'); }
    const f = path.join(raiz, url.pathname);
    if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'text/plain'); res.end(fs.readFileSync(f));
}).listen(0);
const porta = srv.address().port;
const nav = await chromium.launch(); const pg = await nav.newPage();
const erros = []; pg.on('pageerror', (e) => erros.push(String(e)));
await pg.goto(`http://localhost:${porta}/t.html`);
const r = await pg.evaluate(async () => {
    const { RevisaoModelosPage } = await import('/src/ui/RevisaoModelosPage.js');
    const salvos = [];
    const pag = new RevisaoModelosPage(document.getElementById('app'), { carregar: async () => ({}), salvar: async (it) => { salvos.push(...it); }, toast: { success() {} }, usuario: 'Dra. Teste', uid: 'u1' });
    await pag.render();
    const out = {};
    out.linhas = document.querySelectorAll('[data-mod-linha]').length;
    document.querySelector('#mod-lote').value = '3'; document.querySelector('#mod-lote').dispatchEvent(new Event('change'));
    out.lote3 = /Lote 3/.test(document.body.innerText) && !/Lote 1 ·/.test(document.querySelector('[data-mod-linha]').innerText);
    document.querySelector('#mod-todos').click();
    out.selecionados = /\d+ selecionado/.exec(document.body.innerText)?.[0];
    document.querySelector('#mod-revisar').click();
    await new Promise((r) => setTimeout(r, 50));
    out.salvos = salvos.length; out.todosRevisados = salvos.every((s) => s.doc.revisado && s.doc.revisor === 'Dra. Teste');
    document.querySelector('#mod-estado').value = 'revisado'; document.querySelector('#mod-estado').dispatchEvent(new Event('change'));
    out.revisadosVisiveis = document.querySelectorAll('[data-mod-linha]').length;
    document.querySelector('#mod-exportar').click();
    out.exportou = /^# Modelos de prescrição/.test(pag.ultimaExportacao) && /revisados: [1-9]/.test(pag.ultimaExportacao) && /Receita gerada:/.test(pag.ultimaExportacao);
    return out;
});
console.log(r, erros);
const ok = r.linhas === 10 && r.lote3 && r.salvos > 50 && r.todosRevisados && r.revisadosVisiveis === 10 && r.exportou && !erros.length;
await nav.close(); srv.close();
if (!ok) { console.error('FALHOU'); process.exit(1); } console.log('OK');
