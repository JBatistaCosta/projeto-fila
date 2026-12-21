import test from 'node:test';
import assert from 'node:assert/strict';
import { indiceMotilidade, slgIsquemia } from './ecoValvas.js';
import { CALCULOS_BRUTOS, validarModelo } from './laudoUs.js';
import { acharModeloLaudo } from '../data/laudosUs.js';

test('WMSI: normal, discreto e maior acometimento', () => {
    assert.match(indiceMotilidade(['16', '16']), /^1,00 .*normalidade/);
    assert.match(indiceMotilidade(['24', '16']), /^1,50 .*discreto/);
    assert.match(indiceMotilidade(['32', '16']), /^2,00 .*acima de 1,6/);
    assert.equal(indiceMotilidade(['10', '16']), null);
    assert.equal(indiceMotilidade(['', '16']), null);
});
test('SLG: cortes 16,5% e 18%', () => {
    assert.match(slgIsquemia(['-15']), /abaixo de 16,5%/);
    assert.match(slgIsquemia(['17']), /abaixo de 18%/);
    assert.match(slgIsquemia(['20']), /não abaixo de 18%/);
    assert.equal(slgIsquemia(['']), null);
});
test('cálculos registrados e modelos válidos', () => {
    assert.ok(CALCULOS_BRUTOS.wmsi && CALCULOS_BRUTOS.slg_isquemia);
    for (const id of ['eco-transtoracico', 'ecg-repouso']) {
        const m = acharModeloLaudo(id);
        assert.deepEqual(validarModelo(m), []);
    }
});
