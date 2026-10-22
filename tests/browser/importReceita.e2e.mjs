// Rodar com: node tests/browser/importReceita.e2e.mjs  (janela "Importar receita" com o exemplo do PEC)
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('@playwright/test')); }

const raiz = join(new URL('../../public', import.meta.url).pathname);
const TIPOS = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
    const f = join(raiz, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(raiz) || !existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TIPOS[extname(f)] || 'application/octet-stream' });
    res.end(readFileSync(f));
}).listen(0);
const porta = server.address().port;
const exemplo = readFileSync(join(raiz, 'src/utils/fixtures/pec-exemplo.txt'), 'utf8');

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' }).catch(() => chromium.launch());
const page = await browser.newPage();
const erros = [];
page.on('pageerror', (e) => erros.push(e.message));
await page.goto(`http://localhost:${porta}/src/utils/fixtures/pec-exemplo.txt`);
await page.setContent('<div id="app"></div>');
await page.addScriptTag({ type: 'module', content: `
    import { ImportReceitaDialog } from 'http://localhost:${porta}/src/ui/ImportReceitaDialog.js';
    window.importados = null;
    new ImportReceitaDialog({ onImport: (i) => { window.importados = i; } }).open();
` });
await page.waitForSelector('#imp-texto');
await page.fill('#imp-texto', exemplo);
await page.click('#imp-interpretar');
await page.waitForSelector('[data-inc]');
assert.equal(await page.locator('[data-inc]').count(), 8);
assert.match(await page.textContent('#imp-confirmar'), /Importar 4 medicações/);   // só a Receita 1 vem marcada
await page.fill('[data-tot="0"]', '60 comprimidos');
await page.click('#imp-confirmar');
const itens = await page.evaluate(() => window.importados);
assert.equal(itens.length, 4);
assert.equal(itens[0].name, 'Carbonato de Lítio 300 mg');
assert.equal(itens[0].total, '60 comprimidos');
assert.equal(itens[2].total, '16 comprimidos');
assert.deepEqual(erros, []);
await browser.close(); server.close();
console.log('OK importReceita.e2e');
