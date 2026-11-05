import test from 'node:test';
import assert from 'node:assert/strict';
import { numeroPorExtenso, diasPorExtenso } from './numeroExtenso.js';

test('numeroPorExtenso', () => {
    assert.equal(numeroPorExtenso(0), 'zero');
    assert.equal(numeroPorExtenso(2), 'dois');
    assert.equal(numeroPorExtenso(15), 'quinze');
    assert.equal(numeroPorExtenso(21), 'vinte e um');
    assert.equal(numeroPorExtenso(30), 'trinta');
    assert.equal(numeroPorExtenso(100), 'cem');
    assert.equal(numeroPorExtenso(101), 'cento e um');
    assert.equal(numeroPorExtenso(145), 'cento e quarenta e cinco');
    assert.equal(numeroPorExtenso(200), 'duzentos');
    assert.equal(numeroPorExtenso(999), 'novecentos e noventa e nove');
    assert.equal(numeroPorExtenso(1000), '');
    assert.equal(numeroPorExtenso('x'), '');
});

test('diasPorExtenso', () => {
    assert.equal(diasPorExtenso(1), '1 (um) dia');
    assert.equal(diasPorExtenso('02'), '2 (dois) dias');
    assert.equal(diasPorExtenso(30), '30 (trinta) dias');
    assert.equal(diasPorExtenso(0), '');
    assert.equal(diasPorExtenso(''), '');
});
