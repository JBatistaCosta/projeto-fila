'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { slug, coletarFichas, semearCatalogo } = require('./catalogoAtivos.js');

test('ficha por ativo e por associação, sem duplicar nem contar água', () => {
    const m = new Map();
    coletarFichas([{ nome: 'Amoxicilina', tipo: 'ativo' }, { nome: 'Clavulanato', tipo: 'ativo' }], m);
    coletarFichas([{ nome: 'Clavulanato', tipo: 'ativo' }, { nome: 'Amoxicilina', tipo: 'ativo' }], m);
    coletarFichas([{ nome: 'Água para Injeção', tipo: 'veiculo' }], m);
    assert.deepStrictEqual([...m.keys()].sort(), ['a_amoxicilina', 'a_clavulanato', 'x_amoxicilina__clavulanato']);
    assert.strictEqual(m.get('x_amoxicilina__clavulanato').nome, 'Amoxicilina + Clavulanato');
    assert.strictEqual(slug('Olmesartana Medoxomila'), 'olmesartana_medoxomila');
});

test('semear cria só o que falta e nunca mexe no existente', async () => {
    const guardado = { a_dipirona: { classe: 'manual' } };
    const escritos = [];
    const db = {
        collection: () => ({ doc: (id) => ({ id }) }),
        getAll: async (...refs) => refs.map((r) => ({ exists: r.id in guardado })),
        batch: () => ({ set: (r, d) => escritos.push([r.id, d]), commit: async () => {} }),
    };
    const m = new Map([['a_dipirona', { kind: 'ativo', nome: 'Dipirona' }], ['a_paracetamol', { kind: 'ativo', nome: 'Paracetamol' }]]);
    const n = await semearCatalogo(db, { serverTimestamp: () => 'ts' }, m);
    assert.strictEqual(n, 1);
    assert.deepStrictEqual(escritos.map((e) => e[0]), ['a_paracetamol']);
});
