// Rodar com: node --test public/src/utils/posology.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePosology as norm, validatePosology as val, composePosology as comp, suggestTotal as total, parseFrequencyInput as pf, parseDurationInput as pd, FREQUENCY_CHIPS, DURATION_CHIPS, DOSE_CHIPS, SPACED_FREQUENCY_CHIPS, parseWeekdays, WEEKDAYS, normalizeOrder, CONDITIONS, TIMINGS, TIMES_CHIPS, TIMES_PERIODS, ROUTES } from './posology.js';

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

test('frequência espaçada: texto (a cada N dias e N vezes por semana)', () => {
    assert.equal(comp(P({ dose: { qty: '1', unit: 'comprimido' }, route: 'oral', frequency: { kind: 'days', value: '3' }, duration: { unit: 'dias', value: '30' } })),
        'Tomar 1 comprimido por via oral, a cada 3 dias, por 30 dias.');
    assert.equal(comp(P({ dose: { qty: '1', unit: 'comprimido' }, route: 'oral', frequency: { kind: 'weekly', value: '1' }, duration: { unit: 'semanas', value: '4' } })),
        'Tomar 1 comprimido por via oral, 1 vez por semana, por 4 semanas.');
    assert.equal(comp(P({ dose: { qty: '1', unit: 'comprimido' }, frequency: { kind: 'weekly', value: '3' }, duration: { unit: 'continuo' } })),
        'Tomar 1 comprimido, 3 vezes por semana, uso contínuo.');
});

test('frequência espaçada: validação', () => {
    const f = (kind, value) => val(P({ dose: { qty: '1', unit: 'mg' }, frequency: { kind, value } })).length;
    assert.equal(f('days', '3'), 0); assert.equal(f('days', '1'), 1); assert.equal(f('days', '61'), 1); assert.equal(f('days', '2,5'), 1);
    assert.equal(f('weekly', '1'), 0); assert.equal(f('weekly', '7'), 0); assert.equal(f('weekly', '8'), 1); assert.equal(f('weekly', '0'), 1);
});

test('frequência espaçada: total sugerido', () => {
    const t = (kind, value, du, dv, qty = '1') => total(P({ dose: { qty, unit: 'comprimido' }, frequency: { kind, value }, duration: { unit: du, value: dv } }));
    assert.deepEqual(t('days', '3', 'dias', '30'), { qty: '10', unit: 'comprimido' });   // dias 0,3,...,27
    assert.deepEqual(t('days', '3', 'dias', '7'), { qty: '3', unit: 'comprimido' });     // dias 0, 3, 6
    assert.deepEqual(t('days', '2', 'semanas', '2'), { qty: '7', unit: 'comprimido' });  // 14 dias a cada 2
    assert.deepEqual(t('weekly', '1', 'semanas', '4'), { qty: '4', unit: 'comprimido' });
    assert.deepEqual(t('weekly', '3', 'semanas', '2'), { qty: '6', unit: 'comprimido' });
    assert.deepEqual(t('weekly', '3', 'dias', '10'), { qty: '5', unit: 'comprimido' });  // 10×3/7 = 4,3 → 5
    assert.deepEqual(t('weekly', '2', 'meses', '1', '2'), { qty: '18', unit: 'comprimido' }); // 30 dias: 2×30/7 = 8,57 → ×2 = 17,14 → 18
    assert.equal(t('weekly', '1', 'continuo', ''), null);
});

test('parseFrequencyInput: dias e semana', () => {
    assert.deepEqual(pf('3d'), { kind: 'days', value: '3' });
    assert.deepEqual(pf('3 dias'), { kind: 'days', value: '3' });
    assert.deepEqual(pf('1d'), { kind: 'daily', value: '1' });
    assert.deepEqual(pf('2x/sem'), { kind: 'weekly', value: '2' });
    assert.deepEqual(pf('3x semana'), { kind: 'weekly', value: '3' });
    assert.deepEqual(pf('2xsem'), { kind: 'weekly', value: '2' });
    assert.deepEqual(pf('Semanal'), { kind: 'weekly', value: '1' });
    for (const bad of ['61d', '0d', '8x/sem', '0x/sem', 'sem', '3 semanas']) assert.equal(pf(bad), null, bad);
    // não confunde com as formas antigas
    assert.deepEqual(pf('3x'), { kind: 'daily', value: '3' });
    assert.deepEqual(pf('8'), { kind: 'interval', value: '8' });
});

test('botões de frequência espaçada são válidos', () => {
    for (const c of SPACED_FREQUENCY_CHIPS) assert.equal(val(P({ dose: { qty: '1', unit: 'mg' }, frequency: { kind: c.kind, value: String(c.value) } })).length, 0, c.label);
});

test('dias da semana: texto', () => {
    const t = (v, extra = {}) => comp(P({ dose: { qty: '1', unit: 'comprimido' }, route: 'oral', frequency: { kind: 'weekdays', value: v }, ...extra }));
    assert.equal(t('1,3,5'), 'Tomar 1 comprimido por via oral, às segundas, quartas e sextas.');
    assert.equal(t('2,4'), 'Tomar 1 comprimido por via oral, às terças e quintas.');
    assert.equal(t('6'), 'Tomar 1 comprimido por via oral, aos sábados.');
    assert.equal(t('6,7'), 'Tomar 1 comprimido por via oral, aos sábados e domingos.');
    assert.equal(t('1,6,7'), 'Tomar 1 comprimido por via oral, às segundas e aos sábados e domingos.');
    assert.equal(t('1,2,3,4,5'), 'Tomar 1 comprimido por via oral, de segunda a sexta.');
    assert.equal(t('1,2,3,4,5,6,7'), 'Tomar 1 comprimido por via oral, todos os dias.');
    assert.equal(t('5,1,3,1'), 'Tomar 1 comprimido por via oral, às segundas, quartas e sextas.');
    assert.equal(t('3', { duration: { unit: 'semanas', value: '4' } }), 'Tomar 1 comprimido por via oral, às quartas, por 4 semanas.');
});

test('dias da semana: parseWeekdays e validação', () => {
    assert.deepEqual(parseWeekdays('3,1,5'), [1, 3, 5]);
    for (const bad of ['', '0', '8', '1,x', '1.5', null, '1,2,3,4,5,6,7,1,2']) assert.equal(parseWeekdays(bad), null, String(bad));
    const f = (v) => val(P({ dose: { qty: '1', unit: 'mg' }, frequency: { kind: 'weekdays', value: v } })).length;
    assert.equal(f('1,3,5'), 0); assert.equal(f(''), 1); assert.equal(f('9'), 1);
    assert.equal(WEEKDAYS.length, 7);
});

test('dias da semana: total sugerido', () => {
    const t = (v, du, dv) => total(P({ dose: { qty: '1', unit: 'comprimido' }, frequency: { kind: 'weekdays', value: v }, duration: { unit: du, value: dv } }));
    assert.deepEqual(t('1,3,5', 'semanas', '4'), { qty: '12', unit: 'comprimido' });
    assert.deepEqual(t('2', 'semanas', '8'), { qty: '8', unit: 'comprimido' });
    assert.deepEqual(t('1,3,5', 'dias', '10'), { qty: '5', unit: 'comprimido' }); // 3×10/7 = 4,3 → 5
    assert.equal(t('1,3,5', 'continuo', ''), null);
});

test('parseFrequencyInput: dias da semana por extenso', () => {
    assert.deepEqual(pf('seg qua sex'), { kind: 'weekdays', value: '1,3,5' });
    assert.deepEqual(pf('Segunda, Quarta e Sexta'), { kind: 'weekdays', value: '1,3,5' });
    assert.deepEqual(pf('terça e quinta'), { kind: 'weekdays', value: '2,4' });
    assert.deepEqual(pf('terça-feira, quinta-feira'), { kind: 'weekdays', value: '2,4' });
    assert.deepEqual(pf('sab/dom'), { kind: 'weekdays', value: '6,7' });
    assert.deepEqual(pf('sex seg'), { kind: 'weekdays', value: '1,5' });
    assert.deepEqual(pf('domingo'), { kind: 'weekdays', value: '7' });
    for (const bad of ['seg xyz', 'segunda3', 'foo', 'semana']) assert.equal(pf(bad), null, bad);
    assert.deepEqual(pf('semanal'), { kind: 'weekly', value: '1' }); // continua valendo
});

// ── Blocos extras e ordem (caixa de blocos) ────────────────────────────────

const BASE = { dose: { qty: '1', unit: 'comprimido' }, route: 'oral', frequency: { kind: 'interval', value: '8' }, duration: { unit: 'dias', value: '7' } };

test('itens antigos (sem order/extras): mesma estrutura e mesmo texto', () => {
    const p = P(BASE);
    assert.deepEqual(Object.keys(p), ['dose', 'route', 'frequency', 'duration']);
    assert.equal(comp(p), 'Tomar 1 comprimido por via oral, de 8/8 horas, por 7 dias.');
});

test('condição, momento e observações entram na frase', () => {
    const p = P({ ...BASE, timing: 'jejum', condition: 'dor', notes: [' não ingerir com leite ', ''] });
    assert.deepEqual(p.notes, ['não ingerir com leite']);
    assert.equal(comp(p), 'Tomar 1 comprimido por via oral, de 8/8 horas, em jejum, por 7 dias, se dor. Não ingerir com leite.');
});

test('texto livre em condição/momento é usado como escrito', () => {
    const p = P({ dose: { qty: '1', unit: 'comprimido' }, condition: 'se crise de enxaqueca', timing: 'com bastante água' });
    assert.equal(comp(p), 'Tomar 1 comprimido, com bastante água, se crise de enxaqueca.');
});

test('"se necessário" some quando há condição', () => {
    const p = P({ dose: { qty: '1', unit: 'comprimido' }, frequency: { kind: 'prn' }, condition: 'febre' });
    assert.equal(comp(p), 'Tomar 1 comprimido, se febre.');
    assert.equal(comp(P({ dose: { qty: '1', unit: 'comprimido' }, frequency: { kind: 'prn' } })), 'Tomar 1 comprimido, se necessário.');
});

test('order muda a ordem da frase; dose sempre primeiro', () => {
    const p = P({ ...BASE, condition: 'dor', order: ['condition', 'frequency', 'dose', 'route', 'duration'] });
    assert.deepEqual(p.order, ['dose', 'condition', 'frequency', 'route', 'duration']);
    assert.equal(comp(p), 'Tomar 1 comprimido, se dor, de 8/8 horas, por via oral, por 7 dias.');
});

test('order igual ao padrão não é gravado', () => {
    const p = P({ ...BASE, order: ['dose', 'route', 'frequency', 'duration'] });
    assert.equal(p.order, undefined);
});

test('normalizeOrder: ignora blocos ausentes/repetidos e completa os esquecidos', () => {
    const p = P({ ...BASE, notes: ['a', 'b'] });
    assert.deepEqual(normalizeOrder(['note:1', 'xyz', 'duration', 'duration', 'timing'], p),
        ['dose', 'note:1', 'duration', 'route', 'frequency', 'note:0']);
    assert.deepEqual(normalizeOrder(null, p), ['dose', 'route', 'frequency', 'duration', 'note:0', 'note:1']);
});

test('observações seguem a ordem relativa e não duplicam ponto final', () => {
    const p = P({ dose: { qty: '2', unit: 'gota' }, notes: ['agitar antes de usar.', 'guardar na geladeira'], order: ['dose', 'note:1', 'note:0'] });
    assert.equal(comp(p), 'Usar 2 gotas. Guardar na geladeira. Agitar antes de usar.');
});

test('formula_meta é mantido na dose', () => {
    const p = P({ dose: { qty: '${min(10*peso, 500)}', unit: 'mg', formula_meta: { template: 'mgkg_dose', params: { x: 10, max: 500 } } } });
    assert.deepEqual(p.dose.formula_meta, { template: 'mgkg_dose', params: { x: 10, max: 500 } });
    assert.equal(P({ dose: { qty: '1', unit: 'mg', formula_meta: {} } }).dose.formula_meta, undefined);
});

test('validação dos textos livres', () => {
    assert.deepEqual(val(P({ ...BASE, condition: 'dor', notes: ['ok'] })), []);
    assert.equal(val(P({ ...BASE, condition: 'x'.repeat(81) })).length, 1);
    assert.equal(val(P({ ...BASE, timing: 'x'.repeat(81) })).length, 1);
    assert.equal(val(P({ ...BASE, notes: ['x'.repeat(201)] })).length, 1);
});

test('só blocos extras (sem dose) ainda é estrutura, mas não gera texto', () => {
    const p = P({ condition: 'dor' });
    assert.deepEqual(p, { dose: null, route: null, frequency: null, duration: null, condition: 'dor' });
    assert.equal(comp(p), '');
});

test('CONDITIONS e TIMINGS têm valores únicos', () => {
    for (const list of [CONDITIONS, TIMINGS]) assert.equal(new Set(list.map(x => x.value)).size, list.length);
});

// ── Observações na posição do bloco (note_modes) ───────────────────────────

const IV = { dose: { qty: '12,8', unit: 'mL' }, route: 'intravenosa', frequency: { kind: 'interval', value: '24' }, duration: { unit: 'dias', value: '7' } };

test('observação inline que começa com + cola na parte anterior (logo após a dose)', () => {
    const p = P({ ...IV, notes: ['+ 10ml AD', 'ao deitar'], note_modes: ['inline', 'sentence'], order: ['dose', 'note:0', 'frequency', 'route', 'duration', 'note:1'] });
    assert.equal(comp(p), 'Administrar 12,8 mL + 10ml AD, de 24/24 horas, por via intravenosa, por 7 dias. Ao deitar.');
});

test('observação inline sem + entra depois de vírgula, na posição do bloco', () => {
    const mid = P({ ...IV, notes: ['ao deitar'], note_modes: ['inline'], order: ['dose', 'route', 'frequency', 'note:0', 'duration'] });
    assert.equal(comp(mid), 'Administrar 12,8 mL por via intravenosa, de 24/24 horas, ao deitar, por 7 dias.');
    const end = P({ ...IV, notes: ['ao deitar'], note_modes: ['inline'] });
    assert.equal(comp(end), 'Administrar 12,8 mL por via intravenosa, de 24/24 horas, por 7 dias, ao deitar.');
});

test('mover a observação inline muda o texto; o modo "frase separada" ignora a posição', () => {
    const base = { ...IV, notes: ['agitar antes'] };
    const sentenceFirst = P({ ...base, note_modes: ['sentence'], order: ['dose', 'note:0', 'route', 'frequency', 'duration'] });
    assert.equal(comp(sentenceFirst), 'Administrar 12,8 mL por via intravenosa, de 24/24 horas, por 7 dias. Agitar antes.');
    const inlineFirst = P({ ...base, note_modes: ['inline'], order: ['dose', 'note:0', 'route', 'frequency', 'duration'] });
    assert.equal(comp(inlineFirst), 'Administrar 12,8 mL, agitar antes, por via intravenosa, de 24/24 horas, por 7 dias.');
});

test('itens antigos (sem note_modes) mantêm observação como frase separada, e note_modes não é gravado', () => {
    const p = P({ ...IV, notes: ['ao deitar'] });
    assert.equal(p.note_modes, undefined);
    assert.equal(comp(p), 'Administrar 12,8 mL por via intravenosa, de 24/24 horas, por 7 dias. Ao deitar.');
    assert.equal(P({ ...IV, notes: ['a'], note_modes: ['sentence'] }).note_modes, undefined);
});

test('note_modes acompanha as observações que sobram depois de limpar as vazias', () => {
    const p = P({ ...IV, notes: ['', 'b', '  ', 'c'], note_modes: ['inline', 'sentence', 'inline', 'inline'] });
    assert.deepEqual(p.notes, ['b', 'c']);
    assert.deepEqual(p.note_modes, ['sentence', 'inline']);
});

// ── "N vezes ao dia / por semana / ao mês" ─────────────────────────────────

const F = (kind, value) => P({ dose: { qty: '1', unit: 'comprimido' }, frequency: { kind, value }, duration: { unit: 'dias', value: '30' } });

test('N vezes: texto para dia, semana e mês', () => {
    assert.equal(comp(F('daily', '1')), 'Tomar 1 comprimido, 1 vez ao dia, por 30 dias.');
    assert.equal(comp(F('daily', '4')), 'Tomar 1 comprimido, 4 vezes ao dia, por 30 dias.');
    assert.equal(comp(F('weekly', '5')), 'Tomar 1 comprimido, 5 vezes por semana, por 30 dias.');
    assert.equal(comp(F('monthly', '1')), 'Tomar 1 comprimido, 1 vez ao mês, por 30 dias.');
    assert.equal(comp(F('monthly', '3')), 'Tomar 1 comprimido, 3 vezes ao mês, por 30 dias.');
});

test('N vezes ao mês: limites e total (mês = 30 dias)', () => {
    assert.deepEqual(val(F('monthly', '31')), []);
    assert.equal(val(F('monthly', '0')).length, 1);
    assert.equal(val(F('monthly', '32')).length, 1);
    assert.equal(val(F('monthly', '1,5')).length, 1);
    assert.equal(val(F('weekly', '8')).length, 1);
    assert.deepEqual(total(F('monthly', '2')), { qty: '2', unit: 'comprimido' });                 // 2 por mês, 30 dias
    assert.deepEqual(total(P({ dose: { qty: '1', unit: 'comprimido' }, frequency: { kind: 'monthly', value: '3' }, duration: { unit: 'meses', value: '3' } })), { qty: '9', unit: 'comprimido' });
    assert.deepEqual(total(P({ dose: { qty: '1', unit: 'comprimido' }, frequency: { kind: 'monthly', value: '1' }, duration: { unit: 'dias', value: '10' } })), { qty: '1', unit: 'comprimido' });   // 10/30 → arredonda para cima
});

test('N vezes: caixa "outro" aceita mês', () => {
    assert.deepEqual(pf('2x/mes'), { kind: 'monthly', value: '2' });
    assert.deepEqual(pf('3 x mês'), { kind: 'monthly', value: '3' });
    assert.deepEqual(pf('mensal'), { kind: 'monthly', value: '1' });
    assert.equal(pf('32x/mes'), null);
    assert.equal(pf('0x/mes'), null);
});

test('TIMES_CHIPS e TIMES_PERIODS: 1 a 5 e tipos de frequência válidos', () => {
    assert.deepEqual(TIMES_CHIPS, [1, 2, 3, 4, 5]);
    assert.deepEqual(TIMES_PERIODS.map(p => p.value), ['daily', 'weekly', 'monthly']);
    for (const p of TIMES_PERIODS) for (const n of TIMES_CHIPS) assert.deepEqual(val(F(p.value, String(n))), []);
});

// ── Mais vias e via "Outra" (texto livre) ──────────────────────────────────

test('novas vias: sondas e inalatória oral/nasal', () => {
    const c = (route, unit = 'mL', qty = '5') => comp(P({ dose: { qty, unit }, route, frequency: { kind: 'interval', value: '8' }, duration: { unit: 'dias', value: '7' } }));
    assert.equal(c('sonda_nasogastrica'), 'Administrar 5 mL por sonda nasogástrica, de 8/8 horas, por 7 dias.');
    assert.equal(c('sonda_nasoenterica'), 'Administrar 5 mL por sonda nasoentérica, de 8/8 horas, por 7 dias.');
    assert.equal(c('inalatoria_oral', 'jato', '2'), 'Inalar 2 jatos por via inalatória oral, de 8/8 horas, por 7 dias.');
    assert.equal(c('inalatoria_nasal', 'jato', '2'), 'Inalar 2 jatos por via inalatória nasal, de 8/8 horas, por 7 dias.');
    assert.equal(c('retal', 'supositório', '1'), 'Inserir 1 supositório por via retal, de 8/8 horas, por 7 dias.');
    for (const v of ['sonda_nasogastrica', 'sonda_nasoenterica', 'inalatoria_oral', 'inalatoria_nasal', 'retal']) assert.ok(ROUTES.some(r => r.value === v), v);
});

test('via "Outra": o texto digitado entra exatamente como escrito', () => {
    const p = P({ dose: { qty: '10', unit: 'mL' }, route: 'por gastrostomia', frequency: { kind: 'daily', value: '2' } });
    assert.equal(comp(p), 'Usar 10 mL por gastrostomia, 2 vezes ao dia.');
    assert.deepEqual(val(p), []);
    assert.equal(comp(P({ dose: { qty: '1', unit: 'comprimido' }, route: 'via intravítrea' })), 'Tomar 1 comprimido via intravítrea.');
    assert.equal(val(P({ dose: { qty: '1', unit: 'mL' }, route: 'x'.repeat(81) })).length, 1);
    assert.deepEqual(val(P({ dose: { qty: '1', unit: 'mL' }, route: 'x'.repeat(80) })), []);
});

test('durações rápidas incluem 30 e 60 dias', () => {
    assert.ok(DURATION_CHIPS.includes(30) && DURATION_CHIPS.includes(60));
    assert.deepEqual(pd('60'), { value: '60', unit: 'dias' });
});

import { qtyTexto, composePosology as _compose } from './posology.js';
test('travas de segurança da quantidade (zero à esquerda, sem zero à direita)', async () => {
    const assert = (await import('node:assert/strict')).default;
    assert.equal(qtyTexto('.5'), '0,5');
    assert.equal(qtyTexto('5.0'), '5');
    assert.equal(qtyTexto('0,50'), '0,5');
    assert.equal(qtyTexto('0.25'), '0,25');
    assert.equal(qtyTexto('10'), '10');
    assert.equal(qtyTexto('${peso}'), '${peso}');
    assert.match(_compose({ dose: { qty: '.5', unit: 'mL' }, route: 'oral' }), /^Tomar 0,5 mL|^Usar 0,5 mL/);
});
