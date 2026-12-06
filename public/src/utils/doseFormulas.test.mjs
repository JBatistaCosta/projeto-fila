// Rodar com: node --test public/src/utils/doseFormulas.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { dosesPerDay, buildFormula, validateTemplateParams, explainTemplate, usesDosesPerDay, FORMULA_TEMPLATES } from './doseFormulas.js';

// Avaliador mínimo só para conferir a fórmula gerada (no app quem calcula é o FormulaEngine/math.js).
function evalFormula(f, ctx) {
    const expr = f.slice(2, -1);
    const fn = new Function('min', 'piso', 'arredondar', 'peso', 'doses_dia',
        `return (${expr});`);
    return fn(Math.min, Math.floor, (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d, ctx.peso, ctx.doses_dia);
}

test('dosesPerDay: só para intervalo em horas e vezes ao dia', () => {
    assert.equal(dosesPerDay({ kind: 'interval', value: '8' }), 3);
    assert.equal(dosesPerDay({ kind: 'interval', value: '12' }), 2);
    assert.equal(dosesPerDay({ kind: 'daily', value: '4' }), 4);
    assert.equal(dosesPerDay({ kind: 'days', value: '3' }), null);
    assert.equal(dosesPerDay({ kind: 'weekly', value: '1' }), null);
    assert.equal(dosesPerDay({ kind: 'prn' }), null);
    assert.equal(dosesPerDay(null), null);
});

test('buildFormula: modelos', () => {
    assert.equal(buildFormula('mgkg_dose', { x: '10', max: '500' }), '${min(10*peso, 500)}');
    assert.equal(buildFormula('mgkg_dose', { x: '2,5' }), '${2.5*peso}');
    assert.equal(buildFormula('mgkg_dia', { x: '30', max: '' }), '${30*peso/doses_dia}');
    assert.equal(buildFormula('mgkg_dia', { x: '50', max: '1000' }), '${min(50*peso/doses_dia, 1000)}');
    assert.equal(buildFormula('gotas_kg', { x: '1' }), '${piso(arredondar(1*peso, 6))}');
    assert.equal(buildFormula('ml_conc', { x: '15', max: '750', conc: '50' }), '${piso(arredondar(min(15*peso, 750)/50*10, 6))/10}');
    assert.equal(buildFormula('livre', { formula: ' se(anos<12, 5, 10) ' }), '${se(anos<12, 5, 10)}');
});

test('buildFormula: campos inválidos → null', () => {
    assert.equal(buildFormula('mgkg_dose', {}), null);
    assert.equal(buildFormula('mgkg_dose', { x: '0' }), null);
    assert.equal(buildFormula('mgkg_dose', { x: 'abc' }), null);
    assert.equal(buildFormula('ml_conc', { x: '10' }), null);
    assert.equal(buildFormula('livre', { formula: '${peso}' }), null);
    assert.equal(buildFormula('xyz', { x: '1' }), null);
});

test('validateTemplateParams: mensagens', () => {
    assert.deepEqual(validateTemplateParams('mgkg_dose', { x: '10' }), []);
    assert.deepEqual(validateTemplateParams('mgkg_dose', {}), ['Preencha "mg/kg por dose".']);
    assert.deepEqual(validateTemplateParams('mgkg_dose', { x: '10', max: '-1' }), ['"Dose máxima (mg)" deve ser um número maior que zero.']);
    assert.deepEqual(validateTemplateParams('livre', {}), ['Escreva a fórmula.']);
});

test('explainTemplate: memória de cálculo e limite', () => {
    const r = explainTemplate('mgkg_dose', { x: '10', max: '500' }, { peso: 68 });
    assert.equal(r.value, 500);
    assert.equal(r.memory, '10 mg/kg × 68 kg = 680 mg → limite 500 mg');
    assert.equal(explainTemplate('mgkg_dose', { x: '10', max: '500' }, { peso: 20 }).memory, '10 mg/kg × 20 kg = 200 mg');
    assert.equal(explainTemplate('mgkg_dia', { x: '30' }, { peso: 20, doses_dia: 3 }).memory, '30 mg/kg/dia × 20 kg ÷ 3 doses = 200 mg');
    assert.equal(explainTemplate('gotas_kg', { x: '1' }, { peso: 13.4 }).memory, '1 gota/kg × 13,4 kg = 13,4 → 13 gotas (arredondado para baixo)');
    const ml = explainTemplate('ml_conc', { x: '15', conc: '50' }, { peso: 13 });
    assert.equal(ml.value, 3.9);
    assert.equal(ml.memory, '15 mg/kg × 13 kg = 195 mg → 195 mg ÷ 50 mg/mL = 3,9 mL (1 casa decimal, arredondado para baixo)');
});

test('explainTemplate: dados faltando', () => {
    assert.deepEqual(explainTemplate('mgkg_dose', { x: '10' }, {}).missing, ['peso']);
    assert.deepEqual(explainTemplate('mgkg_dia', { x: '30' }, { peso: 20, doses_dia: null }).missing, ['doses_dia']);
    assert.equal(explainTemplate('livre', { formula: 'peso' }, { peso: 20 }).value, null);
});

test('a fórmula gerada dá o mesmo resultado que a memória de cálculo', () => {
    const cases = [
        ['mgkg_dose', { x: '10', max: '500' }, { peso: 68 }],
        ['mgkg_dose', { x: '2,5' }, { peso: 31 }],
        ['mgkg_dia', { x: '50', max: '1000' }, { peso: 22, doses_dia: 2 }],
        ['gotas_kg', { x: '1' }, { peso: 13.4 }],
        ['ml_conc', { x: '15', max: '750', conc: '50' }, { peso: 13 }],
        ['ml_conc', { x: '15', max: '750', conc: '50' }, { peso: 80 }],
        ['gotas_conc', { x: '10', max: '750', mgGota: '13.3' }, { peso: 10 }],
        ['gotas_conc', { x: '10', max: '750', mgGota: '13.3' }, { peso: 90 }],
        ['gotas_conc', { x: '10', max: '1000', mgGota: '25' }, { peso: 10 }],
    ];
    for (const [t, p, ctx] of cases) {
        assert.equal(evalFormula(buildFormula(t, p), ctx), explainTemplate(t, p, ctx).value, `${t} ${JSON.stringify(p)}`);
    }
});

test('usesDosesPerDay e modelos únicos', () => {
    assert.equal(usesDosesPerDay('${30*peso/doses_dia}'), true);
    assert.equal(usesDosesPerDay('${30*peso}'), false);
    assert.equal(new Set(FORMULA_TEMPLATES.map(t => t.value)).size, FORMULA_TEMPLATES.length);
});

test('mL/kg por dose: primeiro modelo, fórmula, limite e arredondamento', () => {
    assert.equal(FORMULA_TEMPLATES[0].value, 'mlkg_dose');
    assert.equal(FORMULA_TEMPLATES[0].unit, 'mL');
    assert.equal(buildFormula('mlkg_dose', { x: '0,5' }), '${piso(arredondar(0.5*peso*10, 6))/10}');
    assert.equal(buildFormula('mlkg_dose', { x: '0,5', max: '15' }), '${piso(arredondar(min(0.5*peso, 15)*10, 6))/10}');
    assert.equal(buildFormula('mlkg_dose', {}), null);
    const r = explainTemplate('mlkg_dose', { x: '0,5' }, { peso: 36.5 });
    assert.equal(r.value, 18.2);
    assert.equal(r.memory, '0,5 mL/kg × 36,5 kg = 18,25 mL → 18,2 mL (1 casa decimal, arredondado para baixo)');
    const lim = explainTemplate('mlkg_dose', { x: '0,5', max: '15' }, { peso: 36.5 });
    assert.equal(lim.value, 15);
    assert.equal(lim.memory, '0,5 mL/kg × 36,5 kg = 18,25 mL → limite 15 mL');
    assert.equal(explainTemplate('mlkg_dose', { x: '1' }, { peso: 20 }).memory, '1 mL/kg × 20 kg = 20 mL');
    assert.deepEqual(explainTemplate('mlkg_dose', { x: '1' }, {}).missing, ['peso']);
});

test('mL/kg: a fórmula gerada dá o mesmo valor que a memória de cálculo', () => {
    for (const [p, ctx] of [[{ x: '0,5' }, { peso: 36.5 }], [{ x: '0,5', max: '15' }, { peso: 36.5 }], [{ x: '2' }, { peso: 7.3 }], [{ x: '1,5', max: '10' }, { peso: 4 }]]) {
        assert.equal(evalFormula(buildFormula('mlkg_dose', p), ctx), explainTemplate('mlkg_dose', p, ctx).value, JSON.stringify([p, ctx]));
    }
});

test('arredonda sempre para baixo, sem errar por ponto flutuante', () => {
    // 0,57 mL/kg × 10 kg = 5,7 mL (em ponto flutuante dá 5,699999…: não pode virar 5,6)
    const p = { x: '0,57' }, ctx = { peso: 10 };
    assert.equal(explainTemplate('mlkg_dose', p, ctx).value, 5.7);
    assert.equal(evalFormula(buildFormula('mlkg_dose', p), ctx), 5.7);
    // 0,25 mL/kg × 3 kg = 0,75 mL → 0,7 mL (nunca 0,8)
    assert.equal(explainTemplate('mlkg_dose', { x: '0,25' }, { peso: 3 }).value, 0.7);
    // gotas: inteiro, para baixo (1,9 gota/kg × 10 kg = 19; 0,9 × 11 = 9,9 → 9)
    assert.equal(explainTemplate('gotas_kg', { x: '1,9' }, { peso: 10 }).value, 19);
    assert.equal(explainTemplate('gotas_kg', { x: '0,9' }, { peso: 11 }).value, 9);
    assert.equal(evalFormula(buildFormula('gotas_kg', { x: '0,9' }), { peso: 11 }), 9);
    // mL por concentração: 7 mg ÷ 2 mg/mL = 3,5 mL; 5 mg ÷ 3 mg/mL = 1,666… → 1,6 mL
    assert.equal(explainTemplate('ml_conc', { x: '1', conc: '3' }, { peso: 5 }).value, 1.6);
});

test('gotas_conc: dose em gotas pelo mg/gota da bula, inteira e para baixo, com limite', () => {
    const p = { x: '10', max: '750', mgGota: '13,3' };
    assert.equal(buildFormula('gotas_conc', p), '${piso(arredondar(min(10*peso, 750)/13.3, 6))}');
    assert.equal(explainTemplate('gotas_conc', p, { peso: 10 }).value, 7);   // 100 mg ÷ 13,3 = 7,5 → 7
    assert.equal(explainTemplate('gotas_conc', p, { peso: 90 }).value, 56);  // limite 750 mg ÷ 13,3 = 56,4 → 56
    assert.equal(buildFormula('gotas_conc', { x: '10' }), null);             // sem mg/gota não calcula
    assert.deepEqual(explainTemplate('gotas_conc', p, {}).missing, ['peso']);
});
