import test from 'node:test';
import assert from 'node:assert/strict';
import { REGRAS_CLINICAS } from '../data/regrasClinicas.js';
import { checkClinicalRules, computeQuantity, bsaMosteller, diluentKind, checkDiluent, checkMaxDose, validateOrder, composeOrderText, orderToItemFields, dosesPerDayFromLabel, num, normalizeClock, suggestClockTimes, frequencyWithTimes, intervalLabel, timesPerDayLabel, recalcItemsForPatient, orderDependsOnPatient } from './hospOrder.js';

const P = { weightKg: 70, heightCm: 170 };

test('num aceita vírgula e milhar', () => {
    assert.equal(num('0,5'), 0.5);
    assert.equal(num('1.000'), 1000);
    assert.equal(num(''), null);
});

test('quantidade: total, por kg, mL/kg, por m²', () => {
    assert.equal(computeQuantity({ mode: 'total', value: '1', unit: 'g' }, P).text, '1 g');
    assert.equal(computeQuantity({ mode: 'kg', value: '15', unit: 'mg' }, P).text, '1050 mg');
    assert.equal(computeQuantity({ mode: 'ml_kg', value: '10' }, P).text, '700 mL');
    const bsa = bsaMosteller(70, 170);
    assert.ok(Math.abs(bsa - 1.8181) < 0.001);
    assert.equal(computeQuantity({ mode: 'm2', value: '100', unit: 'mg' }, P).text, '181,81 mg');
    assert.equal(computeQuantity({ mode: 'kg', value: '15', unit: 'mg' }, {}).ok, false);
    assert.equal(computeQuantity({ mode: 'm2', value: '100', unit: 'mg' }, { weightKg: 70 }).ok, false);
    assert.equal(computeQuantity({ mode: 'total', value: '0', unit: 'g' }, P).ok, false);
});

test('natureza do diluente e regras por via', () => {
    assert.equal(diluentKind('Água para injetáveis'), 'agua_inj');
    assert.equal(diluentKind('Água bidestilada'), 'agua_inj');
    assert.equal(diluentKind('Água potável'), 'agua_potavel');
    assert.equal(diluentKind('SF 0,9%'), 'solucao');
    assert.equal(diluentKind('Soro glicofisiológico'), 'solucao');
    assert.equal(diluentKind('Glicose 5%'), 'solucao');
    assert.equal(diluentKind('Lidocaína 1%'), 'lidocaina');
    assert.equal(checkDiluent('Lidocaína 1%', 'EV')[0].level, 'danger');
    assert.deepEqual(checkDiluent('Lidocaína 1%', 'IM'), []);
    assert.equal(checkDiluent('Água potável', 'EV')[0].level, 'danger');
    assert.deepEqual(checkDiluent('Água potável', 'Sonda'), []);
});

test('dose máxima por dose e por dia', () => {
    const c = computeQuantity({ mode: 'total', value: '2', unit: 'g' }, P);
    assert.equal(checkMaxDose(c, { value: 1, unit: 'g', per: 'dose' }, '8/8h').level, 'danger');
    assert.equal(checkMaxDose(c, { value: 4, unit: 'g', per: 'dose' }, '8/8h'), null);
    assert.equal(checkMaxDose(c, { value: 4, unit: 'g', per: 'dia' }, '8/8h').level, 'danger'); // 6 g/dia
    assert.equal(checkMaxDose(c, { value: 8, unit: 'g', per: 'dia' }, '8/8h'), null);
    assert.equal(checkMaxDose(c, { value: 4, unit: 'g', per: 'dia' }, 'Contínua').level, 'info');
    assert.equal(dosesPerDayFromLabel('6/6h'), 4);
});

const simple = () => ({
    kind: 'simple', components: [{ name: 'Ceftriaxona', qty: { mode: 'total', value: '1', unit: 'g' } }],
    diluent: { name: 'SF 0,9%', volume_ml: '100' }, via: 'EV', frequency: '12/12h', speed: { mode: 'time', value: '30', unit: 'min' }, observation: '',
});

test('validação: volume do diluente obrigatório nas duas lógicas', () => {
    assert.deepEqual(validateOrder(simple(), P).errors, []);
    const s = simple(); s.diluent.volume_ml = '';
    assert.ok(validateOrder(s, P).errors.some((e) => /volume/i.test(e)));
    const m = { ...simple(), kind: 'mix', components: [simple().components[0], { name: 'Gentamicina', qty: { mode: 'kg', value: '5', unit: 'mg' } }] };
    assert.deepEqual(validateOrder(m, P).errors, []);
    m.diluent.volume_ml = '0';
    assert.ok(validateOrder(m, P).errors.some((e) => /volume/i.test(e)));
});

test('solução como medicação: diluente opcional', () => {
    const o = { kind: 'simple', med_is_solution: true, components: [{ name: 'Soro Fisiológico 0,9%', qty: { mode: 'total', value: '500', unit: 'mL' } }], diluent: {}, via: 'EV', frequency: '8/8h' };
    assert.deepEqual(validateOrder(o, P).errors, []);
});

test('frase e campos compatíveis com o item antigo', () => {
    assert.equal(composeOrderText(simple(), P), 'Ceftriaxona 1 g em SF 0,9% 100 mL, EV, 12/12h, em 30 min');
    const m = { ...simple(), kind: 'mix', components: [simple().components[0], { name: 'Gentamicina', qty: { mode: 'kg', value: '5', unit: 'mg' } }] };
    assert.equal(composeOrderText(m, P), 'SF 0,9% 100 mL { Ceftriaxona 1 g, Gentamicina 350 mg (5 mg/kg) }, EV, 12/12h, em 30 min');
    const f = orderToItemFields(m, P);
    assert.equal(f.name, 'Ceftriaxona + Gentamicina');
    assert.equal(f.dose, '1 g + 350 mg');
    assert.equal(f.diluent, 'SF 0,9% 100 mL');
    assert.equal(f.speed, 'em 30 min');
});

import { lookupMaxDose, checkTableMaxDose, maxDoseHint, checkMaxDose as cmd } from './hospOrder.js';
import { DOSE_MAXIMA } from '../data/doseMaxima.js';

test('tabela: linhas bem formadas e com fonte', () => {
    for (const r of DOSE_MAXIMA) {
        assert.ok(r.ativo && r.fonte && r.trecho && r.status === 'a_conferir', r.ativo);
        assert.ok(r.por_dose || r.por_dia || r.por_kg_dia, r.ativo);
        assert.ok(['adulto', 'pediatrico'].includes(r.publico), r.ativo);
    }
});

test('dose máxima converte g ↔ mg', () => {
    const c = computeQuantity({ mode: 'total', value: '1500', unit: 'mg' }, P);
    assert.equal(cmd(c, { value: 1, unit: 'g', per: 'dose' }, '8/8h').level, 'danger');
    assert.equal(cmd(c, { value: 2, unit: 'g', per: 'dose' }, '8/8h'), null);
});

test('tabela: busca por ativo, via e idade', () => {
    assert.equal(lookupMaxDose('Meropenem', 'EV', 40).length, 1);
    assert.equal(lookupMaxDose('Meropenem', 'EV', 40)[0].publico, 'adulto');
    assert.equal(lookupMaxDose('Meropenem', 'EV', 5)[0].publico, 'pediatrico');
    assert.equal(lookupMaxDose('Meropenem', 'EV', null)[0].publico, 'adulto');
    assert.equal(lookupMaxDose('Meropenem', 'VO', 40).length, 0);
    assert.equal(lookupMaxDose('Ceftriaxona', 'EV', 40).length, 1);
    assert.equal(lookupMaxDose('Gentamicina', 'EV', 40).length, 0);
    assert.match(maxDoseHint('Paracetamol', 'VO', 30), /1000 mg\/dose · 4000 mg\/dia/);
});

test('tabela: aviso quando passa do limite diário ou por kg', () => {
    // meropenem 2 g 8/8h = 6 g/dia: no limite, sem aviso; 3 g 8/8h = 9 g/dia: aviso
    const ok = computeQuantity({ mode: 'total', value: '2', unit: 'g' }, P);
    assert.equal(checkTableMaxDose(ok, 'Meropenem', 'EV', { ...P, ageYears: 40 }, '8/8h').length, 0);
    const alto = computeQuantity({ mode: 'total', value: '3', unit: 'g' }, P);
    const w = checkTableMaxDose(alto, 'Meropenem', 'EV', { ...P, ageYears: 40 }, '8/8h');
    assert.equal(w.length, 1);
    assert.match(w[0].message, /9 g\/dia/);
    // criança 20 kg, 50 mg/kg 8/8h = 150 mg/kg/dia > 120
    const kid = { weightKg: 20, ageYears: 5 };
    const dose = computeQuantity({ mode: 'kg', value: '50', unit: 'mg' }, kid);
    assert.match(checkTableMaxDose(dose, 'Meropenem', 'EV', kid, '8/8h')[0].message, /150 mg\/kg\/dia/);
    // paracetamol VO 1,5 g por dose passa de 1000 mg/dose
    const par = computeQuantity({ mode: 'total', value: '1,5', unit: 'g' }, P);
    assert.equal(checkTableMaxDose(par, 'Paracetamol', 'VO', { ...P, ageYears: 30 }, '6/6h').length >= 1, true);
});

const mixOf = (names, extra = {}) => ({
    kind: 'mix', via: 'EV', frequency: '8/8h', diluent: { name: 'Soro Fisiológico 0,9%', volume_ml: '100' },
    components: names.map((n) => ({ name: n, qty: { mode: 'total', value: '1', unit: 'g' } })), ...extra,
});

test('regras clínicas: toda regra tem fonte, trecho e status a_conferir', () => {
    for (const r of REGRAS_CLINICAS) {
        assert.ok(r.fonte && r.trecho && r.mensagem, r.ativo);
        assert.equal(r.status, 'a_conferir');
    }
});

test('regras clínicas: ceftriaxona com aminoglicosídeo ou vancomicina na mesma mistura avisa', () => {
    const w = checkClinicalRules(mixOf(['Ceftriaxona', 'Gentamicina']), P);
    assert.equal(w.length, 1);
    assert.match(w[0], /incompatível com gentamicina/);
    assert.equal(checkClinicalRules(mixOf(['Ceftriaxona', 'Dipirona']), P).length, 0);
});

test('regras clínicas: recém-nascido com ceftriaxona e solução com cálcio', () => {
    const ord = { ...mixOf(['Ceftriaxona']), kind: 'simple', diluent: { name: 'Ringer Lactato', volume_ml: '100' } };
    assert.equal(checkClinicalRules(ord, { ...P, ageYears: 10 / 365 }).length, 1);
    assert.equal(checkClinicalRules(ord, { ...P, ageYears: 2 }).length, 0);
    assert.equal(checkClinicalRules(ord, P).length, 0);
});

test('regras clínicas: cefazolina em idoso acima de 75 anos', () => {
    const base = { ...mixOf(['Cefazolina']), kind: 'simple' };
    const alto = { ...base, components: [{ name: 'Cefazolina', qty: { mode: 'total', value: '1', unit: 'g' } }] };
    assert.equal(checkClinicalRules(alto, { ...P, ageYears: 80 }).length, 1);
    assert.equal(checkClinicalRules(alto, { ...P, ageYears: 60 }).length, 0);
    const ok = { ...base, components: [{ name: 'Cefazolina', qty: { mode: 'total', value: '500', unit: 'mg' } }] };
    assert.equal(checkClinicalRules(ok, { ...P, ageYears: 80 }).length, 0);
});

test('validateOrder inclui os avisos das regras clínicas, sem virar erro', () => {
    const r = validateOrder(mixOf(['Ceftriaxona', 'Vancomicina']), P);
    assert.equal(r.errors.length, 0);
    assert.ok(r.warnings.some((m) => /incompatível com vancomicina/.test(m)));
});

test('padrão de tomada: N vezes ao dia conta como doses por dia e dá horários sugeridos', () => {
    assert.equal(dosesPerDayFromLabel('3x/dia'), 3);
    assert.equal(dosesPerDayFromLabel('2 vezes ao dia'), 2);
    assert.equal(dosesPerDayFromLabel('8/8h'), 3);
    assert.equal(dosesPerDayFromLabel('SOS'), null);
    assert.equal(intervalLabel(6), '6/6h');
    assert.equal(timesPerDayLabel(2), '2x/dia');
    assert.deepEqual(suggestClockTimes('8/8h'), ['00:00', '08:00', '16:00']);
    assert.deepEqual(suggestClockTimes('12/12h', '06:00'), ['06:00', '18:00']);
    assert.deepEqual(suggestClockTimes('Contínua'), []);
});

test('horários: aceita 8, 8h30, 08:00 e 24:00; recusa lixo', () => {
    assert.equal(normalizeClock('8'), '08:00');
    assert.equal(normalizeClock('8h30'), '08:30');
    assert.equal(normalizeClock('24:00'), '00:00');
    assert.equal(normalizeClock('25:00'), null);
    assert.equal(normalizeClock('abc'), null);
});

const baseOrder = () => ({
    kind: 'simple', components: [{ name: 'Dipirona 1 g/2 mL', qty: { mode: 'total', value: '1', unit: 'g' }, meta: {} }], med_is_solution: false,
    diluent: { name: 'SF 0,9%', volume_ml: '100' }, via: 'EV', frequency: '8/8h', speed: { mode: 'time', value: '', unit: 'min' }, observation: '', max_dose: null,
});

test('frase com horários e rediluição', () => {
    const o = { ...baseOrder(), horarios: ['08:00', '16:00', '00:00'], prediluicao: { name: 'Água para injetáveis', volume_ml: '10', take_ml: '5' } };
    const t = composeOrderText(o, P);
    assert.match(t, /Dipirona 1 g\/2 mL 1 g \(reconstituir em 10 mL de Água para injetáveis, usar 5 mL\) em SF 0,9% 100 mL/);
    assert.match(t, /EV, 8\/8h \(às 08:00, 16:00, 00:00\)/);
    assert.equal(frequencyWithTimes(o), '8/8h (às 08:00, 16:00, 00:00)');
    assert.equal(orderToItemFields(o, P).frequency, '8/8h (às 08:00, 16:00, 00:00)');
    assert.equal(validateOrder(o, P).errors.length, 0);
});

test('rediluição e horários: erros e avisos', () => {
    const sem = { ...baseOrder(), prediluicao: { name: '', volume_ml: '10', take_ml: '' } };
    assert.ok(validateOrder(sem, P).errors.some((e) => /Rediluição: informe o líquido/.test(e)));
    const maior = { ...baseOrder(), prediluicao: { name: 'Água para injetáveis', volume_ml: '10', take_ml: '20' } };
    assert.ok(validateOrder(maior, P).errors.some((e) => /maior que o volume preparado/.test(e)));
    const lido = { ...baseOrder(), prediluicao: { name: 'Lidocaína 1%', volume_ml: '10', take_ml: '' } };
    assert.ok(validateOrder(lido, P).errors.some((e) => /Rediluição: Lidocaína só pode/.test(e)));
    const vazio = { ...baseOrder(), prediluicao: { name: '', volume_ml: '', take_ml: '' } };
    assert.equal(validateOrder(vazio, P).errors.length, 0);   // rediluição em branco = não usada
    const hs = { ...baseOrder(), horarios: ['08:00', '16:00'] };
    assert.ok(validateOrder(hs, P).warnings.some((w) => /3 dose\(s\) por dia, mas 2 horário/.test(w)));
    const ruim = { ...baseOrder(), horarios: ['xx'] };
    assert.ok(validateOrder(ruim, P).errors.some((e) => /Horários: use o formato/.test(e)));
});

test('dose máxima diária usa "N vezes ao dia"', () => {
    const w = checkMaxDose({ ok: true, value: 1000, unit: 'mg' }, { value: '2000', unit: 'mg', per: 'dia' }, '3x/dia');
    assert.match(w.message, /Acima da dose máxima diária: 3000 mg\/dia/);
});

test('recalcular pelo novo peso: só mexe em itens por kg/m²; sem peso não altera', () => {
    const mk = (mode, value, unit) => ({ kind: 'simple', components: [{ name: 'Dipirona', qty: { mode, value, unit } }], diluent: { name: 'SF 0,9%', volume_ml: '100' }, via: 'EV', frequency: '6/6h' });
    const porKg = { category: 'x', schedule: ['a'], ...orderToItemFields(mk('kg', '15', 'mg'), { weightKg: 20 }) };
    const total = { category: 'x', ...orderToItemFields(mk('total', '1', 'g'), { weightKg: 20 }) };
    const livre = { category: 'x', name: 'Dieta', dose: '1 pote' };
    assert.equal(porKg.dose, '300 mg');
    assert.equal(orderDependsOnPatient(porKg.order), true);
    assert.equal(orderDependsOnPatient(total.order), false);

    const r = recalcItemsForPatient([porKg, total, livre], { weightKg: 25 });
    assert.equal(r.items[0].dose, '375 mg');
    assert.deepEqual(r.items[0].schedule, ['a']);
    assert.equal(r.items[0].order.components[0].qty.value, '15');
    assert.deepEqual(r.changes, [{ name: 'Dipirona', before: '300 mg', after: '375 mg' }]);
    assert.equal(r.items[1], total);
    assert.equal(r.items[2], livre);

    const igual = recalcItemsForPatient([porKg], { weightKg: 20 });
    assert.equal(igual.changes.length, 0);
    assert.equal(igual.unchanged, 1);

    const semPeso = recalcItemsForPatient([porKg], {});
    assert.equal(semPeso.items[0], porKg);
    assert.equal(semPeso.skipped.length, 1);
});
