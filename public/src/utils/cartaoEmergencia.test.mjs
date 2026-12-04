import test from 'node:test';
import assert from 'node:assert/strict';
import { pesoEstimado, viaAerea, linhasCartao } from './cartaoEmergencia.js';

test('peso estimado pela idade (APLS)', () => {
    assert.equal(pesoEstimado(0.5), 7);
    assert.equal(pesoEstimado(3), 14);
    assert.equal(pesoEstimado(10), 37);
});
test('via aérea: 4 anos = tubo com cuff 4,5, sem cuff 5, fixação 15 cm', () => {
    const v = viaAerea(4);
    assert.equal(v.tuboCuff, '4,5'); assert.equal(v.tuboSem, '5'); assert.match(v.fixacao, /^15 cm/); assert.equal(v.lamina, 'curva nº 2');
});
test('cartão traz via aérea, grupos de dose e a linha de infusão', () => {
    const l = linhasCartao({ crianca: true, peso: 16, anos: 4 });
    assert.equal(l[0].rotulo, 'Via aérea');
    assert.ok(l.some(x => x.rotulo.startsWith('Adrenalina IM')));
    assert.ok(l.some(x => x.rotulo === 'Infusões contínuas'));
});
