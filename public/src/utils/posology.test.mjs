// Rodar com: node --test public/src/utils/posology.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePosology as norm, validatePosology as val, composePosology as comp, suggestTotal as total, parseFrequencyInput as pf, parseDurationInput as pd, FREQUENCY_CHIPS, DURATION_CHIPS, DOSE_CHIPS } from './posology.js';

const P = (o) => norm(o);

test('normalizePosology: vazio vira null; limpa campos', () => {
    assert.equal(norm({}), null);
    assert.equal(norm({ dose: { qty: ' ', unit: '' } }), null);
    const p = P({ dose: { qty: ' 1 ', unit: 'comprimido' }, route: 'oral', frequency: { kind: 'interval', value: '8' }, duration: { unit: 'dias', value: '7' } });
    assert.deepEqual(p, { dose: { qty: '1', unit: 'comprimido' }, route: 'oral', frequency: { kind: 'interval', value: '8' }, duration: { value: '7', unit: 'dias' } });
});

test('composePosology: texto completo e variações', () => {
    assert.equal(comp(P({ dose: { qty: '1', unit: 'comprimido' }, route: 'oral', frequency: { kind: 'interval', value: '8' }, duration: { unit: 'dias', value: '7' } })),
        'Tomar 1 comprimido por via oral, de 8/8 horas, por 7 dias.');
    assert.equal(comp(P({ dose: { qty: '2', unit: 'cápsula' }, frequency: { kind: 'daily', value: '2' }, duration: { unit: 'semanas', value: '1' } })),
        'Tomar 2 cápsulas, 2 vezes ao dia, por 1 semana.');
    assert.equal(comp(P({ dose: { qty: '10', unit: 'mL' }, route: 'oral', frequency: { kind: 'daily', value: '1' }, duration: { unit: 'continuo' } })),
        'Tomar 10 mL por via oral, 1 vez ao dia, uso contínuo.');
    assert.equal(comp(P({ dose: { qty: '1', unit: 'ampola' }, route: 'intramuscular', frequency: { kind: 'once' } })),
        'Aplicar 1 ampola por via intramuscular, em dose única.');
    assert.equal(comp(P({ dose: { qty: '1', unit: 'comprimido' }, route: 'sublingual', frequency: { kind: 'prn' } })),
        'Tomar 1 comprimido por via sublingual, se necessário.');
    assert.equal(comp(P({ dose: { qty: '1,5', unit: 'comprimido' } })), 'Tomar 1,5 comprimidos.');
    assert.equal(comp(P({ dose: { qty: '3', unit: 'gota' }, route: 'oftalmica' })), 'Instilar 3 gotas por via oftálmica.');
});

test('composePosology: sem dose não gera texto; fórmula usa plural', () => {
    assert.equal(comp(P({ route: 'oral' })), '');
    assert.equal(comp(null), '');
    assert.equal(comp(P({ dose: { qty: '${teto(peso)}', unit: 'gota' }, route: 'oral', frequency: { kind: 'interval', value: '6' } })),
        'Tomar ${teto(peso)} gotas por via oral, de 6/6 horas.');
});

test('validatePosology', () => {
    assert.deepEqual(val(null), []);
    assert.equal(val(P({ dose: { qty: '0', unit: 'comprimido' } })).length, 1);
    assert.equal(val(P({ dose: { qty: 'abc', unit: 'comprimido' } })).length, 1);
    assert.equal(val(P({ dose: { qty: '1', unit: '' } })).length, 1);
    assert.equal(val(P({ dose: { qty: '', unit: 'mg' } })).length, 1);
    assert.equal(val(P({ dose: { qty: '1', unit: 'mg' }, frequency: { kind: 'interval', value: '0' } })).length, 1);
    assert.equal(val(P({ dose: { qty: '1', unit: 'mg' }, frequency: { kind: 'interval', value: '7,5' } })).length, 1);
    assert.equal(val(P({ dose: { qty: '1', unit: 'mg' }, frequency: { kind: 'daily', value: '25' } })).length, 1);
    assert.equal(val(P({ dose: { qty: '1', unit: 'mg' }, duration: { unit: 'dias', value: '-3' } })).length, 1);
    assert.deepEqual(val(P({ dose: { qty: '${peso}', unit: 'mg' }, frequency: { kind: 'prn' }, duration: { unit: 'continuo' } })), []);
});

test('suggestTotal: quantidade × doses/dia × dias', () => {
    assert.deepEqual(total(P({ dose: { qty: '1', unit: 'comprimido' }, frequency: { kind: 'interval', value: '8' }, duration: { unit: 'dias', value: '7' } })), { qty: '21', unit: 'comprimido' });
    assert.deepEqual(total(P({ dose: { qty: '2', unit: 'cápsula' }, frequency: { kind: 'daily', value: '2' }, duration: { unit: 'semanas', value: '1' } })), { qty: '28', unit: 'cápsula' });
    assert.deepEqual(total(P({ dose: { qty: '1,5', unit: 'comprimido' }, frequency: { kind: 'daily', value: '1' }, duration: { unit: 'dias', value: '3' } })), { qty: '5', unit: 'comprimido' });
    assert.deepEqual(total(P({ dose: { qty: '1', unit: 'ampola' }, frequency: { kind: 'once' } })), { qty: '1', unit: 'ampola' });
    assert.deepEqual(total(P({ dose: { qty: '1', unit: 'comprimido' }, frequency: { kind: 'interval', value: '5' }, duration: { unit: 'dias', value: '1' } })), { qty: '5', unit: 'comprimido' });
});

test('suggestTotal: sem sugestão quando não dá para calcular', () => {
    assert.equal(total(P({ dose: { qty: '5', unit: 'mL' }, frequency: { kind: 'daily', value: '2' }, duration: { unit: 'dias', value: '5' } })), null);
    assert.equal(total(P({ dose: { qty: '1', unit: 'comprimido' }, frequency: { kind: 'daily', value: '1' }, duration: { unit: 'continuo' } })), null);
    assert.equal(total(P({ dose: { qty: '1', unit: 'comprimido' }, frequency: { kind: 'prn' }, duration: { unit: 'dias', value: '3' } })), null);
    assert.equal(total(P({ dose: { qty: '${peso}', unit: 'comprimido' }, frequency: { kind: 'daily', value: '1' }, duration: { unit: 'dias', value: '3' } })), null);
    assert.equal(total(P({ dose: { qty: '0', unit: 'comprimido' }, frequency: { kind: 'daily', value: '1' }, duration: { unit: 'dias', value: '3' } })), null);
    assert.equal(total(null), null);
});

test('parseFrequencyInput: horas e vezes ao dia', () => {
    assert.deepEqual(pf('5'), { kind: 'interval', value: '5' });
    assert.deepEqual(pf(' 5h '), { kind: 'interval', value: '5' });
    assert.deepEqual(pf('8/8'), { kind: 'interval', value: '8' });
    assert.deepEqual(pf('72'), { kind: 'interval', value: '72' });
    assert.deepEqual(pf('3x'), { kind: 'daily', value: '3' });
    assert.deepEqual(pf('3 x'), { kind: 'daily', value: '3' });
    assert.deepEqual(pf('2X/dia'), { kind: 'daily', value: '2' });
});

test('parseFrequencyInput: inválidos e fora dos limites', () => {
    for (const bad of ['', '  ', 'abc', '0', '73', '25x', '0x', '7,5', '8/6', '-3', null, undefined]) assert.equal(pf(bad), null, String(bad));
});

test('parseDurationInput: dias, semanas e meses', () => {
    assert.deepEqual(pd('21'), { value: '21', unit: 'dias' });
    assert.deepEqual(pd('15d'), { value: '15', unit: 'dias' });
    assert.deepEqual(pd('2s'), { value: '2', unit: 'semanas' });
    assert.deepEqual(pd('2 sem'), { value: '2', unit: 'semanas' });
    assert.deepEqual(pd('1m'), { value: '1', unit: 'meses' });
    assert.deepEqual(pd('1 mês'), { value: '1', unit: 'meses' });
    assert.deepEqual(pd('3 meses'), { value: '3', unit: 'meses' });
});

test('parseDurationInput: inválidos', () => {
    for (const bad of ['', 'abc', '0', '3651', '1,5', '2h', '-1', null]) assert.equal(pd(bad), null, String(bad));
});

test('botões: valores usados nos atalhos são válidos para o parser/validador', () => {
    for (const h of FREQUENCY_CHIPS) assert.deepEqual(pf(String(h)), { kind: 'interval', value: String(h) });
    for (const d of DURATION_CHIPS) assert.deepEqual(pd(String(d)), { value: String(d), unit: 'dias' });
    for (const c of DOSE_CHIPS) assert.equal(val(P({ dose: { qty: c.value, unit: 'mg' } })).length, 0);
});
