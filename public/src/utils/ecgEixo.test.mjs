import test from 'node:test';
import assert from 'node:assert/strict';
import { eixoPorDerivacoes, eixoQrsNaFaixa } from './ecgEixo.js';
import { htmlResultadoEixo } from '../ui/LaudoUsView.js';

test('eixo pelos quatro quadrantes e eixos exatos', () => {
    assert.equal(eixoPorDerivacoes('5', '5').graus, 45);
    assert.equal(eixoPorDerivacoes('5', '-5').graus, -45);
    assert.equal(eixoPorDerivacoes('-5', '5').graus, 135);
    assert.equal(eixoPorDerivacoes('-5', '-5').graus, -135);
    assert.equal(eixoPorDerivacoes('0', '5').graus, 90);
    assert.equal(eixoPorDerivacoes('5', '0').graus, 0);
    assert.equal(eixoPorDerivacoes('-5', '0').graus, 180);
    assert.equal(eixoPorDerivacoes('5', '8,66').graus, 60);
});
test('entrada vazia, inválida ou isobifásica', () => {
    assert.equal(eixoPorDerivacoes('', '5'), null);
    assert.equal(eixoPorDerivacoes('a', '5'), null);
    assert.equal(eixoPorDerivacoes('0', '0').indeterminado, true);
});
test('julgamento com -30° a +90°', () => {
    assert.match(eixoQrsNaFaixa(-30), /dentro/);
    assert.match(eixoQrsNaFaixa(90), /dentro/);
    assert.match(eixoQrsNaFaixa(-31), /fora/);
    assert.match(eixoQrsNaFaixa(91), /fora/);
});
test('resultado na tela: só QRS, com faixa e figura com seta', () => {
    const h = htmlResultadoEixo({ qdi: '4', qavf: '-10' });
    assert.doesNotMatch(h, /onda P/);
    assert.match(h, /Eixo do QRS ≈ −68°.*fora de −30° a \+90°/);
    assert.match(h, /<svg/);
});
