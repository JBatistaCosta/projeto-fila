// Rodar com: node --test public/src/utils/printPagination.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { paginateItems, toBlocks, maxMedsPorFolha, MAX_MEDS_COMUM, MAX_MEDS_ESPECIAL } from './printPagination.js';

const m = (n) => ({ name: `Med ${n}`, usage: 'u' });
const o = (t) => ({ name: '', usage: t, isObs: true });
const meds = (n) => Array.from({ length: n }, (_, i) => m(i + 1));
const sizes = (pages) => pages.map(p => p.filter(i => !i.isObs).length);

test('limites: comum 9, especial 3', () => {
    assert.equal(MAX_MEDS_COMUM, 9);
    assert.equal(MAX_MEDS_ESPECIAL, 3);
    assert.equal(maxMedsPorFolha(false), 9);
    assert.equal(maxMedsPorFolha(true), 3);
});

test('sem medição de altura: só o teto de medicamentos por folha (9 comum)', () => {
    assert.deepEqual(sizes(paginateItems(meds(9), { maxMeds: 9 })), [9]);
    assert.deepEqual(sizes(paginateItems(meds(10), { maxMeds: 9 })), [9, 1]);
    assert.deepEqual(sizes(paginateItems(meds(20), { maxMeds: 9 })), [9, 9, 2]);
    assert.deepEqual(sizes(paginateItems(meds(7), { maxMeds: 3 })), [3, 3, 1]);
});

test('o teto vale mesmo quando tudo cabe na altura', () => {
    const sempreCabe = () => true;
    assert.deepEqual(sizes(paginateItems(meds(10), { maxMeds: 9, fits: sempreCabe })), [9, 1]);
    assert.deepEqual(sizes(paginateItems(meds(4), { maxMeds: 3, fits: sempreCabe })), [3, 1]);
});

test('altura real: quebra antes do teto quando não cabe', () => {
    // cada medicamento "pesa" 1; cabem 2 por folha
    const fits = (page) => page.filter(i => !i.isObs).length <= 2;
    assert.deepEqual(sizes(paginateItems(meds(5), { maxMeds: 9, fits })), [2, 2, 1]);
    // altura por item: o 3º é grande
    const heights = { 'Med 1': 40, 'Med 2': 40, 'Med 3': 90, 'Med 4': 10 };
    const fits2 = (page) => page.reduce((s, i) => s + (heights[i.name] || 5), 0) <= 100;
    assert.deepEqual(paginateItems(meds(4), { maxMeds: 9, fits: fits2 }).map(p => p.map(i => i.name)), [['Med 1', 'Med 2'], ['Med 3', 'Med 4']]);
});

test('item maior que uma folha inteira fica sozinho (não trava nem some)', () => {
    const fits = (page) => page.length <= 0;            // nada cabe
    const pages = paginateItems(meds(3), { maxMeds: 9, fits });
    assert.deepEqual(sizes(pages), [1, 1, 1]);
    assert.equal(pages.flat().length, 3);
});

test('observações acompanham o medicamento anterior, mesmo quebrando de folha', () => {
    const items = [m(1), o('obs 1'), m(2), o('obs 2'), o('obs 2b'), m(3)];
    const pages = paginateItems(items, { maxMeds: 2 });
    assert.deepEqual(pages.map(p => p.map(i => i.name || i.usage)), [['Med 1', 'obs 1', 'Med 2', 'obs 2', 'obs 2b'], ['Med 3']]);
});

test('observação no início vai com o primeiro medicamento; só observações vira uma folha', () => {
    assert.deepEqual(paginateItems([o('a'), m(1), m(2)], { maxMeds: 1 }).map(p => p.map(i => i.name || i.usage)), [['a', 'Med 1'], ['Med 2']]);
    assert.deepEqual(paginateItems([o('só obs')], { maxMeds: 3 }).map(p => p.length), [1]);
});

test('observações não contam para o teto de medicamentos', () => {
    const items = [...meds(3)].flatMap(x => [x, o('obs')]);
    assert.deepEqual(sizes(paginateItems(items, { maxMeds: 3 })), [3]);
});

test('vazio: uma folha vazia (espaço reservado); a ordem original é preservada', () => {
    assert.deepEqual(paginateItems([], { maxMeds: 9 }), [[]]);
    assert.deepEqual(paginateItems(undefined, { maxMeds: 9 }), [[]]);
    const items = [m(1), o('x'), m(2), m(3), m(4)];
    assert.deepEqual(paginateItems(items, { maxMeds: 2 }).flat(), items);
});

test('toBlocks: agrupa medicamento + observações seguintes', () => {
    assert.deepEqual(toBlocks([m(1), o('a'), m(2)]).map(b => b.length), [2, 1]);
    assert.deepEqual(toBlocks([]), []);
});
