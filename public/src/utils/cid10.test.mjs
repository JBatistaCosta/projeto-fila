// Rodar com: node --test public/src/utils/cid10.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCid10Term, normalizeCidCodeInput, parseCid10Term, multiWordFilter, formatCid } from './cid10.js';

test('normalizeCid10Term: sem acento, só letras e números', () => {
    assert.equal(normalizeCid10Term('Pneumônia, não-especificada'), 'pneumonianaoespecificada');
    assert.equal(normalizeCid10Term(null), '');
});

test('normalizeCidCodeInput: ponto automático', () => {
    assert.equal(normalizeCidCodeInput('j100'), 'J10.0');
    assert.equal(normalizeCidCodeInput('A001'), 'A00.1');
    assert.equal(normalizeCidCodeInput('J18'), 'J18');
    assert.equal(normalizeCidCodeInput('j18.1'), 'J18.1');
});

test('parseCid10Term: código x palavras', () => {
    assert.deepEqual(parseCid10Term(' j100 '), { trimmed: 'j100', isCode: true, words: ['j100'], codePrefix: 'J10.0' });
    const p = parseCid10Term('Pneumonia viral');
    assert.equal(p.isCode, false);
    assert.deepEqual(p.words, ['pneumonia', 'viral']);
});

test('multiWordFilter: todas as palavras', () => {
    const rows = [{ code: 'J12.9', name: 'Pneumonia viral não especificada' }, { code: 'J18.9', name: 'Pneumonia não especificada' }];
    assert.equal(multiWordFilter(rows, ['pneumonia']).length, 2);
    assert.deepEqual(multiWordFilter(rows, ['pneumonia', 'viral']).map(r => r.code), ['J12.9']);
});

test('formatCid', () => {
    assert.equal(formatCid({ code: 'E29.1', name: 'Hipofunção testicular' }), 'E29.1 – Hipofunção testicular');
    assert.equal(formatCid({ code: 'E29.1' }), 'E29.1');
    assert.equal(formatCid(null), '');
});
