import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELOS_LAUDO_US, acharModeloLaudo } from '../data/laudosUs.js';
import { estadoInicial } from '../utils/laudoUs.js';
import { htmlListaModelosLaudo, htmlFormularioLaudo } from './LaudoUsView.js';

const tir = acharModeloLaudo('tireoide');

test('a lista separa gerais e segmentares com botão Novo laudo', () => {
    const h = htmlListaModelosLaudo(MODELOS_LAUDO_US);
    assert.match(h, /Exames gerais/); assert.match(h, /Exames segmentares/);
    assert.match(h, /data-us-novo="abdome-total"/); assert.match(h, /data-us-novo="tireoide"/);
});

test('formulário: normal mostra a frase; alterado mostra as opções; medidas e volume', () => {
    const est = estadoInicial(tir);
    let h = htmlFormularioLaudo(tir, est);
    assert.match(h, /Lobo direito de topografia/); assert.doesNotMatch(h, /data-us-opcao="lobo_direito:nodulo"/);
    est.orgaos.lobo_direito = { estado: 'alterado', opcoes: ['nodulo'], medidas: { comp: '5', larg: '2', ap: '2' }, livre: '' };
    h = htmlFormularioLaudo(tir, est);
    assert.match(h, /data-us-opcao="lobo_direito:nodulo" checked/); assert.match(h, /9,6 mL/);
    assert.match(h, /data-num="dec"/);
});

test('escapa o nome do paciente e desabilita imprimir sem cadastro', () => {
    const h = htmlFormularioLaudo(tir, estadoInicial(tir), { paciente: '"><img src=x>', pronto: false, erros: ['<i>x</i>'] });
    assert.doesNotMatch(h, /<img src=x>/); assert.doesNotMatch(h, /<i>x<\/i>/); assert.match(h, /id="btn-us-imprimir" disabled/);
});

test('referências bibliográficas: todo exame com fórmula ou estrutura citada mostra a lista, com link e aviso', () => {
    for (const id of ['tireoide', 'obstetrico-2-3-trimestre', 'abdome-total', 'bolsa-escrotal']) {
        const m = acharModeloLaudo(id);
        assert.ok(m.referencias.length >= 1, id);
        const h = htmlFormularioLaudo(m, estadoInicial(m));
        assert.match(h, /Referências bibliográficas/); assert.match(h, /rel="noopener noreferrer"/);
    }
    assert.match(htmlFormularioLaudo(acharModeloLaudo('obstetrico-2-3-trimestre'), estadoInicial(acharModeloLaudo('obstetrico-2-3-trimestre'))), /Hadlock FP/);
    assert.match(htmlFormularioLaudo(tir, estadoInicial(tir)), /Brunn J/);
});

test('etapa 6: formulário mostra campos de data, ajuda e o cálculo de DPP', async () => {
    const { acharModeloLaudo } = await import('../data/laudosUs.js');
    const { estadoInicial } = await import('../utils/laudoUs.js');
    const m = acharModeloLaudo('obstetrico-2-3-trimestre');
    const e = estadoInicial(m); e.dataExame = '2026-06-01'; e.orgaos.datacao.medidas = { dum: '2026-01-10' };
    const h = htmlFormularioLaudo(m, e);
    assert.match(h, /type="date" data-us-medida="datacao:dum" value="2026-01-10"/);
    assert.match(h, /data-us-calc="datacao:dpp_dum"[^>]*>DPP pela DUM: <b>17\/10\/2026<\/b>/);
    assert.match(h, /IG de referência/);
    assert.match(h, /data-us-medida="biometria:ig_ref_sem" data-num="int"/);
    assert.doesNotMatch(h, /\( \)/);   // medida sem unidade não mostra parênteses vazios
});

test('formulário mostra o registro de lesões (só se alterado) e a tabela de comparação', async () => {
    const { acharModeloLaudo } = await import('../data/laudosUs.js');
    const { estadoInicial } = await import('../utils/laudoUs.js');
    const { htmlComparacao } = await import('./LaudoUsView.js');
    const m = acharModeloLaudo('tireoide'); const e = estadoInicial(m);
    assert.doesNotMatch(htmlFormularioLaudo(m, e), /data-us-les-add/);
    e.orgaos.lobo_direito.estado = 'alterado'; e.orgaos.lobo_direito.lesoes = [{ local: 'polo', comp: '5', larg: '', ap: '', carac: '' }];
    const h = htmlFormularioLaudo(m, e);
    assert.match(h, /data-us-les-add="lobo_direito"/); assert.match(h, /data-us-les="lobo_direito:0:local"[^>]*value="polo"/);
    assert.match(h, /data-us-les-del="lobo_direito:0"/); assert.match(h, /id="us-comparacao"/);
    const cmp = { colunas: ['Atual', '10/01/2026'], medidas: [{ orgao: 'Lobo direito', rotulo: 'Volume estimado', unid: 'mL', valores: ['5,7', '2,6'], variacao: '+3,1 mL (+119%)' }], lesoes: [] };
    const t = htmlComparacao(cmp, { nAnteriores: 1 });
    assert.match(t, /Volume estimado \(mL\)/); assert.match(t, /\+3,1 mL \(\+119%\)/); assert.match(t, /10\/01\/2026/);
    assert.match(htmlComparacao(cmp, { nAnteriores: 0 }), /Não há exame anterior/);
});

test('lesões das mamas mostram o léxico BI-RADS (selects e margens); outros órgãos não', async () => {
    const { htmlLesoes } = await import('./LaudoUsView.js');
    const { acharModeloLaudo } = await import('../data/laudosUs.js');
    const mam = acharModeloLaudo('mamas').orgaos[0];
    const h = htmlLesoes(mam, { lesoes: [{ local: '', comp: '', larg: '', ap: '', carac: '', lexico: { forma: 'oval', margem: ['angular'] } }] });
    assert.match(h, /data-us-lex="mama_direito:0:forma"/);
    assert.match(h, /<option value="oval" selected>/);
    assert.match(h, /data-us-lex-m="mama_direito:0:angular" checked/);
    const tir = acharModeloLaudo('tireoide').orgaos.find((o) => o.lesoes || (o.opcoes || []).some((x) => /nodulo/.test(x.id)));
    assert.doesNotMatch(htmlLesoes(tir, { lesoes: [{ local: '', comp: '', larg: '', ap: '', carac: '' }] }), /data-us-lex/);
});
