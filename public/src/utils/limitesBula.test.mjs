import test from 'node:test';
import assert from 'node:assert/strict';
import { limitesDaFrase, resumoLimites } from './limitesBula.js';

test('faixa de dose e de vezes ao dia', () => {
    const l = limitesDaFrase('Adultos: 35 a 55 gotas, 3 a 5 vezes ao dia');
    assert.deepEqual(l.dose, { min: 35, max: 55, unidade: 'gotas', por_kg: false });
    assert.deepEqual(l.vezes_dia, { min: 3, max: 5 });
    assert.equal(l.faixa, true);
    assert.equal(resumoLimites(l), 'dose 35–55 gotas · 3–5×/dia');
});

test('valor único vale como mínimo = máximo, por kg e intervalo', () => {
    const l = limitesDaFrase('1 gota/kg a cada 6 a 8 horas');
    assert.deepEqual(l.dose, { min: 1, max: 1, unidade: 'gota', por_kg: true });
    assert.deepEqual(l.intervalo_h, { min: 6, max: 8 });
    assert.equal(l.faixa, true);
});

test('sem números reconhecidos devolve null', () => {
    assert.equal(limitesDaFrase('Use conforme orientação médica'), null);
    assert.equal(resumoLimites(null), '');
});

test('valor único não é faixa', () => {
    const l = limitesDaFrase('1 comprimido, 2 vezes ao dia');
    assert.equal(l.faixa, false);
});
