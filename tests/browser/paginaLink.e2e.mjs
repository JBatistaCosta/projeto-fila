// Teste de navegador da página pública do link (public/d.html): senha, PDF e lista estruturada. O servidor é simulado.
// Como rodar: node tests/browser/paginaLink.e2e.mjs (Playwright em /opt/node-tools ou PW_MODULES).
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(process.env.PW_MODULES || '/opt/node-tools/node_modules/');
const { chromium } = require('playwright');
const html = fs.readFileSync(fileURLToPath(new URL('../../public/d.html', import.meta.url)), 'utf8');
const PORT = 8773;
const srv = http.createServer((req, res) => { res.setHeader('content-type', 'text/html'); res.end(html); }).listen(PORT);
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const page = await browser.newPage();
const pdfB64 = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');
let corpo = null;
try {
    await page.route('**/api/abrirDocumento**', async (route) => {
        const req = route.request();
        if (req.method() === 'GET') return route.fulfill({ json: { situacao: 'ok', rotulo: 'pedido de exames', expiraEm_ms: Date.now() + 86400000 } });
        corpo = JSON.parse(req.postData());
        if (corpo.senha !== 'K7M4') return route.fulfill({ status: 403, json: { situacao: 'codigo-errado', restantes: 4 } });
        return route.fulfill({ json: { pdf: pdfB64, resumo: { titulo: 'Exames solicitados', itens: [{ t: 'Hemograma completo', d: 'em jejum' }, { t: '<b>Ureia</b>', d: '' }], notas: [{ r: 'CID-10', v: 'J18.9' }] } } });
    });
    await page.goto(`http://localhost:${PORT}/d/Au7TcQ9VTY`);
    await page.locator('#form').waitFor();
    await page.fill('#codigo', 'ERRO');
    await page.click('#abrir');
    await page.locator('#erro', { hasText: 'Senha incorreta' }).waitFor();
    assert.ok(await page.locator('#resumo').isHidden());
    await page.fill('#codigo', 'K7M4');
    await page.click('#abrir');
    await page.locator('#resumo').waitFor();
    assert.equal(corpo.resumo, true);   // pede a lista junto com o PDF
    assert.deepEqual(await page.locator('#resumo li strong').allTextContents(), ['Hemograma completo', '<b>Ureia</b>']);   // texto puro: nada de HTML
    assert.equal(await page.locator('#resumo b').count(), 1);   // só o rótulo da nota (CID-10), não o <b> do exame
    assert.match(await page.textContent('#resumo'), /CID-10: J18\.9/);
    assert.ok(await page.evaluate(() => document.querySelector('main').classList.contains('largo')));
    assert.match(await page.getAttribute('#pdf', 'src'), /^blob:.*#view=FitH$/);
    assert.ok(await page.locator('#tela').isVisible());
    console.log('paginaLink.e2e: ok');
} finally { await browser.close(); srv.close(); }
