// Teste (não grava nada): abre o Bulário da Anvisa num navegador automático e
// informa se a lista carregou e se dá para capturar o endereço dos PDFs.
// Uso: node scripts/bulario-scrape-test.mjs [nome]
import { chromium } from 'playwright';

const nome = process.argv[2] || 'dipirona';
const url = `https://consultas.anvisa.gov.br/#/bulario/q/?nomeProduto=${encodeURIComponent(nome)}`;
const respostas = [];

const browser = await chromium.launch();
const ctx = await browser.newContext({
    locale: 'pt-BR',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
});
const page = await ctx.newPage();
page.on('response', (r) => {
    if (r.url().includes('/api/consulta/')) respostas.push(`${r.status()} ${r.url()}`);
});

let resultado = 'ok';
try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(5000);
} catch (e) {
    resultado = `erro ao abrir: ${e.message}`;
}

const titulo = await page.title();
const linhas = await page.locator('table tbody tr').count().catch(() => 0);
const bloqueado = /bloquead/i.test(await page.content());

let pdfUrl = null;
if (linhas > 0) {
    const [popup] = await Promise.all([
        page.waitForEvent('popup', { timeout: 15000 }).catch(() => null),
        page.waitForEvent('download', { timeout: 15000 }).then((d) => { pdfUrl = d.url(); }).catch(() => null),
        page.locator('table tbody tr').first().locator('img, a, button').nth(2).click().catch(() => null),
    ]);
    if (popup) pdfUrl = popup.url();
    if (!pdfUrl) {
        pdfUrl = respostas.find((r) => r.includes('/PDF/')) || null;
    }
}

console.log(JSON.stringify({ nome, resultado, titulo, linhas, bloqueado, pdfUrl, api: respostas.slice(0, 10) }, null, 2));
await page.screenshot({ path: 'bulario.png', fullPage: true });
await browser.close();
process.exit(linhas > 0 && !bloqueado ? 0 : 1);
