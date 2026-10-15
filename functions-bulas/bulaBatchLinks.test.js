const test = require('node:test');
const assert = require('node:assert/strict');
const { runBatch, needsBulaLink } = require('./bulaBatchLinks.js');

const mkDoc = (id, data, log) => ({ id, data: () => data, ref: { update: async (u) => log.push([id, u]) } });
const mkDb = (docs, reports = []) => ({
    collection: (name) => name === 'bula_batch_reports'
        ? { add: async (r) => reports.push(r) }
        : { limit: () => ({ get: async () => ({ forEach: (fn) => docs.forEach(fn) }) }) },
});
const ts = (daysAgo) => ({ toDate: () => new Date(Date.now() - daysAgo * 86400000) });

test('needsBulaLink: exige registro e ignora quem já tem link', () => {
    assert.equal(needsBulaLink({ cmed: { registro_anvisa: '1.0000.0001-5' } }), true);
    assert.equal(needsBulaLink({ cmed: {} }), false);
    assert.equal(needsBulaLink({ cmed: { registro_anvisa: '123' }, product_specific: { bula_anvisa_url: 'x' } }), false);
});
test('needsBulaLink: not_found recente espera, antigo tenta de novo', () => {
    const base = { cmed: { registro_anvisa: '123' } };
    assert.equal(needsBulaLink({ ...base, bula_batch: { status: 'not_found', checked_at: ts(5) } }), false);
    assert.equal(needsBulaLink({ ...base, bula_batch: { status: 'not_found', checked_at: ts(40) } }), true);
});
test('dryRun não chama a Anvisa nem grava', async () => {
    const log = [];
    const db = mkDb([mkDoc('a', { cmed: { registro_anvisa: '1' } }, log)]);
    const r = await runBatch({ db, dryRun: true, findDoc: async () => assert.fail('não deveria chamar') });
    assert.equal(r.candidates, 1); assert.equal(log.length, 0);
});
test('respeita o limite, grava link e marca not_found', async () => {
    const log = [], reports = [];
    const docs = ['a', 'b', 'c'].map((id) => mkDoc(id, { cmed: { registro_anvisa: id.charCodeAt(0) + '' } }, log));
    const findDoc = async (reg) => (reg === '97' ? { pdfUrl: 'u', nomeProd: 'X', dataPubl: '2026-01-01' } : null);
    const r = await runBatch({ db: mkDb(docs, reports), limit: 2, findDoc, sleepFn: async () => {} });
    assert.deepEqual([r.linked, r.not_found, r.candidates], [1, 1, 2]);
    assert.equal(log[0][1]['product_specific.bula_anvisa_url'], 'u');
    assert.equal(reports.length, 1);
});
test('para ao primeiro bloqueio 403', async () => {
    const log = [];
    const docs = ['a', 'b'].map((id) => mkDoc(id, { cmed: { registro_anvisa: '1' } }, log));
    let calls = 0;
    const findDoc = async () => { calls++; throw new Error('API ANVISA retornou HTTP 403'); };
    const r = await runBatch({ db: mkDb(docs), findDoc, sleepFn: async () => {} });
    assert.equal(calls, 1); assert.equal(r.blocked, true);
});
