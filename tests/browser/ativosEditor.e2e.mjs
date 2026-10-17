// Teste de navegador do bloco "Ativos principais" (ui/AtivosEditor.js). O serviço do Firestore é trocado por um stub: sem Firebase.
// Garante: mostra o que o Sync gravou, valida antes de salvar, salva como 'manual' e calcula mEq/g do eletrólito ao digitar.
// Como rodar: PW_CHROMIUM=/caminho/do/chromium node tests/browser/ativosEditor.e2e.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8' };
const PORT = 8772;
const STUB = `
window.__calls = [];
export async function salvarAtivosManual(medId, ativos) { window.__calls.push(['salvar', medId, ativos]); }
export async function voltarAtivosAutomatico(medId) { window.__calls.push(['auto', medId]); }
`;
const page = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body><div id="a"></div><div id="b"></div>
<script type="module">
 import { AtivosEditor } from '/src/ui/AtivosEditor.js';
 window.confirm = () => true;
 const regra = { ativos: [{ nome: 'Metformina', sal: 'Cloridrato', forma_salina: 'Cloridrato de Metformina', hidratacao: null, tipo: 'ativo' }], ativos_origem: 'regra', ativos_confianca: 'alta' };
 document.getElementById('a').appendChild(new AtivosEditor('MED1', { regexmed: regra }).el);
 document.getElementById('b').appendChild(new AtivosEditor('MED2', { regexmed: {} }).el);
</script></body></html>`;

const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    if (url === '/') { res.setHeader('content-type', types['.html']); return res.end(page); }
    const f = path.join(root, url);
    if (!f.startsWith(root) || !fs.existsSync(f)) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
    res.end(fs.readFileSync(f));
}).listen(PORT);

const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
let falhou = null;
try {
    const pg = await browser.newPage();
    const erros = [];
    pg.on('pageerror', (e) => erros.push(e.message));
    await pg.route('**/src/services/medicationProfileService.js', (r) => r.fulfill({ contentType: types['.js'], body: STUB }));
    await pg.goto(`http://localhost:${PORT}/`);
    await pg.waitForSelector('#a .ae-editar');

    // 1) leitura: mostra o que o Sync gravou
    const leitura = await pg.textContent('#a');
    assert.match(leitura, /Metformina/);
    assert.match(leitura, /Cloridrato/);
    assert.match(leitura, /automático · confiança alta/);

    // 2) edição: troca para eletrólito e confere o mEq/g ao digitar
    await pg.click('#a .ae-editar');
    await pg.selectOption('#a [data-i="0"][data-k="tipo"]', 'eletrolito');
    await pg.fill('#a [data-i="0"][data-k="nome"]', 'Cloreto de Sódio');
    await pg.fill('#a [data-i="0"][data-k="sal"]', '');
    await pg.selectOption('#a [data-i="0"][data-k="ion"]', 'Na');
    await pg.fill('#a [data-i="0"][data-k="valencia"]', '1');
    await pg.fill('#a [data-i="0"][data-k="massa_molar"]', '58,44');
    assert.match(await pg.textContent('#a'), /17\.11 mEq por grama/);

    // 3) validação: massa molar vazia impede salvar
    await pg.fill('#a [data-i="0"][data-k="massa_molar"]', '');
    await pg.click('#a .ae-salvar');
    assert.match(await pg.textContent('#a .ae-msg'), /massa molar/);
    assert.equal(await pg.evaluate(() => window.__calls.length), 0);

    // 4) salvar: chama o serviço e volta para a leitura como "editado à mão"
    await pg.fill('#a [data-i="0"][data-k="massa_molar"]', '58,44');
    await pg.click('#a .ae-salvar');
    await pg.waitForSelector('#a .ae-editar');
    const chamada = await pg.evaluate(() => window.__calls[0]);
    assert.equal(chamada[0], 'salvar');
    assert.equal(chamada[1], 'MED1');
    assert.deepEqual([chamada[2][0].nome, chamada[2][0].ion, chamada[2][0].massa_molar, chamada[2][0].tipo], ['Cloreto de Sódio', 'Na', 58.44, 'eletrolito']);
    assert.match(await pg.textContent('#a'), /editado à mão/);
    assert.match(await pg.textContent('#a'), /17\.11 mEq\/g/);

    // 5) voltar ao automático só aparece para ativos manuais
    await pg.click('#a .ae-editar');
    await pg.click('#a .ae-auto');
    await pg.waitForSelector('#a .ae-editar');
    assert.deepEqual(await pg.evaluate(() => window.__calls[1]), ['auto', 'MED1']);
    assert.match(await pg.textContent('#a'), /sem ativos gravados/);

    // 6) perfil sem ativos: abre uma linha em branco e adicionar/remover funcionam
    await pg.click('#b .ae-editar');
    assert.equal(await pg.locator('#b .ae-in[data-k="nome"]').count(), 1);
    await pg.click('#b .ae-add');
    assert.equal(await pg.locator('#b .ae-in[data-k="nome"]').count(), 2);
    assert.equal(await pg.locator('#b .ae-auto').count(), 0);
    await pg.click('#b .ae-rem[data-i="1"]');
    assert.equal(await pg.locator('#b .ae-in[data-k="nome"]').count(), 1);

    assert.deepEqual(erros, []);
    console.log('OK ativosEditor.e2e');
} catch (e) { falhou = e; }
await browser.close();
server.close();
if (falhou) { console.error(falhou); process.exit(1); }
