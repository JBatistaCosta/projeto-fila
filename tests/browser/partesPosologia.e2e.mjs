// Navegador: lista de partes da posologia composta (insulina por horário, fases): linhas, Editar, Salvar parte, Cancelar.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const raiz = path.resolve('public');
const srv = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/t.html') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><body><div id="app"><div id="partes-host"></div></div>'); }
    const f = path.join(raiz, url.pathname);
    if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', 'text/javascript'); res.end(fs.readFileSync(f));
}).listen(0);
const nav = await chromium.launch(); const pg = await nav.newPage();
const erros = []; pg.on('pageerror', (e) => erros.push(String(e)));
await pg.goto(`http://localhost:${srv.address().port}/t.html`);
const r = await pg.evaluate(async () => {
    const { bindPartesPosologia } = await import('/src/ui/PartesPosologia.js');
    const { parseFases } = await import('/src/utils/fasesPosologia.js');
    const { estadoDePartes } = await import('/src/utils/partesPosologia.js');
    const f = parseFases('6ui sc manhã + 14ui noite uc');
    let estado = estadoDePartes({ fases: f.posologias, horarios: f.horarios });
    const chamadas = [];
    const partes = bindPartesPosologia(document.getElementById('app'), {
        getEstado: () => estado,
        onEditar: (i) => chamadas.push(`editar${i}`), onSalvar: (i) => chamadas.push(`salvar${i}`), onCancelar: () => chamadas.push('cancelar'),
    });
    partes.refresh();
    const out = {};
    out.linhas = document.querySelectorAll('#partes-host [data-editar]').length;
    out.texto = document.getElementById('partes-host').textContent;
    document.querySelector('[data-editar="1"]').click();
    out.salvar = !!document.querySelector('[data-salvar="1"]');
    document.querySelector('[data-salvar="1"]').click();
    document.querySelector('[data-cancelar]').click();
    out.chamadas = chamadas.join(',');
    estado = null; partes.refresh();
    out.vazio = document.getElementById('partes-host').innerHTML === '';
    return out;
});
console.log(r, erros);
const ok = r.linhas === 2 && /Dose 1/.test(r.texto) && /14 UI/.test(r.texto) && r.salvar && r.chamadas === 'editar1,salvar1,cancelar' && r.vazio && !erros.length;
await nav.close(); srv.close();
if (!ok) { console.error('FALHOU'); process.exit(1); } console.log('OK');
