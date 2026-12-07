import test from 'node:test';
import assert from 'node:assert/strict';
import { pickCandidates, runBatch } from './bulasmedBatch.js';

const INDEX = { dipirona: '1/dipirona.htm', ibuprofeno: '2/ibuprofeno.htm' };
const P = 'https://x/';
const prof = (id, name, extra = {}) => ({ id, cmed: { name, product_type: 'generico' }, ...extra });

test('pickCandidates: um por grupo, pula já extraídos e sem bula no índice', () => {
    const c = pickCandidates([
        prof('a', 'Dipirona', { substance_group_id: 'g1' }),
        prof('b', 'Dipirona', { substance_group_id: 'g1' }),
        prof('c', 'Ibuprofeno', { bula_extraction: { status: 'ready_review' } }),
        prof('d', 'Substancia Rara'),
        prof('e', 'Ibuprofeno', { bula_extraction: { status: 'error' } }),
    ], INDEX, P);
    assert.deepEqual(c.map((x) => x.medId), ['a']);   // 'e' tem a mesma bula do 'c', que já foi extraída
    assert.equal(c[0].url, 'https://x/1/dipirona.htm');
});

test('pickCandidates: fichas sem grupo com a mesma bula entram uma vez só', () => {
    const c = pickCandidates([
        prof('a', 'Dipirona'),
        prof('b', 'Dipirona'),
        prof('c', 'Ibuprofeno', { bula_extraction: { status: 'ready_review' } }),
        prof('d', 'Ibuprofeno'),
    ], INDEX, P);
    assert.deepEqual(c.map((x) => x.medId), ['a']);
});

test('pickCandidates com soPorUrl: perfis do mesmo grupo com bulas diferentes entram, mesma bula só uma vez', () => {
    const c = pickCandidates([
        prof('a', 'Dipirona', { substance_group_id: 'g1' }),
        prof('b', 'Ibuprofeno', { substance_group_id: 'g1' }),   // mesmo grupo, outra bula
        prof('c', 'Ibuprofeno', { substance_group_id: 'g1' }),   // mesma bula do 'b'
    ], INDEX, P, {}, { soPorUrl: true });
    assert.deepEqual(c.map((x) => x.medId), ['a', 'b']);
    // sem a opção, o lote por IA continua com um por grupo
    assert.deepEqual(pickCandidates([prof('a', 'Dipirona', { substance_group_id: 'g1' }), prof('b', 'Ibuprofeno', { substance_group_id: 'g1' })], INDEX, P).map((x) => x.medId), ['a']);
});

const lista = (n) => Array.from({ length: n }, (_, i) => ({ medId: 'm' + i, url: 'u' + i, nome: 'n' + i }));
const sem = { sleep: async () => {} };

test('runBatch: respeita limite e soma o custo', async () => {
    const r = await runBatch({ candidates: lista(5), limit: 3, extract: async () => ({ cost_brl: 0.01 }), ...sem });
    assert.equal(r.done, 3);
    assert.ok(Math.abs(r.costBrl - 0.03) < 1e-9);
    assert.equal(r.stoppedBecause, 'limite do lote');
});

test('runBatch: para no teto de custo, no pedido do usuário e com erros seguidos', async () => {
    let r = await runBatch({ candidates: lista(5), maxCostBrl: 0.02, extract: async () => ({ cost_brl: 0.01 }), ...sem });
    assert.equal(r.done, 2);
    assert.equal(r.stoppedBecause, 'teto de custo atingido');

    let n = 0;
    r = await runBatch({ candidates: lista(5), extract: async () => ({ cost_brl: 0 }), shouldStop: () => n++ >= 1, ...sem });
    assert.equal(r.done, 1);
    assert.equal(r.stoppedBecause, 'parado por você');

    r = await runBatch({ candidates: lista(8), extract: async () => { throw new Error('bloqueado'); }, ...sem });
    assert.equal(r.errors, 3);
    assert.equal(r.stoppedBecause, '3 erros seguidos');
});

test('runBatch: um erro isolado não interrompe', async () => {
    let i = 0;
    const r = await runBatch({ candidates: lista(4), extract: async () => { if (i++ === 1) throw new Error('x'); return {}; }, ...sem });
    assert.equal(r.done, 3);
    assert.equal(r.errors, 1);
});

test('pickCandidates: com variantes, cada apresentação pega a própria bula', () => {
    const idx = { clav: '1/clav-comprimido.htm' };
    const vars = { clav: [['1/clav-comprimido.htm', 'Comprimido'], ['2/clav-suspensao.htm', 'Suspensão oral']] };
    const perfis = [{ id: 'p1', cmed: { trade_name: 'Clav', presentation: 'Suspensão oral 50 mg/mL' } }];
    assert.equal(pickCandidates(perfis, idx, 'https://x/', vars)[0].url, 'https://x/2/clav-suspensao.htm');
    assert.equal(pickCandidates(perfis, idx, 'https://x/')[0].url, 'https://x/1/clav-comprimido.htm');
});
