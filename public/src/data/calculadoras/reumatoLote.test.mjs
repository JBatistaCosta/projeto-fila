import test from 'node:test';
import assert from 'node:assert/strict';
import { calculadoraPorId } from './index.js';
import { calcular } from '../../utils/calculadoras.js';

const cls = (v) => calcular(calculadoraPorId('miopatias-2017'), v).extras.find(e => e.rotulo === 'Classificação').texto;
test('miopatias 2017: cortes sem e com biópsia', () => {
    assert.match(cls({ idade: '45', msup: true, heliotropo: true, jo1: true }), /definitiva/);          // 9,8 sem biópsia
    assert.match(cls({ idade: '30', sinal: true, enzimas: true }), /provável/);                          // 5,9 sem biópsia
    assert.match(cls({ idade: '45', enzimas: true, perifascicular: true }), /Não classificado/);         // biópsia desmarcada: só 3,4
    assert.match(cls({ idade: '45', biopsia: true, enzimas: true, perifascicular: true, perimisial: true }), /provável/);   // 6,7 com biópsia
    assert.match(cls({ idade: '45', biopsia: true, enzimas: true, perifascicular: true, jo1: true }), /definitiva/);          // 9,1 (2,2+1,4+1,9+3,8) ≥ 8,7
});
test('IgG4: só o maior item de cada domínio conta (um campo por domínio)', () => {
    const c = calculadoraPorId('igg4-2019');
    const r = calcular(c, { entrada: true, pancreas: 'biliar', rim: 'cortex' });
    assert.equal(r.total, 29);
});
