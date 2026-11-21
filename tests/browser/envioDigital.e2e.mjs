// Teste de navegador da janela "Enviar ao paciente" (envio digital, etapa 1): gera PDF de verdade e confere as travas.
// Precisa de internet para as bibliotecas jsPDF/html2canvas (as mesmas de prescricao.html).
// Como rodar: PW_CHROMIUM=... node tests/browser/envioDigital.e2e.mjs (ver posologyBlocks.e2e.mjs).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(process.env.PW_MODULES || '/opt/node-tools/node_modules/');
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const PORT = 8772;
const srv = http.createServer((req, res) => {
    const u = req.url.split('?')[0];
    if (u === '/t.html') {
        res.setHeader('content-type', 'text/html');
        return res.end('<!doctype html><script src="https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js"></script><script src="https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js"></script><body>x</body>');
    }
    const f = path.join(root, u);
    fs.readFile(f, (e, d) => { if (e) { res.statusCode = 404; return res.end(); } res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); res.end(d); });
}).listen(PORT);

const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const page = await browser.newPage();
try {
    await page.goto(`http://localhost:${PORT}/t.html`);
    await page.evaluate(async () => {
        const { abrirEnvioDigital } = await import('/src/ui/EnviarDocumentoDialog.js');
        const { PrintUtils } = await import('/src/ui/PrintUtils.js');
        window.__env = [];
        window.__opened = [];
        window.open = (u) => { window.__opened.push(u); return null; };
        const html = `<!doctype html><html><head><style>${PrintUtils.getSharedPrintStyles()}</style></head><body><div class="sheet"><h2>Receita</h2><p>Item</p></div></body></html>`;
        abrirEnvioDigital({ html, tipo: 'receita', paciente: { id: 'p1', name: 'Maria da Silva', telefone: '(11) 98765-4321', email: '' }, medico: 'Dr. Teste', controleEspecial: true, onEnviado: (r) => window.__env.push(r) });
    });
    await page.waitForFunction(() => /PDF pronto/.test(document.querySelector('#ed-status')?.textContent || ''), null, { timeout: 30000 });
    // sem confirmar o contato, nada é liberado
    assert.equal(await page.isDisabled('#ed-zap'), true);
    assert.equal(await page.isDisabled('#ed-mail'), true);
    assert.match(await page.textContent('.ed-aviso.forte'), /Portaria 344/);
    await page.check('#ed-ok');
    assert.equal(await page.isDisabled('#ed-zap'), false);
    assert.equal(await page.isDisabled('#ed-mail'), true, 'sem e-mail válido o botão de e-mail fica travado');
    await page.fill('#ed-email', 'maria@exemplo.com');
    assert.equal(await page.isDisabled('#ed-mail'), false);
    await page.fill('#ed-tel', '123');
    assert.equal(await page.isDisabled('#ed-zap'), true, 'telefone inválido trava o WhatsApp');
    await page.fill('#ed-tel', '(11) 98765-4321');
    const download = page.waitForEvent('download');
    await page.click('#ed-zap');
    assert.match((await download).suggestedFilename(), /^receita-maria-da-silva-\d{4}-\d{2}-\d{2}\.pdf$/);
    const r = await page.evaluate(() => ({ env: window.__env, opened: window.__opened }));
    assert.equal(r.opened.length, 1);
    assert.match(r.opened[0], /^https:\/\/wa\.me\/5511987654321\?text=/);
    assert.equal(r.env[0].canal, 'whatsapp');
    assert.ok(!decodeURIComponent(r.opened[0]).includes('Dipirona'), 'a mensagem não leva dados clínicos');
    console.log('envioDigital.e2e: ok');
} finally { await browser.close(); srv.close(); }
