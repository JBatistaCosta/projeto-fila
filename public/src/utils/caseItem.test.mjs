// Rodar com: node --test public/src/utils/caseItem.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCasesToItem, buildCaseResult } from './caseItem.js';
import { parseAllergies } from './caseLogic.js';

const cmp = (op, value) => ({ type: 'cmp', aspect: 'peso', op, value });
const rx = (usage, qty = '', unit = '') => ({ rx: { usage, qty, unit, posology: null } });
const TREE = {
    aspect: 'peso',
    cases: [
        { when: cmp('<', 10), then: rx('5 mL a cada 8 horas', '1', 'frasco') },
        { when: { type: 'between', aspect: 'peso', lo: 10, hi: 20 }, then: rx('10 mL a cada 8 horas', '2', 'frasco') },
    ],
    otherwise: rx('15 mL a cada 8 horas'),
};
const ITEM = { name: 'Dipirona', usage: 'texto do autor', cases: TREE, isObs: false };
const pt = (peso) => ({ idade: 8, peso, altura: 120, sc: 0.8, alergias: parseAllergies('Nega') });

test('item sem casos volta igual', () => {
    const it = { name: 'X', usage: 'u' };
    const r = applyCasesToItem(it, pt(18));
    assert.equal(r.ok, true);
    assert.equal(r.item, it);
});

test('só o caso aceito vira prescrição do item (e o texto do autor é descartado)', () => {
    const r = applyCasesToItem(ITEM, pt(18));
    assert.equal(r.ok, true);
    assert.equal(r.item.usage, '10 mL a cada 8 horas');
    assert.equal(r.item.originalUsage, '10 mL a cada 8 horas');
    assert.equal(r.item.total, '2 frascos');
    assert.equal(r.item.case_result.name, 'Caso 2');
    assert.match(r.item.case_result.reason, /peso 18 kg/);
    assert.equal(applyCasesToItem(ITEM, pt(5)).item.usage, '5 mL a cada 8 horas');
    assert.equal(applyCasesToItem(ITEM, pt(60)).item.usage, '15 mL a cada 8 horas');
    assert.equal(applyCasesToItem(ITEM, pt(60)).item.case_result.name, 'Caso contrário');
});

test('falta de dado bloqueia com mensagem clara', () => {
    const r = applyCasesToItem(ITEM, pt(null));
    assert.equal(r.ok, false);
    assert.match(r.message, /peso/i);
});

test('sem caso aplicável e sem "caso contrário" bloqueia', () => {
    const r = applyCasesToItem({ ...ITEM, cases: { ...TREE, otherwise: undefined } }, pt(60));
    assert.equal(r.ok, false);
    assert.match(r.message, /Nenhum caso/);
});

test('caso com prescrição vazia bloqueia', () => {
    const t = { ...TREE, cases: [{ when: cmp('<', 10), then: rx('') }], otherwise: undefined };
    const r = applyCasesToItem({ ...ITEM, cases: t }, pt(5));
    assert.equal(r.ok, false);
    assert.match(r.message, /vazia/);
});

test('case_result não tem undefined (Firestore) e guarda os dados usados', () => {
    const r = buildCaseResult({ path: [{ name: 'Caso 1', reason: 'r' }] }, { idade: 8.04, peso: 18, alergias: parseAllergies('dipirona') });
    assert.deepEqual(r, { name: 'Caso 1', reason: 'r', patient: { idade: 8, peso: 18, altura: null, sc: null, alergias: ['dipirona'] } });
    assert.ok(!JSON.stringify(r).includes('undefined'));
});
