// Rodar com: node --test public/src/utils/standardization.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { isStandardizedForInstitution as std } from './standardization.js';

const list = new Map([['m1', { name: 'Dipirona' }]]);
const empty = new Map();

test('global com id na lista da instituição é padronizado', () => {
    assert.equal(std({ source: 'global', id: 'm1', data: { is_standardized: false }, institutionalIds: list }), true);
});

test('global fora da lista: especial só se a instituição mantém lista', () => {
    assert.equal(std({ source: 'global', id: 'x', data: { is_standardized: false }, institutionalIds: list }), false);
    assert.equal(std({ source: 'global', id: 'x', data: { is_standardized: false }, institutionalIds: empty }), null);
    assert.equal(std({ source: 'global', id: 'x', data: {} }), null);
});

test('itens vindos da lista da instituição são padronizados mesmo sem o campo', () => {
    assert.equal(std({ source: 'institutional', id: 'a', data: {}, institutionalIds: list }), true);
    assert.equal(std({ source: 'regular', id: 'b', data: {}, institutionalIds: list }), true);
    assert.equal(std({ source: 'institutional', id: 'a', data: { is_standardized: false }, institutionalIds: list }), false);
});

test('favorito: segue a lista da instituição, não o campo ausente', () => {
    assert.equal(std({ source: 'personal', id: 'm1', data: {}, institutionalIds: list }), true);
    assert.equal(std({ source: 'personal', id: 'x', data: {}, institutionalIds: list }), false);
    assert.equal(std({ source: 'personal', id: 'x', data: {}, institutionalIds: empty }), null);
});

test('catálogo local: vale o campo do cadastro', () => {
    assert.equal(std({ source: 'catalog', id: 'c', data: { is_standardized: true }, institutionalIds: empty }), true);
    assert.equal(std({ source: 'catalog', id: 'c', data: { is_standardized: false }, institutionalIds: list }), false);
});
