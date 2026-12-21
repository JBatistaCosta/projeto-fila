import test from 'node:test';
import assert from 'node:assert/strict';
import { eixoPorDerivacoes, eixoQrsNaFaixa } from './ecgEixo.js';
import { htmlResultadoEixo } from '../ui/LaudoUsView.js';

test('eixo pelos quatro quadrantes e eixos exatos', () => {
    assert.equal(eixoPorDerivacoes('5', '5').graus, 49);
    assert.equal(eixoPorDerivacoes('5', '-5').graus, -49);
    assert.equal(eixoPorDerivacoes('-5', '5').graus, 131);
    assert.equal(eixoPorDerivacoes('-5', '-5').graus, -131);
    assert.equal(eixoPorDerivacoes('0', '5').graus, 90);
    assert.equal(eixoPorDerivacoes('5', '0').graus, 0);
    assert.equal(eixoPorDerivacoes('-5', '0').graus, 180);
    assert.equal(eixoPorDerivacoes('5', '7,5').graus, 60);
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
    assert.match(h, /Eixo do QRS ≈ −71°.*fora de −30° a \+90°/);
    assert.match(h, /<svg/);
});

test('forma exata: reconstrói o ângulo a partir de DI e aVF da projeção real (aVF = √3/2·A·senθ)', () => {
    for (let t = -165; t <= 180; t += 15) {
        const r = t * Math.PI / 180; const A = 10;
        const di = A * Math.cos(r); const avf = (Math.sqrt(3) / 2) * A * Math.sin(r);
        const g = eixoPorDerivacoes(di.toFixed(3), avf.toFixed(3)).graus;
        const d = Math.abs(((g - t + 540) % 360) - 180);
        assert.ok(d <= 1, `${t}° → ${g}°`);
    }
});
