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

const { calcularApresentacao, concentracaoGPorL, volumeEmMl } = require('./solucoes');
const apres = (nomes, conc, vol) => ({ substances_detailed: nomes.map((name) => ({ name })), concentration_list: conc, unit_volume: vol });

test('concentração: %, mg/mL, g/mL viram g/L; UI e mEq ficam de fora', () => {
    assert.strictEqual(concentracaoGPorL('5%'), 50);
    assert.strictEqual(concentracaoGPorL('0.9%'), 9);
    assert.strictEqual(concentracaoGPorL('50mg/mL'), 50);
    assert.strictEqual(concentracaoGPorL('0.1g/mL'), 100);
    assert.strictEqual(concentracaoGPorL('5000UI/mL'), null);
    assert.strictEqual(concentracaoGPorL('2mEq/mL'), null);
    assert.strictEqual(volumeEmMl('500mL'), 500);
    assert.strictEqual(volumeEmMl('1L'), 1000);
});

test('apresentação de uma substância: glicose 5% em 500 mL = 85 kcal', () => {
    const r = calcularApresentacao(apres(['Glicose'], ['5%'], '500mL'));
    assert.strictEqual(r.kcal_por_L, 170);
    assert.strictEqual(r.kcal_por_embalagem, 85);
    assert.strictEqual(r.osmolaridade_mOsm_L, 252);
});

test('mistura só calcula se coincide com solução padrão, mesmo com a ordem trocada', () => {
    const r1 = calcularApresentacao(apres(['Cloreto De Sódio', 'Glicose'], ['5%', '0.9%'], '500mL'));
    assert.strictEqual(r1.base, 'solucao_padrao:soro_glicofisiologico');
    assert.strictEqual(r1.kcal_por_L, 170);
    assert.strictEqual(r1.mEq_por_L['Na+'], 154);
    const r2 = calcularApresentacao(apres(['Glicose', 'Cloreto De Sódio'], ['5%', '0.9%'], '500mL'));
    assert.strictEqual(r2.osmolaridade_mOsm_L, r1.osmolaridade_mOsm_L);
    assert.strictEqual(calcularApresentacao(apres(['Glicose', 'Cloreto De Sódio'], ['3%', '0.3%'], '500mL')), null);
});

test('sem volume, sem fator, unidade estranha ou contagem diferente: fica em branco', () => {
    assert.strictEqual(calcularApresentacao(apres(['Glicose'], ['5%'], null)), null);
    assert.strictEqual(calcularApresentacao(apres(['Ceftriaxona'], ['1g'], '10mL')), null);
    assert.strictEqual(calcularApresentacao(apres(['Glicose'], ['5000UI/mL'], '10mL')), null);
    assert.strictEqual(calcularApresentacao(apres(['Glicose', 'Cloreto De Sódio'], ['5%'], '500mL')), null);
});
