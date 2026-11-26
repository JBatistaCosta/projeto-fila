import test from 'node:test';
import assert from 'node:assert/strict';
import { altoCustoLme, altoCustoNota, altoCustoLmeDoItem, chaveAtivos } from './altoCusto.js';
import { ALTO_CUSTO_LME } from '../data/altoCustoLme.js';

test('ativo simples, com acento e caixa diferentes', () => {
    assert.ok(altoCustoLme('ADALIMUMABE'));
    assert.ok(altoCustoLme('Ácido Zoledrônico'));
    assert.ok(altoCustoLme('acido zoledronico'));
});
test('sal e hidratação não atrapalham', () => {
    assert.ok(altoCustoLme('ENOXAPARINA'));
    assert.ok(altoCustoLme('enoxaparina sódica'));
});
test('associação: ordem não importa e ativo sozinho não casa', () => {
    assert.ok(altoCustoLme('budesonida + formoterol'));
    assert.ok(altoCustoLme('FORMOTEROL + BUDESONIDA'));
    assert.ok(altoCustoLme('formoterol'));          // consta sozinho na lista
    assert.equal(altoCustoLme('tiotrópio'), null);  // só existe tiotrópio + olodaterol
    assert.ok(altoCustoLme('olodaterol + tiotrópio'));
    assert.ok(altoCustoLme('elexacaftor + ivacaftor + tezacaftor'));
});
test('fora da lista, grupos e descontinuados não ganham selo', () => {
    assert.equal(altoCustoLme('dipirona'), null);
    assert.equal(altoCustoLme('selegilina'), null);
    assert.equal(altoCustoLme('insulina nph'), null);
    assert.equal(altoCustoLme(''), null);
    assert.equal(altoCustoLme(null), null);
});
test('objeto do catálogo: usa regexmed.ativos, senão name', () => {
    assert.ok(altoCustoLme({ name: 'SIROLIMO' }));
    assert.ok(altoCustoLme({ name: 'X', regexmed: { ativos: [{ nome: 'budesonida' }, { nome: 'formoterol' }] } }));
    assert.equal(altoCustoLme({ name: 'dipirona', regexmed: { ativos: [] } }), null);
});
test('lista sem duplicados de chave', () => {
    const k = ALTO_CUSTO_LME.map((n) => chaveAtivos(n).join('|'));
    assert.equal(new Set(k).size, k.length);
});
test('insulinas: glargina, degludeca, lispro, asparte ganham selo e nota; glulisina e classe genérica não', () => {
    for (const n of ['insulina glargina', 'insulina degludeca', 'insulina lispro', 'insulina asparte']) {
        assert.ok(altoCustoLme(n), n);
        assert.ok(altoCustoNota(n), n);
    }
    assert.equal(altoCustoLme('insulina glulisina'), null);
    assert.equal(altoCustoLme('insulina nph'), null);
    assert.equal(altoCustoNota('dipirona'), '');
});
test('item da receita: ativos guardados, nome digitado; marca sozinha não casa', () => {
    assert.ok(altoCustoLmeDoItem({ name: 'Humira 40 mg', catalog: { ativos_ids: ['a_adalimumabe'] } }));
    assert.ok(altoCustoLmeDoItem({ name: 'X', catalog: { ativos_ids: ['a_budesonida', 'a_formoterol'] } }));
    assert.ok(altoCustoLmeDoItem({ name: 'Adalimumabe 40 mg', catalog: null }) === null);  // com dose no nome não casa: depende do catálogo
    assert.ok(altoCustoLmeDoItem({ name: 'sirolimo' }));
    assert.equal(altoCustoLmeDoItem({ name: 'Humira' }), null);
    assert.equal(altoCustoLmeDoItem(null), null);
});
