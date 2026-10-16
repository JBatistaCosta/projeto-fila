import test from 'node:test';
import assert from 'node:assert/strict';
import { namesForItem, bulaUrlForItem, bulaIdFromUrl, formatBulaDate, filterSections } from './bulaLookup.js';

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
