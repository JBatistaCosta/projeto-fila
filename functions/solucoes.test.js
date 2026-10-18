'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { SOLUCOES_PADRAO, calcularSolucao } = require('./solucoes');

const calc = (id) => calcularSolucao(SOLUCOES_PADRAO[id].componentes);

test('soro glicofisiológico: 170 kcal/L, ~560 mOsm/L, Na+ e Cl- ~154 mEq/L (confere com a bula)', () => {
    const r = calc('soro_glicofisiologico');
    assert.strictEqual(r.kcal_por_L, 170);
    assert.ok(Math.abs(r.osmolaridade_mOsm_L - 560.6) < 2);
    assert.ok(Math.abs(r.mEq_por_L['Na+'] - 154) < 1);
    assert.ok(Math.abs(r.mEq_por_L['Cl-'] - 154) < 1);
});

test('soro fisiológico 0,9%: ~308 mOsm/L, sem calorias', () => {
    const r = calc('soro_fisiologico');
    assert.strictEqual(r.kcal_por_L, null);
    assert.strictEqual(r.osmolaridade_mOsm_L, 308);
});

test('glicosado 5%: 170 kcal/L e ~252 mOsm/L', () => {
    const r = calc('soro_glicosado_5');
    assert.strictEqual(r.kcal_por_L, 170);
    assert.strictEqual(r.osmolaridade_mOsm_L, 252);
});

test('Ringer lactato: osmolaridade teórica perto de 275 mOsm/L', () => {
    const r = calc('ringer_lactato');
    assert.ok(Math.abs(r.osmolaridade_mOsm_L - 275) < 6, r.osmolaridade_mOsm_L);
});
