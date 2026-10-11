// Rodar com: node --test public/src/utils/bodySurface.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mosteller, dubois, bodySurfaceArea, BSA_FORMULAS } from './bodySurface.js';

test('Mosteller: valores conhecidos', () => {
    assert.equal(mosteller(70, 175), 1.84);    // adulto médio
    assert.equal(mosteller(36, 100), 1);       // √(100·36/3600) = 1
    assert.equal(mosteller(10, 75), 0.46);     // lactente
    assert.equal(mosteller(100, 180), 2.24);
});

test('DuBois: valores conhecidos', () => {
    assert.equal(dubois(70, 175), 1.85);
    assert.equal(dubois(100, 180), 2.2);
    assert.equal(dubois(10, 75), 0.44);
    assert.equal(dubois(36, 100), 0.93);
});

test('dados ausentes ou inválidos viram null', () => {
    for (const f of [mosteller, dubois]) {
        assert.equal(f(null, 170), null);
        assert.equal(f(70, undefined), null);
        assert.equal(f(0, 170), null);
        assert.equal(f(70, -1), null);
        assert.equal(f('abc', 170), null);
    }
});

test('bodySurfaceArea: padrão Mosteller e opção DuBois', () => {
    assert.equal(bodySurfaceArea(70, 175), mosteller(70, 175));
    assert.equal(bodySurfaceArea(100, 180, 'dubois'), dubois(100, 180));
    assert.deepEqual(BSA_FORMULAS.map(f => f.value), ['mosteller', 'dubois']);
});
