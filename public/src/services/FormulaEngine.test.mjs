// Rodar com: node --test public/src/services/FormulaEngine.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { formulaEngine } from './FormulaEngine.js';

test('contexto do paciente traz altura e superfície corporal (com sinônimos)', () => {
    const c = formulaEngine.buildPatientContext({ peso: 70, anos: 30, meses: 360, altura: 175, sc: 1.84 });
    assert.equal(c.altura, 175);
    assert.equal(c.height, 175);
    assert.equal(c.sc, 1.84);
    assert.equal(c.bsa, 1.84);
});

test('sem altura/SC o contexto continua válido (zeros)', () => {
    const c = formulaEngine.buildPatientContext({ peso: 10 });
    assert.equal(c.altura, 0);
    assert.equal(c.sc, 0);
});
