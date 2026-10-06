// Rodar com: node --test public/src/services/formulaNormalizer.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDecimalCommas as n } from './formulaNormalizer.js';

test('vírgula decimal fora de função vira ponto', () => {
    assert.equal(n('peso * 2,5'), 'peso * 2.5');
    assert.equal(n('(2,5 + peso) * 1,25'), '(2.5 + peso) * 1.25');
});

test('vírgula separadora de argumentos é preservada', () => {
    assert.equal(n('min(2,3)'), 'min(2,3)');
    assert.equal(n('max(5,10)'), 'max(5,10)');
    assert.equal(n('se(peso>10,2,3)'), 'se(peso>10,2,3)');
    assert.equal(n('div(10,4)'), 'div(10,4)');
    assert.equal(n('arredondar(peso*2,1)'), 'arredondar(peso*2,1)');
});

test('funções de um argumento mantêm decimal', () => {
    assert.equal(n('teto(peso*2,5)'), 'teto(peso*2.5)');
    assert.equal(n('piso(1,5)'), 'piso(1.5)');
});

test('agrupamento dentro de função de vários argumentos', () => {
    assert.equal(n('min((2,5*peso),30)'), 'min((2.5*peso),30)');
    assert.equal(n('max(teto(1,5),2)'), 'max(teto(1.5),2)');
});

test('sem vírgula não muda nada', () => {
    assert.equal(n('teto(peso)'), 'teto(peso)');
    assert.equal(n(''), '');
});
