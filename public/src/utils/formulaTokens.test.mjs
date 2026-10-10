// Rodar com: node --test public/src/utils/formulaTokens.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenizeFormula, serializeTokens, classifyToken, tokenLabel, numberToken, openParens, FORMULA_FUNCTIONS, FORMULA_VARS, FORMULA_OPERATORS } from './formulaTokens.js';

test('tokenizeFormula: fórmulas do guia', () => {
    assert.deepEqual(tokenizeFormula('min(10*peso, 500)'), ['min(', '10', '*', 'peso', ',', '500', ')']);
    assert.deepEqual(tokenizeFormula('se(anos<12, 5, 10)'), ['se(', 'anos', '<', '12', ',', '5', ',', '10', ')']);
    assert.deepEqual(tokenizeFormula('arredondar(peso*0.3, 1)'), ['arredondar(', 'peso', '*', '0.3', ',', '1', ')']);
    assert.deepEqual(tokenizeFormula('  peso / doses_dia '), ['peso', '/', 'doses_dia']);
    assert.deepEqual(tokenizeFormula('anos >= 12'), ['anos', '>=', '12']);
    assert.deepEqual(tokenizeFormula(''), []);
});

test('tokenizeFormula: decimal com vírgula é mantido como veio', () => {
    assert.deepEqual(tokenizeFormula('teto(peso*2,5)'), ['teto(', 'peso', '*', '2,5', ')']);
    assert.equal(serializeTokens(tokenizeFormula('teto(peso*2,5)')), 'teto(peso * 2,5)');
});

test('tokenizeFormula: o que não vira ficha devolve null', () => {
    assert.equal(tokenizeFormula('peso # 2'), null);
    assert.equal(tokenizeFormula('peso * "a"'), null);
    assert.equal(tokenizeFormula('${peso}'), null);
});

test('serializeTokens: espaços e parênteses', () => {
    assert.equal(serializeTokens(['min(', '10', '*', 'peso', ',', '500', ')']), 'min(10 * peso, 500)');
    assert.equal(serializeTokens(['se(', 'anos', '<', '12', ',', '5', ',', '10', ')']), 'se(anos < 12, 5, 10)');
    assert.equal(serializeTokens(['(', 'peso', '+', '2', ')', '*', '3']), '(peso + 2) * 3');
    assert.equal(serializeTokens([]), '');
});

test('ida e volta: texto → fichas → texto equivalente', () => {
    for (const f of ['min(10 * peso, 500)', 'teto(peso / 4)', 'se(anos < 12, 5, 10)', 'arredondar(peso * 0.3, 1)', '30 * peso / doses_dia']) {
        assert.equal(serializeTokens(tokenizeFormula(f)), f);
    }
});

test('classifyToken e tokenLabel', () => {
    assert.equal(classifyToken('peso'), 'var');
    assert.equal(classifyToken('doses_dia'), 'var');
    assert.equal(classifyToken('min('), 'fn');
    assert.equal(classifyToken('12'), 'num');
    assert.equal(classifyToken('2.5'), 'num');
    assert.equal(classifyToken('*'), 'op');
    assert.equal(classifyToken(','), 'sep');
    assert.equal(classifyToken('('), 'par');
    assert.equal(classifyToken('xyz'), 'unk');
    assert.equal(tokenLabel('*'), '×');
    assert.equal(tokenLabel('/'), '÷');
    assert.equal(tokenLabel('<='), '≤');
    assert.equal(tokenLabel('2.5'), '2,5');
    assert.equal(tokenLabel('min('), 'min(');
});

test('numberToken', () => {
    assert.equal(numberToken('2,5'), '2.5');
    assert.equal(numberToken(' 10 '), '10');
    assert.equal(numberToken('-3'), null);
    assert.equal(numberToken('abc'), null);
    assert.equal(numberToken(''), null);
});

test('openParens', () => {
    assert.equal(openParens(['min(', '1', ',', '2']), 1);
    assert.equal(openParens(['min(', '1', ',', '2', ')']), 0);
    assert.equal(openParens(['(', '(', 'peso', ')']), 1);
    assert.equal(openParens([')']), -1);
});

test('paleta: valores únicos e todos reconhecidos pela classificação', () => {
    for (const list of [FORMULA_VARS, FORMULA_FUNCTIONS, FORMULA_OPERATORS]) assert.equal(new Set(list.map(x => x.value)).size, list.length);
    FORMULA_VARS.forEach(v => assert.equal(classifyToken(v.value), 'var'));
    FORMULA_FUNCTIONS.forEach(f => assert.equal(classifyToken(f.value), 'fn'));
});
