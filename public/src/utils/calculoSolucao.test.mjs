import test from 'node:test';
import assert from 'node:assert/strict';
import { linhasDoCalculo, origemDoCalculo, linhasDosSais } from './calculoSolucao.js';

test('glicofisiológico: calorias, osmolaridade e íons em português', () => {
    const l = linhasDoCalculo({ volume_mL: 500, kcal_por_L: 170, kcal_por_embalagem: 85, osmolaridade_mOsm_L: 560, mEq_por_L: { 'Na+': 154, 'Cl-': 154 }, base: 'solucao_padrao:soro_glicofisiologico' });
    assert.deepEqual(l, ['Calorias: 170 kcal/L · 85 kcal na embalagem de 500 mL', 'Osmolaridade teórica: 560 mOsm/L', 'Íons: Na⁺ 154 mEq/L · Cl⁻ 154 mEq/L']);
});

test('sem calorias: só osmolaridade e íons; 1000 mL vira 1 L', () => {
    const l = linhasDoCalculo({ volume_mL: 1000, kcal_por_L: null, kcal_por_embalagem: null, osmolaridade_mOsm_L: 308, mEq_por_L: { 'Na+': 154, 'Cl-': 154 } });
    assert.equal(l.length, 2);
    assert.match(l[0], /^Osmolaridade teórica: 308/);
    assert.equal(linhasDoCalculo({ volume_mL: 1000, kcal_por_L: 170, kcal_por_embalagem: 170, osmolaridade_mOsm_L: 252, mEq_por_L: {} })[0], 'Calorias: 170 kcal/L · 170 kcal na embalagem de 1 L');
});

test('vazio quando não há cálculo; origem legível', () => {
    assert.deepEqual(linhasDoCalculo(null), []);
    assert.equal(origemDoCalculo({ base: 'uma_substancia' }), 'uma substância');
    assert.equal(origemDoCalculo({ base: 'solucao_padrao:ringer_lactato' }), 'solução padrão conhecida');
});

test('sais de fármacos: Na+ por embalagem e por grama da base', () => {
    const l = linhasDosSais({ itens: [{ nome: 'Ceftriaxona', ion: 'Na', dose_g: 1, mEq_por_g: 3.61, mEq_embalagem: 3.61 }], total: { Na: 3.61 } });
    assert.deepEqual(l, ['Ceftriaxona: 1 g → Na⁺ 3,6 mEq na embalagem (3,6 mEq/g da base)']);
    const m = linhasDosSais({ itens: [{ nome: 'Amoxicilina', ion: 'Na', dose_g: 1, mEq_por_g: 2.74, mEq_embalagem: 2.74 }, { nome: 'Ácido clavulânico', ion: 'K', dose_g: 0.2, mEq_por_g: 5.02, mEq_embalagem: 1 }], total: { Na: 2.74, K: 1 } });
    assert.equal(m.at(-1), 'Total na embalagem: Na⁺ 2,7 mEq · K⁺ 1 mEq');
    assert.deepEqual(linhasDosSais(null), []);
});
