// Rodar com: node --test public/src/utils/totalCalc.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTotal, parsePackVolume } from './totalCalc.js';
import { normalizePosology as P } from './posology.js';
import { buildMedDisplay } from './medDisplay.js';

const pos = (dose, frequency, duration) => P({ dose, frequency, duration });

test('parsePackVolume: unit_volume, apresentação, litro e decimal pt-BR', () => {
    assert.deepEqual(parsePackVolume({ volume: '120 mL' }), { value: 120, unit: 'mL' });
    assert.deepEqual(parsePackVolume({ volume: '', presentation: 'Pomada Oftálmica, Bisnaga 3,5 g' }), { value: 3.5, unit: 'g' });
    assert.deepEqual(parsePackVolume({ presentation: 'Xarope, Frasco 0,1 L' }), { value: 100, unit: 'mL' });
    assert.deepEqual(parsePackVolume({ volume: '10 un', presentation: 'Comprimido' }), null);
    assert.equal(parsePackVolume(null), null);
});

test('unidades contáveis: dose × doses, arredondado para cima', () => {
    const r = computeTotal({ posology: pos({ qty: '1', unit: 'comprimido' }, { kind: 'interval', value: '8' }, { unit: 'dias', value: '7' }), doseValue: 1 });
    assert.equal(r.ok, true);
    assert.deepEqual([r.qty, r.unit], [21, 'comprimido']);
    assert.equal(r.memory, '1 comprimido × 21 doses = 21 comprimidos');
    const half = computeTotal({ posology: pos({ qty: '0,5', unit: 'comprimido' }, { kind: 'daily', value: '1' }, { unit: 'dias', value: '3' }), doseValue: 0.5 });
    assert.deepEqual([half.qty, half.unit], [2, 'comprimido']);
    assert.match(half.memory, /1,5 comprimidos → 2 comprimidos \(arredondado para cima\)/);
});

test('mL com o volume da embalagem: converte em frascos', () => {
    const display = buildMedDisplay({ name: 'Amoxicilina', trade_name: 'Amoxil', concentration: '250 mg/5 mL', form: 'Pó para Suspensão Oral', unit_volume: '150 mL', packaging_expanded: ['Caixa', 'Frasco'] });
    const r = computeTotal({ posology: pos({ qty: '5', unit: 'mL' }, { kind: 'interval', value: '8' }, { unit: 'dias', value: '7' }), doseValue: 5, display });
    assert.deepEqual([r.ok, r.qty, r.unit], [true, 1, 'frasco']);
    assert.equal(r.memory, '5 mL × 21 doses = 105 mL ÷ 150 mL por frasco = 0,7 → 1 frasco (arredondado para cima)');
    assert.deepEqual(r.vars, { dose: 5, doses_dia: 3, dias: 7, doses_total: 21, volume_embalagem: 150 });
    const two = computeTotal({ posology: pos({ qty: '10', unit: 'mL' }, { kind: 'interval', value: '6' }, { unit: 'dias', value: '10' }), doseValue: 10, display });
    assert.deepEqual([two.qty, two.unit], [3, 'frasco']);
});

test('pomada em g com a bisnaga conhecida', () => {
    const display = buildMedDisplay({ name: 'Tobramicina', trade_name: 'Tobradex', form: 'Pomada', presentation: 'Pomada Oftálmica, Bisnaga 3,5 g', packaging_expanded: ['Caixa', 'Bisnaga'] });
    const r = computeTotal({ posology: pos({ qty: '0,5', unit: 'g' }, { kind: 'interval', value: '12' }, { unit: 'dias', value: '7' }), doseValue: 0.5, display });
    assert.deepEqual([r.qty, r.unit], [2, 'bisnaga']);   // 7 g ÷ 3,5 g = 2
    assert.match(r.memory, /7 g ÷ 3,5 g por bisnaga = 2 → 2 bisnagas/);
});

test('mL sem volume da embalagem: volume total, com aviso', () => {
    const r = computeTotal({ posology: pos({ qty: '5', unit: 'mL' }, { kind: 'daily', value: '3' }, { unit: 'dias', value: '5' }), doseValue: 5, display: null });
    assert.deepEqual([r.ok, r.qty, r.unit], [true, 75, 'mL']);
    assert.match(r.memory, /não informa o tamanho da embalagem/);
    assert.equal(r.vars.volume_embalagem, null);
});

test('dose única, dose por fórmula já resolvida', () => {
    const r = computeTotal({ posology: pos({ qty: '${peso}', unit: 'ampola' }, { kind: 'once' }, null), doseValue: 2 });
    assert.deepEqual([r.qty, r.unit], [2, 'ampola']);
    assert.match(r.memory, /2 ampolas × 1 dose = 2 ampolas/);
});

test('o que não dá para calcular explica o motivo', () => {
    const base = pos({ qty: '1', unit: 'comprimido' }, { kind: 'interval', value: '8' }, { unit: 'continuo' });
    assert.equal(computeTotal({ posology: base, doseValue: 1 }).ok, true); // uso contínuo agora usa o prazo máximo
    assert.match(computeTotal({ posology: pos({ qty: '1', unit: 'comprimido' }, null, null), doseValue: 1 }).message, /frequência e a duração/);
    assert.match(computeTotal({ posology: pos({ qty: '', unit: '' }, { kind: 'once' }, null), doseValue: 0 }).message, /Preencha a dose/);
    const gotas = computeTotal({ posology: pos({ qty: '10', unit: 'gota' }, { kind: 'daily', value: '3' }, { unit: 'dias', value: '5' }), doseValue: 10 });
    assert.equal(gotas.ok, false);
    assert.match(gotas.message, /Ajustar fórmula/);
    assert.equal(gotas.vars.doses_total, 15);
});

test('uso contínuo: total cobre o prazo máximo (60 dias especial, 30 dias comum)', () => {
    const p = pos({ qty: '1', unit: 'comprimido' }, { kind: 'daily', value: '2' }, { unit: 'continuo', value: '' });
    const esp = computeTotal({ posology: p, doseValue: 1, med: { control_type: 'C1' } });
    assert.equal(esp.ok, true);
    assert.deepEqual([esp.qty, esp.unit], [120, 'comprimido']);
    assert.match(esp.memory, /uso contínuo: 60 dias/);
    const com = computeTotal({ posology: p, doseValue: 1, med: { control_type: 'ISENTO' } });
    assert.equal(com.qty, 60);
    assert.equal(computeTotal({ posology: p, doseValue: 1 }).qty, 60);
});

test('uso contínuo: duração definida continua mandando e sem frequência numérica falha', () => {
    const fixed = computeTotal({ posology: pos({ qty: '1', unit: 'comprimido' }, { kind: 'daily', value: '1' }, { unit: 'dias', value: '10' }), doseValue: 1, med: { control_type: 'C1' } });
    assert.equal(fixed.qty, 10);
    const prn = computeTotal({ posology: pos({ qty: '1', unit: 'comprimido' }, { kind: 'prn' }, { unit: 'continuo', value: '' }), doseValue: 1, med: { control_type: 'C1' } });
    assert.equal(prn.ok, false);
});

test('uso contínuo: dias máximos por lista da Portaria 344', () => {
    const p = pos({ qty: '1', unit: 'comprimido' }, { kind: 'daily', value: '1' }, { unit: 'continuo', value: '' });
    const q = (med) => computeTotal({ posology: p, doseValue: 1, med }).qty;
    assert.equal(q({ control_type: 'A2' }), 30);
    assert.equal(q({ control_type: 'B1' }), 60);
    assert.equal(q({ control_type: 'Tarja Vermelha · B2', name: 'Femproporex' }), 30);
    assert.equal(q({ control_type: 'Tarja Vermelha · B2', name: 'Sibutramina 15 mg' }), 60);
    assert.equal(q({ control_type: 'C1' }), 60);
    assert.equal(q({ control_type: 'C1', therapeutic_class: 'Anticonvulsivantes' }), 180);
    assert.equal(q({ control_type: 'C2' }), 30);
    assert.equal(q({ control_type: 'C5' }), 60);
    assert.equal(q({ control_type: 'C4' }), 30);
    assert.equal(q(null), 30);
});
