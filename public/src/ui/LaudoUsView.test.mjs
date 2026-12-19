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
    assert.match(h, /data-us-opcao="lobo_direito:nodulo" checked/); assert.match(h, /10,4 mL/);
    assert.match(h, /data-num="dec"/);
});

test('escapa o nome do paciente e desabilita imprimir sem cadastro', () => {
    const h = htmlFormularioLaudo(tir, estadoInicial(tir), { paciente: '"><img src=x>', pronto: false, erros: ['<i>x</i>'] });
    assert.doesNotMatch(h, /<img src=x>/); assert.doesNotMatch(h, /<i>x<\/i>/); assert.match(h, /id="btn-us-imprimir" disabled/);
});
