import test from 'node:test';
import assert from 'node:assert/strict';
import { linhasDoGrupo, avisosPeso, FARMACOS } from './dosesEmergencia.js';

const t = (grupo, p, id) => linhasDoGrupo(grupo, p).find(l => l.rotulo.toLowerCase().startsWith(id)).texto;

test('adrenalina: adulto 1 mg (10 mL a 0,1 mg/mL); criança 0,01 mg/kg com teto de 1 mg', () => {
    assert.match(t('parada', { crianca: false, peso: 70 }, 'adrenalina'), /^1 mg IV\/IO = 10 mL/);
    assert.match(t('parada', { crianca: true, peso: 20 }, 'adrenalina'), /^0,2 mg IV\/IO = 2 mL/);
    assert.match(t('parada', { crianca: true, peso: 150 }, 'adrenalina'), /^1 mg IV\/IO = 10 mL/);
});
test('amiodarona: adulto 300/150 mg; criança 5 mg/kg com teto de 300 mg', () => {
    assert.match(t('parada', { crianca: false, peso: 70 }, 'amiodarona'), /300 mg = 6 mL.*150 mg = 3 mL/);
    assert.match(t('parada', { crianca: true, peso: 20 }, 'amiodarona'), /^100 mg.*= 2 mL/);
    assert.match(t('parada', { crianca: true, peso: 80 }, 'amiodarona'), /^300 mg/);
});
test('lidocaína e desfibrilação', () => {
    assert.match(t('parada', { crianca: false, peso: 80 }, 'lidocaína'), /80 mg a 120 mg = 4 mL a 6 mL/);
    assert.match(t('parada', { crianca: true, peso: 20 }, 'lidocaína'), /^20 mg.*= 1 mL/);
    assert.match(t('parada', { crianca: true, peso: 20 }, 'desfibrilação'), /40 J.*80 J/);
});
test('intubação: doses por kg e volumes', () => {
    assert.match(t('intubacao', { crianca: false, peso: 70 }, 'etomidato'), /^21 mg IV = 10,5 mL/);
    assert.match(t('intubacao', { crianca: false, peso: 70 }, 'cetamina'), /70 mg a 140 mg.*1,4 mL a 2,8 mL/);
    assert.match(t('intubacao', { crianca: false, peso: 70 }, 'succinilcolina'), /^105 mg IV = 10,5 mL/);
    assert.match(t('intubacao', { crianca: true, peso: 10 }, 'succinilcolina'), /^20 mg IV = 2 mL/);
    assert.match(t('intubacao', { crianca: false, peso: 70 }, 'rocurônio'), /^70 mg IV = 7 mL/);
    assert.match(t('intubacao', { crianca: false, peso: 70 }, 'fentanil'), /70 mcg a 140 mcg.*1,4 mL a 2,8 mL/);
});
test('adenosina, atropina e glicose', () => {
    assert.match(t('outras', { crianca: false, peso: 70 }, 'adenosina'), /6 mg = 2 mL.*12 mg = 4 mL/);
    assert.match(t('outras', { crianca: true, peso: 10 }, 'adenosina'), /1 mg = 0,33 mL.*2 mg = 0,67 mL/);
    assert.match(t('outras', { crianca: true, peso: 100 }, 'adenosina'), /6 mg = 2 mL.*12 mg = 4 mL/);
    assert.match(t('outras', { crianca: false, peso: 70 }, 'atropina'), /^1 mg IV = 4 mL/);
    assert.match(t('outras', { crianca: true, peso: 10 }, 'atropina'), /^0,2 mg IV\/IO = 0,8 mL/);
    assert.match(t('outras', { crianca: true, peso: 50 }, 'atropina'), /^0,5 mg/);
    assert.match(t('outras', { crianca: true, peso: 10 }, 'glicose'), /5 g a 10 g.*50 mL a 100 mL/);
});
test('avisos de peso e todo fármaco tem grupo e texto', () => {
    assert.equal(avisosPeso({ crianca: true, peso: 50 }).length, 1);
    assert.equal(avisosPeso({ crianca: false, peso: 30 }).length, 1);
    assert.equal(avisosPeso({ crianca: false, peso: 70 }).length, 0);
    for (const x of FARMACOS) for (const c of [true, false]) assert.ok(x.fn({ crianca: c, peso: 25 }).texto.length > 10, x.id);
});

test('emergências clínicas: volumes e tetos', () => {
    assert.match(t('clinicas', { crianca: false, peso: 70 }, 'adrenalina im'), /^0,5 mg IM.*= 0,5 mL/);
    assert.match(t('clinicas', { crianca: true, peso: 20 }, 'adrenalina im'), /^0,2 mg IM.*= 0,2 mL/);
    assert.match(t('clinicas', { crianca: true, peso: 100 }, 'adrenalina im'), /^0,5 mg IM/);
    assert.match(t('clinicas', { crianca: false, peso: 70 }, 'midazolam'), /^10 mg IM = 2 mL/);
    assert.match(t('clinicas', { crianca: true, peso: 20 }, 'diazepam'), /^6 mg IV lento = 1,2 mL/);
    assert.match(t('clinicas', { crianca: false, peso: 100 }, 'diazepam'), /^10 mg/);
    assert.match(t('clinicas', { crianca: false, peso: 70 }, 'fenitoína'), /1\.050 mg a 1\.400 mg.*21 mL a 28 mL.*50 mg\/min/);
    assert.match(t('clinicas', { crianca: true, peso: 20 }, 'naloxona'), /^2 mg IV\/IM = 5 mL/);
    assert.match(t('clinicas', { crianca: true, peso: 20 }, 'flumazenil'), /^0,2 mg IV = 2 mL/);
    assert.match(t('clinicas', { crianca: true, peso: 20 }, 'bicarbonato'), /^20 mEq IV = 20 mL/);
    assert.match(t('clinicas', { crianca: true, peso: 10 }, 'gluconato'), /500 mg a 1\.000 mg.*5 mL a 10 mL/);
    assert.match(t('clinicas', { crianca: true, peso: 15 }, 'salbutamol'), /2,5 mg/);
});
