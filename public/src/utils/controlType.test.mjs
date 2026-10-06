// Rodar com: node --test public/src/utils/controlType.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveControlType as r } from './controlType.js';

test('control_type (global/favorito) tem prioridade', () => {
    assert.equal(r({ control_type: 'Tarja Preta', tarja: 'livre' }), 'Tarja Preta');
    assert.equal(r({ control_type: ' C1 ' }), 'C1');
});

test('tarja do catálogo local é convertida', () => {
    assert.equal(r({ tarja: 'vermelha' }), 'Tarja Vermelha');
    assert.equal(r({ tarja: 'Preta' }), 'Tarja Preta');
    assert.equal(r({ tarja: 'amarela' }), 'Tarja Amarela');
    assert.equal(r({ tarja: 'azul' }), 'Tarja Azul');
    assert.equal(r({ tarja: 'livre' }), 'ISENTO');
});

test('valor local desconhecido é preservado; ausência devolve vazio', () => {
    assert.equal(r({ tarja: 'especial-x' }), 'especial-x');
    assert.equal(r({}), '');
    assert.equal(r(null), '');
});
