import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlListaCalculadoras, htmlCalculadora, htmlResultado, filtrarCalculadoras, estadoCalcInicial } from './CalculadorasView.js';
import { calculadoraPorId } from '../data/calculadoras/index.js';
import { calcular } from '../utils/calculadoras.js';

test('busca por nome, finalidade ou especialidade, sem acento', () => {
    assert.deepEqual(filtrarCalculadoras('apendicite').map(c => c.id), ['alvarado']);
    assert.deepEqual(filtrarCalculadoras('PNEUMONIA').map(c => c.id), ['curb65']);
    assert.deepEqual(filtrarCalculadoras('nefrologia').map(c => c.id), ['ckdepi2021']);
    assert.equal(filtrarCalculadoras('').length, 3);
    assert.equal(filtrarCalculadoras('xyz').length, 0);
});

test('lista mostra todas e avisa "a conferir"; sem resultado mostra mensagem', () => {
    const h = htmlListaCalculadoras({});
    assert.equal((h.match(/data-calc-abrir/g) || []).length, 3);
    assert.match(h, /a conferir/);
    assert.match(htmlListaCalculadoras({ busca: 'xyz' }), /Nenhuma calculadora encontrada/);
});

test('tela da calculadora tem aviso, fontes, cuidados e campos; texto de usuário é escapado', () => {
    const c = calculadoraPorId('curb65');
    const e = estadoCalcInicial();
    e.nomePaciente = '<img src=x onerror=alert(1)>';
    const h = htmlCalculadora(c, e);
    assert.match(h, /Apoio à decisão clínica/);
    assert.match(h, /Buscar no PubMed/);
    assert.match(h, /data-calc-campo="fr"/);
    assert.doesNotMatch(h, /<img src=x/);
    assert.match(h, /Para calcular, preencha: Frequência respiratória; Idade/);
});

test('campo vindo do cadastro é marcado; resultado completo mostra faixa e botão de copiar', () => {
    const c = calculadoraPorId('curb65');
    const e = estadoCalcInicial();
    e.valores = { fr: '32', idade: '70', confusao: true };
    e.doCadastro = ['idade'];
    const h = htmlCalculadora(c, e);
    assert.match(h, /do cadastro/);
    assert.match(h, /Risco alto/);
    assert.match(h, /id="calc-copiar"/);
    assert.match(htmlResultado(c, calcular(c, { fr: '999', idade: '70' })), /fora do esperado/);
});
