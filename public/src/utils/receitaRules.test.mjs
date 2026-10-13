// Rodar com: node --test public/src/utils/receitaRules.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidCpf, isValidCid10, checkReceitaRequirements as check, isAnabolizante } from './receitaRules.js';

const med = (name, control_type) => ({ name, catalog: { control_type } });
const CPF = '529.982.247-25';       // CPF válido de exemplo (dígitos verificadores corretos)

test('isValidCpf: dígitos verificadores', () => {
    assert.equal(isValidCpf(CPF), true);
    assert.equal(isValidCpf('52998224725'), true);
    assert.equal(isValidCpf('529.982.247-24'), false);
    assert.equal(isValidCpf('111.111.111-11'), false);
    assert.equal(isValidCpf('123'), false);
    assert.equal(isValidCpf(''), false);
});

test('isValidCid10: letra + 2 dígitos + subcategoria opcional', () => {
    for (const c of ['J45', 'j45.0', 'E66.9', 'M81.0', ' I10 ']) assert.equal(isValidCid10(c), true, c);
    for (const c of ['', '45', 'JJ45', 'J4', 'J45.', 'J45.123', 'ABC']) assert.equal(isValidCid10(c), false, c);
});

test('anabolizante = lista C5', () => {
    assert.equal(isAnabolizante('C5'), true);
    assert.equal(isAnabolizante('Lista C5'), true);
    assert.equal(isAnabolizante('C1'), false);
});

test('receita sem controlado não exige nada', () => {
    const r = check({ items: [med('Dipirona', 'Tarja Vermelha'), med('Amoxicilina', 'ANTIMICROBIANO'), { name: 'obs', isObs: true }] });
    assert.equal(r.ok, true);
    assert.deepEqual(r.needs, { patientCpf: false, prescriberCpf: false, cid: false });
});

test('controlado (A, B, C, tarja preta) exige o CPF do paciente', () => {
    for (const ct of ['A2', 'B1', 'C1', 'C3', 'Tarja Preta']) {
        const r = check({ items: [med('X', ct)] });
        assert.equal(r.ok, false, ct);
        assert.match(r.problems[0], /CPF do paciente/);
        assert.equal(r.needs.prescriberCpf, false);
        assert.equal(check({ items: [med('X', ct)], patientCpf: CPF }).ok, true, ct);
    }
    assert.match(check({ items: [med('X', 'C1')], patientCpf: '111.111.111-11' }).problems[0], /inválido/);
});

test('antimicrobiano e GLP-1 (tarja vermelha) não exigem CPF', () => {
    assert.equal(check({ items: [med('Semaglutida', 'Tarja Vermelha'), med('Cefalexina', 'Tarja Amarela')] }).ok, true);
});

test('anabolizante (C5) exige também CPF do prescritor e CID-10 em cada item', () => {
    const item = (cid) => ({ ...med('Oxandrolona', 'C5'), cid });
    const r = check({ items: [item('')], patientCpf: CPF });
    assert.equal(r.ok, false);
    assert.equal(r.problems.length, 2);
    assert.match(r.problems.join(' '), /seu CPF/);
    assert.match(r.problems.join(' '), /CID-10 de Oxandrolona/);
    assert.equal(check({ items: [item('E29.1')], patientCpf: CPF, prescriberCpf: CPF }).ok, true);
    assert.match(check({ items: [item('xx')], patientCpf: CPF, prescriberCpf: CPF }).problems[0], /CID-10 inválido em Oxandrolona/);
    assert.match(check({ items: [item('E29.1')], patientCpf: CPF, prescriberCpf: '123' }).problems[0], /CPF do profissional é inválido/);
});

test('CID-10 é por item: só o C5 é cobrado; outros itens não precisam', () => {
    const r = check({ items: [{ ...med('Diazepam', 'B1') }, { ...med('Oxandrolona', 'C5'), cid: 'E29.1' }], patientCpf: CPF, prescriberCpf: CPF });
    assert.equal(r.ok, true);
    const r2 = check({ items: [{ ...med('Diazepam', 'B1') }, { ...med('Oxandrolona', 'C5'), cid: '' }], patientCpf: CPF, prescriberCpf: CPF });
    assert.equal(r2.problems.length, 1);
});

test('só um C5 na receita já exige; outros controlados exigem só o CPF do paciente', () => {
    const r = check({ items: [med('Diazepam', 'B1'), med('Oxandrolona', 'C5')], patientCpf: CPF });
    assert.equal(r.needs.prescriberCpf, true);
    assert.deepEqual(r.anabolic, ['Oxandrolona']);
    assert.deepEqual(r.controlled, ['Diazepam', 'Oxandrolona']);
});

test('sem CPF: passaporte (estrangeiro) ou justificativa da ausência do documento', () => {
    const items = [{ name: 'Diazepam', catalog: { control_type: 'B1' } }];
    assert.equal(check({ items }).ok, false);
    assert.equal(check({ items, passaporte: 'AB123456' }).ok, true);
    assert.equal(check({ items, justificativaSemCpf: 'criança sem CPF' }).ok, true);
    assert.equal(check({ items, justificativaSemCpf: 'x' }).ok, false);
    // CPF digitado e inválido continua bloqueando, mesmo com passaporte preenchido
    assert.equal(check({ items, patientCpf: '111.111.111-11', passaporte: 'AB1' }).ok, false);
    assert.match(check({ items }).problems[0], /passaporte/);
});

// ── CPF do paciente com medicamento identificado pelo princípio ativo (sibutramina B2, trazodona C1) ──
import { resolveControlType } from './controlType.js';

test('sibutramina e trazodona (tarja vermelha na CMED) passam a exigir CPF do paciente; dipirona não', () => {
    const item = (name, generic) => ({ name, catalog: { control_type: resolveControlType({ name: generic, control_type: 'Tarja Vermelha' }) } });
    const r = check({ items: [item('Sibus', 'Sibutramina'), item('Donaren', 'Trazodona'), item('Novalgina', 'Dipirona')] });
    assert.deepEqual(r.controlled, ['Sibus', 'Donaren']);
    assert.equal(r.needs.patientCpf, true);
    assert.equal(r.ok, false);
});
