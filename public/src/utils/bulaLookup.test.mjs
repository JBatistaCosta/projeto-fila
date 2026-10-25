import test from 'node:test';
import assert from 'node:assert/strict';
import { namesForItem, bulaUrlForItem, bulaIdFromUrl, formatBulaDate, filterSections, anvisaAliasForItem } from './bulaLookup.js';

const P = 'https://x/bula/';
const INDEX = { cozaar: '10/cozaar.htm', losartana: '11/losartana.htm' };

test('namesForItem: marca antes da substância, sem repetir nem vazios', () => {
    const item = { name: 'Cozaar 50 mg', display: { brand: 'Cozaar', generic: 'Losartana' }, catalog: { trade_name: 'Cozaar' } };
    assert.deepEqual(namesForItem(item), ['Cozaar', 'Losartana', 'Cozaar 50 mg']);
    assert.deepEqual(namesForItem({ name: '  ' }), []);
    assert.deepEqual(namesForItem(null), []);
});

test('bulaUrlForItem: usa a marca; cai para a substância; null se nada existir', () => {
    assert.equal(bulaUrlForItem({ display: { brand: 'Cozaar', generic: 'Losartana' } }, INDEX, P), P + '10/cozaar.htm');
    assert.equal(bulaUrlForItem({ display: { brand: 'Marca Rara', generic: 'Losartana' } }, INDEX, P), P + '11/losartana.htm');
    assert.equal(bulaUrlForItem({ name: 'Nada' }, INDEX, P), null);
});

test('bulaIdFromUrl e formatBulaDate', () => {
    assert.equal(bulaIdFromUrl(P + '10/cozaar.htm', P), '10');
    assert.equal(bulaIdFromUrl('https://outro/10/a.htm', P), null);
    assert.equal(bulaIdFromUrl(P + 'abc/a.htm', P), null);
    assert.equal(formatBulaDate('2025-11-07'), '07/11/2025');
    assert.equal(formatBulaDate(null), '');
});

test('filterSections: acha por título ou texto, sem acento nem maiúsculas', () => {
    const secoes = [{ title: 'CONTRAINDICAÇÕES', text: 'Alergia' }, { title: 'POSOLOGIA', text: 'Dose única diária' }];
    assert.equal(filterSections(secoes, '').length, 2);
    assert.deepEqual(filterSections(secoes, 'contraindicacoes').map((s) => s.title), ['CONTRAINDICAÇÕES']);
    assert.deepEqual(filterSections(secoes, 'DIARIA').map((s) => s.title), ['POSOLOGIA']);
    assert.deepEqual(filterSections(null, 'x'), []);
});

import { bulaAlternativas, presentationHint } from './bulaLookup.js';

test('bulaUrlForItem com variantes: escolhe a bula pela apresentação do item', () => {
    const idx = { clav: '1/clav-comprimido.htm' };
    const vars = { clav: [['1/clav-comprimido.htm', 'Comprimido'], ['2/clav-po-para-suspensao-oral.htm', 'Pó para suspensão oral']] };
    const item = { display: { brand: 'Clav', presentation: 'Pó para suspensão oral, Frasco 100 mL' } };
    assert.equal(bulaUrlForItem(item, idx, P, vars), P + '2/clav-po-para-suspensao-oral.htm');
    assert.equal(bulaUrlForItem({ display: { brand: 'Clav' } }, idx, P, vars), P + '1/clav-comprimido.htm');
    assert.deepEqual(bulaAlternativas(item, vars, P).map((a) => a.label), ['Comprimido', 'Pó para suspensão oral']);
    assert.deepEqual(bulaAlternativas({ display: { brand: 'Outro' } }, vars, P), []);
    assert.match(presentationHint(item), /suspensão/);
});

test('anvisaAliasForItem: registro do catálogo vira o apelido da bula da Anvisa', () => {
    assert.equal(anvisaAliasForItem({ catalog: { registro_anvisa: '1211004330012' } }), 'anvisa_reg_121100433');
    assert.equal(anvisaAliasForItem({ catalog: { registro_anvisa: '1.2110.0433' } }), 'anvisa_reg_121100433');
    assert.equal(anvisaAliasForItem({ catalog: { registro_anvisa: '1234' } }), null);
    assert.equal(anvisaAliasForItem({ catalog: null }), null);
    assert.equal(anvisaAliasForItem({}), null);
});
