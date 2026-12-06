// Navegador: aba "Posologias das bulas" do Super Admin (ler bulas, editar comando, aprovar/descartar, filtros).
// Uso: node tests/browser/posologiasBula.e2e.mjs   (servidor estático em public/; Firebase trocado por funções de teste)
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
    const { PosologiasBulaPage } = await import('/src/ui/PosologiasBulaPage.js');
    const salvos = []; const chamadasIA = [];
    const bulas = [
        { id: 'b1', name: 'Exemplol', source: 'bulasmed', audience: 'profissional', sections: [{ title: '8. POSOLOGIA E MODO DE USAR', text: 'Adultos: 1 comprimido por via oral de 8 em 8 horas por 5 dias.\nAbaixo de 20 kg: 5 mL por via oral de 8 em 8 horas por 5 dias.' }] },
        { id: 'b2', name: 'Semposologia', sections: [{ title: '1. INDICAÇÕES', text: 'Nada.' }] },
    ];
    const pag = new PosologiasBulaPage(document.getElementById('app'), {
        carregar: async () => ({}), salvar: async (it) => { salvos.push(...it); },
        lerBulas: async () => ({ bulas, ultimo: 'b2', acabou: true }),
        listarGov: async (l) => ({ itens: [{ nome: 'Acromegalia', url: 'https://www.gov.br/saude/pt-br/assuntos/pcdt/a/acromegalia.pdf' }], avisos: 0 }), baixarGov: async () => { throw new Error('sem rede no teste'); }, interpretarIA: async ({ trechos }) => { chamadasIA.push(trechos.length); return { modelo: 'teste', itens: [{ trecho_id: trechos[0].id, tipo: 'posologia', rotulo: 'adultos', faixa: { tipo_faixa: 'nenhuma' }, fases: [{ dose_qtd: 2, dose_unidade: 'comprimido', via: 'vo', frequencia_tipo: 'intervalo_horas', frequencia_valor: 12, duracao_valor: 3, duracao_unidade: 'dias' }] }] }; }, toast: { success() {} }, usuario: 'Dra. Teste',
    });
    await pag.render();
    const out = {};
    out.vazio = /Nenhuma posologia/.test(document.body.innerText);
    document.querySelector('#pos-ler').click();
    await new Promise((r) => setTimeout(r, 80));
    out.linhas = document.querySelectorAll('[data-pos-linha]').length;
    out.rotulos = [...document.querySelectorAll('[data-pos-linha]')].map((l) => /Adultos|abaixo de 20 kg/.exec(l.innerText)?.[0]);
    out.salvouBula = salvos.length === 1 && salvos[0].id === 'b1';
    const cmd = document.querySelector('[data-pos-cmd]'); cmd.value = '1cp vo 6/6h 5d'; cmd.dispatchEvent(new Event('change'));
    await new Promise((r) => setTimeout(r, 50));
    out.fraseNova = /de 6\/6 horas/.test(document.body.innerText);
    document.querySelector('[data-pos-ap]').click();
    await new Promise((r) => setTimeout(r, 50));
    out.aprovadas = pag.itens().length; // filtro padrão "a conferir": sobra 1
    document.querySelector('#pos-estado').value = 'aprovada'; document.querySelector('#pos-estado').dispatchEvent(new Event('change'));
    out.aprovadasVisiveis = document.querySelectorAll('[data-pos-linha]').length;
    out.revisor = /por Dra\. Teste/.test(document.body.innerText);
    document.querySelector('#pos-estado').value = 'todos'; document.querySelector('#pos-estado').dispatchEvent(new Event('change'));
    document.querySelector('#pos-exportar').click();
    out.exportou = /Exportar resultado \(2\)/.test(document.body.innerText) && pag.ultimaExportacao.includes('abaixo de 20 kg — aprovada') && pag.ultimaExportacao.includes('Adultos — a conferir');
    document.querySelector('#pos-estado').value = 'a_conferir'; document.querySelector('#pos-estado').dispatchEvent(new Event('change'));
    document.querySelector('[data-pos-ia]').click();
    await new Promise((r) => setTimeout(r, 120));
    out.blocoIA = !!document.querySelector('[data-pos-iabloco]') && /IA \(a conferir\)/.test(document.body.innerText) && chamadasIA.length === 1;
    document.querySelector('[data-pos-iausar]').click();
    await new Promise((r) => setTimeout(r, 80));
    out.usouIA = /de 12\/12 horas/.test(document.body.innerText);
    document.querySelector('#gov-buscar').click();
    await new Promise((r) => setTimeout(r, 80));
    out.govLista = /1 PDF\(s\) na letra A/.test(document.body.innerText) && !!document.querySelector('[data-gov-importar]');
    document.querySelector('[data-gov-importar]').click();
    await new Promise((r) => setTimeout(r, 80));
    out.govErro = /sem rede no teste/.test(document.body.innerText);
    // protocolo: texto colado -> itens com rótulo do tópico e link da fonte
    const set = (id, v) => { const e = document.querySelector(id); e.value = v; };
    set('#prot-titulo', 'PCDT Teste'); set('#prot-entidade', 'Ministério da Saúde'); set('#prot-ano', '2024x'); set('#prot-link', 'https://www.gov.br/conitec/teste');
    set('#prot-texto', '5. TRATAMENTO\nAdultos: 2 comprimidos por via oral a cada 12 horas por 7 dias.\n6. MONITORAMENTO\nHemograma a cada 3 meses.');
    document.querySelector('#prot-ler').click();
    await new Promise((r) => setTimeout(r, 150));
    out.protRelato = /posologia\(s\) reconhecida\(s\) em "PCDT Teste"/.test(document.body.innerText);
    out.protLink = !!document.querySelector('a[href="https://www.gov.br/conitec/teste"]');
    return out;
});
console.log(r, erros);
const ok = r.vazio && r.linhas === 2 && r.salvouBula && r.fraseNova && r.aprovadas === 1 && r.aprovadasVisiveis === 1 && r.revisor && r.exportou && r.blocoIA && r.usouIA && r.govLista && r.govErro && r.protRelato && r.protLink && !erros.length;
await nav.close(); srv.close();
if (!ok) { console.error('FALHOU'); process.exit(1); } console.log('OK');
