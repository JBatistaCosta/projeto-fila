// Navegador: barra extra de digitação rápida (chips, frase ao vivo, Aplicar, bloqueio com texto não entendido).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const raiz = path.resolve('public');
const srv = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/t.html') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><body><div id="app"><div id="cmd-host"></div></div>'); }
    const f = path.join(raiz, url.pathname);
    if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', 'text/javascript'); res.end(fs.readFileSync(f));
}).listen(0);
const nav = await chromium.launch(); const pg = await nav.newPage();
const erros = []; pg.on('pageerror', (e) => erros.push(String(e)));
await pg.goto(`http://localhost:${srv.address().port}/t.html`);
const r = await pg.evaluate(async () => {
    const { bindBarraComando } = await import('/src/ui/BarraComando.js');
    const aplicados = [];
    bindBarraComando(document.getElementById('app'), { aplicar: async (p) => { aplicados.push(p); } });
    const input = document.querySelector('[data-cmd-input]'), btn = document.querySelector('[data-cmd-aplicar]');
    const digita = (t) => { input.value = t; input.dispatchEvent(new Event('input')); };
    const out = {};
    digita('1cp vo 8/8h 7d');
    out.frase = document.querySelector('[data-cmd-frase]').textContent;
    out.chips = document.querySelectorAll('[data-cmd-chips] span').length;
    out.habilitado = !btn.disabled;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await new Promise((r) => setTimeout(r, 20));
    out.aplicados = aplicados.length; out.limpou = input.value === '';
    digita('1cp vo 8/8h banana');
    out.bloqueado = btn.disabled; out.aviso = document.querySelector('[data-cmd-aviso]').textContent;
    digita('4cp vo 24h 5d > 2cp 5d > 1cp 5d');
    out.fases = document.querySelectorAll('[data-cmd-chips] .w-full').length;
    out.fraseFases = document.querySelector('[data-cmd-frase]').textContent;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await new Promise((r) => setTimeout(r, 20));
    out.faseAplicada = aplicados[1]?.fases?.length === 3 && aplicados[1]?.total?.qty === '35';
    digita('1cp vo 24h 30d @+30d');
    out.inicioFrase = document.querySelector('[data-cmd-frase]').textContent;
    out.inicioChip = /Início:/.test(document.querySelector('[data-cmd-chips]').textContent);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await new Promise((r) => setTimeout(r, 20));
    out.inicioAplicado = !!aplicados[2]?.inicio?.iso && /Iniciar em/.test(aplicados[2].frase);
    digita('1cp vo 24h 30d @apos:xyz');
    out.inicioErro = /Não achei/.test(document.querySelector('[data-cmd-aviso]').textContent) && btn.disabled;
    return out;
});
console.log(r, erros);
const ok = r.frase.includes('Tomar 1 comprimido por via oral, de 8/8 horas, por 7 dias') && r.chips === 4 && r.habilitado && r.aplicados === 1 && r.limpou && r.fases === 3 && /Em seguida, tomar 2 comprimidos/.test(r.fraseFases) && r.faseAplicada && r.bloqueado && /Iniciar em/.test(r.inicioFrase) && r.inicioChip && r.inicioAplicado && r.inicioErro && /banana/.test(r.aviso) && !erros.length;
await nav.close(); srv.close();
if (!ok) { console.error('FALHOU'); process.exit(1); } console.log('OK');
