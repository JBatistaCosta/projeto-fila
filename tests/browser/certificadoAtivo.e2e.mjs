// Teste de navegador do selo "certificado ativo/inativo" (public/src/ui/CertificateBadge.js) e do botão
// "Assinar com certificado ativo" no diálogo de assinatura. Ações simuladas. Como rodar: PW_CHROMIUM=... node tests/browser/certificadoAtivo.e2e.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../public', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const PORT = 8773;
const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body style="font-family:sans-serif;background:#e5e7eb">
<div style="display:flex;justify-content:flex-end;padding:12px;background:#fff"><div id="host"></div></div>
<script type="module">
 import { mountCertificateBadge } from '/src/ui/CertificateBadge.js';
 import { openSignDocumentsDialog } from '/src/ui/SignDocumentsDialog.js';
 window.fakeNow = new Date('2026-10-13T12:00:00Z');
 window.estado = { habilitada: true, nuvem: true, certificado: { ativo: false } };
 window.log = [];
 const actions = {
   obterStatus: async () => JSON.parse(JSON.stringify(window.estado)),
   listarOpcoes: async () => window.listarFalha ? { ok: false, message: 'Nenhum certificado em nuvem foi encontrado para este CPF.' } : ({ ok: true, data: { sessao: 'S1', provedores: [
       { psc: 'VIDAAS', certificados: [{ alias: 'a1', rotulo: 'Dra Ana A3' }, { alias: 'a2', rotulo: 'Dra Ana A1' }], endpoint: 'https://x/vidaas' },
       { psc: 'SAFEID', certificados: [], endpoint: 'https://x/safeid' } ] } }),
   iniciar: (op, sessao) => window.log.push('iniciar:' + op.psc + ':' + op.alias + ':' + sessao),
   encerrar: async () => { window.log.push('encerrar'); window.estado.certificado = { ativo: false }; return { ok: true }; },
 };
 window.handle = mountCertificateBadge(document.getElementById('host'), actions, { now: () => window.fakeNow, tickMs: 100, pollMs: 3600000 });
 window.abrirDialogo = (ativo, avisoTeste = '') => { window.resultado = null; openSignDocumentsDialog([{ doc_id: 'd1', grupo: 'simples', codigoCurto: 'AAAA-BBBB-CCCC' }, { doc_id: 'd2', grupo: 'notifB', codigoCurto: 'DDDD-EEEE-FFFF' }], {
     baixarPdf: async () => ({ ok: true }), baixarAssinado: async () => ({ ok: true }), enviarPdf: async () => ({ ok: false, message: 'x' }), iniciarNuvem: async () => ({ ok: false, message: 'x' }), abrirProvedor() {},
     assinarAtivo: async (id) => { window.log.push('ativo:' + id); return id === 'd2' && window.falhaD2 ? { ok: false, message: 'Sua sessão do certificado expirou. Ative o certificado novamente.' } : { ok: true, data: { signatario: 'DRA ANA' } }; },
   }, { rotulo: (g) => g, ativo, avisoTeste }).then(r => { window.resultado = r; }); };
 window.ready = true;
</script></body></html>`;
const srv = http.createServer((req, res) => {
  if (req.url === '/test.html') { res.setHeader('content-type', 'text/html'); return res.end(html); }
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('nf'); }
  res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(PORT, r));
const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
const pg = await (await browser.newContext({ viewport: { width: 760, height: 560 } })).newPage();
const errors = []; pg.on('pageerror', e => errors.push(e.message));
await pg.goto(`http://localhost:${PORT}/test.html`); await pg.waitForFunction(() => window.ready);
const shot = async (name) => { if (process.env.SHOTS) await pg.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); };
let n = 0; const step = (t) => console.log(`ok ${++n} - ${t}`);
const chip = pg.locator('.cb-chip');
const refresh = () => pg.evaluate(() => window.handle.refresh());
const abrirPainel = async () => { if (await pg.locator('.cb-panel').isVisible()) await chip.click(); await chip.click(); };   // fecha se estiver aberto e abre de novo (redesenha)

await refresh();
assert.match(await chip.innerText(), /Certificado inativo/);
assert.equal(await chip.evaluate(e => e.classList.contains('ativo')), false);
await shot('cert-inativo');
step('certificado inativo: selo cinza');

await abrirPainel();
assert.match(await pg.locator('.cb-panel').innerText(), /Ative uma vez/);
await pg.locator('.cb-panel .cb-btn.primary').click();
await pg.locator('[data-cb="opcao"]').first().waitFor();
const ops = await pg.locator('[data-cb="opcao"]').allInnerTexts();
assert.deepEqual(ops, ['VIDaaS — Dra Ana A3', 'VIDaaS — Dra Ana A1', 'SafeID']);
await shot('cert-escolha');
await pg.locator('[data-cb="opcao"]').nth(1).click();
assert.deepEqual(await pg.evaluate(() => window.log), ['iniciar:VIDAAS:a2:S1']);
step('ativar: lista provedores e, havendo mais de um certificado, cada um; escolher inicia a autorização com o certificado certo');

await pg.evaluate(() => { window.estado.certificado = { ativo: true, provedor: 'VIDAAS', certificado: 'Dra Ana A1', expiraEm: new Date(window.fakeNow.getTime() + 200 * 60e3).toISOString() }; });
await refresh();
assert.match(await chip.innerText(), /Certificado ativo · VIDaaS/);
assert.equal(await chip.evaluate(e => e.classList.contains('ativo')), true);
assert.match(await chip.getAttribute('title'), /Dra Ana A1.*restam 3 h 20 min/);
await abrirPainel();
assert.match(await pg.locator('.cb-panel').innerText(), /Ativo · VIDaaS — Dra Ana A1/);
assert.match(await pg.locator('.cb-panel').innerText(), /nunca o certificado nem a senha/);
await shot('cert-ativo');
step('ativo: selo verde com provedor, certificado e tempo restante; painel explica o que é guardado');

await pg.evaluate(() => { window.fakeNow = new Date(window.fakeNow.getTime() + 201 * 60e3); });
await pg.waitForFunction(() => /inativo/.test(document.querySelector('.cb-chip').innerText), null, { timeout: 3000 });
step('ao passar o prazo o selo volta sozinho para inativo');

await pg.evaluate(() => { window.fakeNow = new Date('2026-10-13T12:00:00Z'); window.estado.certificado = { ativo: true, provedor: 'SAFEID', expiraEm: new Date(window.fakeNow.getTime() + 3600e3).toISOString() }; });
await refresh();
await abrirPainel();
await pg.locator('.cb-btn.danger').click();
await pg.waitForFunction(() => /inativo/.test(document.querySelector('.cb-chip').innerText));
assert.ok((await pg.evaluate(() => window.log)).includes('encerrar'));
step('encerrar certificado volta para inativo');

await pg.evaluate(() => { window.listarFalha = true; });
await abrirPainel();
await pg.locator('.cb-panel .cb-btn.primary').click();
await pg.locator('.cb-msg.err', { hasText: 'Nenhum certificado em nuvem' }).waitFor();
step('sem certificado em nuvem: mensagem clara');

await pg.evaluate(() => { window.estado = { habilitada: false }; });
await refresh();
assert.equal(await pg.locator('.cb-wrap').isHidden(), true);
await pg.evaluate(() => { window.estado = { habilitada: true, nuvem: false }; });
await refresh();
assert.equal(await pg.locator('.cb-wrap').isVisible(), true);
assert.match(await pg.locator('.cb-chip').getAttribute('title'), /ainda não configurada/);
step('unidade sem assinatura: selo oculto; sem nuvem configurada: selo informativo');

// chave de teste: tag TESTE no selo, aviso no painel e no diálogo
await pg.evaluate(() => { window.estado = { habilitada: true, nuvem: true, ambienteTeste: true, avisoTeste: 'Chave de TESTE da Certillion ativa. Restrições: validade de 90 dias, arquivos de até 100 KB, até 200 assinaturas por mês.', certificado: { ativo: false } }; });
await refresh();
assert.equal(await pg.locator('.cb-test').isVisible(), true);
await abrirPainel();
assert.match(await pg.locator('[data-cb="aviso"]').innerText(), /100 KB.*200 assinaturas/);
assert.match(await pg.locator('.cb-chip').getAttribute('title'), /Chave de TESTE/);
await shot('cert-teste');
await pg.evaluate(() => { window.estado = { habilitada: true, nuvem: true, certificado: { ativo: false } }; });
await refresh();
assert.equal(await pg.locator('.cb-test').isVisible(), false);
step('chave de teste: selo com "TESTE" e aviso das restrições; em produção some');

// diálogo: botão do certificado ativo
await pg.evaluate(() => window.abrirDialogo({ rotulo: 'VIDaaS' }));
const d1 = pg.locator('[data-doc="d1"]');
await d1.locator('[data-sd="ativo"]').click();
await d1.locator('[data-sd="msg"]', { hasText: 'Assinatura conferida (DRA ANA)' }).waitFor();
assert.equal(await d1.locator('[data-sd="tag"]').isVisible(), true);
await pg.evaluate(() => { window.falhaD2 = true; });
await pg.locator('[data-sd="todos"]').click();
await pg.locator('[data-doc="d2"] [data-sd="msg"]', { hasText: 'Ative o certificado novamente' }).waitFor();
assert.deepEqual((await pg.evaluate(() => window.log)).filter(l => l.startsWith('ativo:')), ['ativo:d1', 'ativo:d2']);   // d1 já assinado não é refeito
await shot('cert-dialogo');
step('diálogo: assinar com certificado ativo (um e "todos", sem refazer o já assinado); sessão expirada mostra o motivo');
await pg.locator('[data-sd="fechar"]').click();
await pg.evaluate(() => window.abrirDialogo(null));
assert.equal(await pg.locator('[data-sd="ativo"]').count(), 0);
assert.equal(await pg.locator('[data-sd="todos"]').count(), 0);
step('sem certificado ativo o botão não aparece');
await pg.locator('[data-sd="fechar"]').click();
await pg.evaluate(() => window.abrirDialogo(null, 'Chave de TESTE da Certillion ativa.'));
assert.match(await pg.locator('[data-sd="aviso-teste"]').innerText(), /Chave de TESTE/);
step('diálogo de assinar mostra o aviso quando a chave é de teste');

assert.deepEqual(errors, []);
await browser.close(); srv.close();
console.log(`# ${n} passos ok`);
