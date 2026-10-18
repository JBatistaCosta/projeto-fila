import test from 'node:test';
import assert from 'node:assert/strict';
import { FARMACOLOGIA, farmacologiaDoAtivo } from '../data/farmacologia.js';

const PARAMS = ['meia_vida', 'clearance', 'volume_distribuicao', 'biodisponibilidade', 'ligacao_proteica', 'excrecao', 'metabolismo'];

test('toda linha tem ativo, parâmetro válido, valor, unidade, fonte, trecho e status a_conferir', () => {
    assert.ok(FARMACOLOGIA.length > 0);
    for (const r of FARMACOLOGIA) {
        assert.ok(r.ativo && /^[a-z0-9_]+$/.test(r.ativo), `ativo inválido: ${r.ativo}`);
        assert.ok(PARAMS.includes(r.parametro), `parâmetro inválido: ${r.parametro}`);
        for (const k of ['populacao', 'valor', 'unidade', 'fonte', 'trecho']) assert.ok(String(r[k] || '').length > 0, `${r.ativo}/${r.parametro} sem ${k}`);
        assert.equal(r.status, 'a_conferir');
    }
});

test('o valor aparece no trecho copiado da bula (sem número inventado)', () => {
    for (const r of FARMACOLOGIA) {
        const nums = String(r.valor).match(/\d+(?:,\d+)?/g) || [];
        for (const n of nums) assert.ok(r.trecho.includes(n), `${r.ativo}/${r.parametro}: ${n} não está no trecho`);
    }
});

test('farmacologiaDoAtivo filtra pelo slug', () => {
    assert.ok(farmacologiaDoAtivo('midazolam').length >= 5);
    assert.deepEqual(farmacologiaDoAtivo('inexistente'), []);
});
