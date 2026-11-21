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
    // O serviço que chama o servidor é trocado por um falso (sem Firebase): confere o que o médico enviaria
    await page.route('**/src/services/envioLinkService.js', (route) => route.fulfill({
        contentType: 'text/javascript',
        body: `export async function criarLinkDocumento(a) {
            (window.__calls ||= []).push({ tipo: a.tipo, codigo: a.codigo, dias: a.dias, email: a.email, pdf: a.pdfBlob.size > 1000, pacienteNome: a.pacienteNome });
            return { ok: true, id: 'a'.repeat(64), link: 'https://sistema.exemplo/d/TOKEN', expiraEm_ms: Date.now() + 7 * 86400000, email: { enviado: !!a.email } };
        }
        export async function revogarLinkDocumento(id) { (window.__revogados ||= []).push(id); return { ok: true }; }`,
    }));
    await page.goto(`http://localhost:${PORT}/t.html`);
    await page.evaluate(async () => {
        const { abrirEnvioDigital } = await import('/src/ui/EnviarDocumentoDialog.js');
        const { PrintUtils } = await import('/src/ui/PrintUtils.js');
        window.__env = [];
        window.__opened = [];
        window.open = (u) => { window.__opened.push(u); return null; };
        window.confirm = () => true;
        const html = `<!doctype html><html><head><style>${PrintUtils.getSharedPrintStyles()}</style></head><body><div class="sheet"><h2>Receita</h2><p>Dipirona</p></div></body></html>`;
        abrirEnvioDigital({ html, tipo: 'receita', paciente: { id: 'p1', name: 'Maria da Silva', telefone: '(11) 98765-4321', email: 'maria@exemplo.com', birthdate: '1990-01-31' }, medico: 'Dr. Teste', controleEspecial: true, onEnviado: (r) => window.__env.push(r) });
    });
    await page.waitForFunction(() => /PDF pronto/.test(document.querySelector('#ed-status')?.textContent || ''), null, { timeout: 30000 });
    assert.equal(await page.inputValue('#ed-codigo'), '31011990', 'sugere a data de nascimento como código');
    assert.equal(await page.isDisabled('#ed-criar'), true, 'sem confirmar o contato nada é liberado');
    assert.match(await page.textContent('.ed-aviso.forte'), /Portaria 344/);
    await page.check('#ed-ok');
    await page.fill('#ed-codigo', '12');
    assert.equal(await page.isDisabled('#ed-criar'), true, 'código curto trava');
    await page.fill('#ed-codigo', '31011990');
    assert.equal(await page.isDisabled('#ed-criar'), false);
    await page.click('#ed-criar');
    await page.waitForSelector('#ed-passo2:not([hidden])');
    const c = await page.evaluate(() => window.__calls[0]);
    assert.deepEqual(c, { tipo: 'receita', codigo: '31011990', dias: 7, email: 'maria@exemplo.com', pdf: true, pacienteNome: 'Maria da Silva' });
    assert.match(await page.textContent('#ed-resultado'), /E-mail enviado/);
    assert.equal(await page.inputValue('#ed-link'), 'https://sistema.exemplo/d/TOKEN');
    const msg = await page.inputValue('#ed-msg');
    assert.match(msg, /https:\/\/sistema\.exemplo\/d\/TOKEN/);
    assert.ok(!msg.includes('31011990') && !msg.includes('Dipirona'), 'mensagem sem código nem dado clínico');
    await page.click('#ed-zap');
    const r = await page.evaluate(() => ({ env: window.__env, opened: window.__opened }));
    assert.match(r.opened[0], /^https:\/\/wa\.me\/5511987654321\?text=/);
    assert.deepEqual(r.env.map(e => e.canal), ['email', 'whatsapp']);
    assert.equal(r.env[0].linkId, 'a'.repeat(64));
    await page.click('#ed-revogar');
    await page.waitForFunction(() => (window.__revogados || []).length === 1);
    console.log('envioDigital.e2e: ok');
} finally { await browser.close(); srv.close(); }
