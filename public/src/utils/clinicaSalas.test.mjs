import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from './clinicaSalas.js';

test('normalizar: tipo válido, equipamentos sem repetição (com acento/caixa) e limites', () => {
    const s = S.normalizarSala({ nome: '  Consultório 1 ', tipo: 'consultorio', equipamentos: 'Maca, maca, Oxímetro\nOXIMETRO; ECG', observacao: ' térreo ' });
    assert.equal(s.nome, 'Consultório 1'); assert.deepEqual(s.equipamentos, ['Maca', 'Oxímetro', 'ECG']);
    assert.equal(s.observacao, 'térreo'); assert.equal(s.ativa, true);
    assert.equal(S.normalizarSala({ nome: 'x', tipo: 'garagem' }).tipo, '');
    assert.equal(S.normalizarSala({ nome: 'x'.repeat(100) }).nome.length, 60);
    assert.equal(S.normalizarSala({ equipamentos: Array.from({ length: 40 }, (_, i) => 'E' + i) }).equipamentos.length, 30);
    assert.equal(S.normalizarSala({ ativa: false }).ativa, false);
});
test('validar: nome, tipo e nome repetido (sem acento/caixa)', () => {
    assert.deepEqual(S.validarSala(S.normalizarSala({})), ['Informe o nome da sala.', 'Escolha o tipo da sala.']);
    const outras = [{ nome: 'Consultório 1' }];
    assert.deepEqual(S.validarSala(S.normalizarSala({ nome: 'consultorio 1', tipo: 'consultorio' }), outras), ['Já existe uma sala com esse nome.']);
    assert.deepEqual(S.validarSala(S.normalizarSala({ nome: 'Consultório 2', tipo: 'consultorio' }), outras), []);
});
test('ordem: ativas primeiro, por tipo e nome natural; resumo', () => {
    const l = [
        { nome: 'Sala 10', tipo: 'procedimento', ativa: true }, { nome: 'Sala 2', tipo: 'procedimento', ativa: true },
        { nome: 'Antiga', tipo: 'consultorio', ativa: false }, { nome: 'Consultório', tipo: 'consultorio', ativa: true },
    ];
    assert.deepEqual(S.ordenarSalas(l).map((x) => x.nome), ['Consultório', 'Sala 2', 'Sala 10', 'Antiga']);
    assert.equal(S.resumoSalas(l), '3 ativas · 1 desativada');
    assert.equal(S.resumoSalas([{ ativa: true }]), '1 ativa');
});

test('sala de exames: lista de exames da sala, sem repetição; outros tipos não guardam exames', () => {
    const s = S.normalizarSala({ nome: 'US 1', tipo: 'exames', modalidades: ['ultrassonografia', 'ecocardiograma', 'Ultrassonografia', 'Doppler vascular'] });
    assert.deepEqual(s.modalidades, ['ultrassonografia', 'ecocardiograma', 'Doppler vascular']);
    assert.deepEqual(S.normalizarSala({ nome: 'x', tipo: 'exames', modalidades: 'colonoscopia, endoscopia_digestiva' }).modalidades, ['colonoscopia', 'endoscopia_digestiva']);
    assert.equal('modalidades' in S.normalizarSala({ nome: 'C1', tipo: 'consultorio', modalidades: ['ultrassonografia'] }), false);
    assert.equal(S.normalizarSala({ nome: 'x', tipo: 'exames', modalidades: Array.from({ length: 30 }, (_, i) => 'E' + i) }).modalidades.length, 20);
});
test('sala de exames exige pelo menos um exame; rótulos de todos os exames da lista', () => {
    assert.deepEqual(S.validarSala(S.normalizarSala({ nome: 'US', tipo: 'exames' })), ['Marque pelo menos um exame realizado nesta sala.']);
    assert.deepEqual(S.validarSala(S.normalizarSala({ nome: 'US', tipo: 'exames', modalidades: ['ultrassonografia'] })), []);
    for (const m of S.MODALIDADES_EXAME) assert.ok(S.ROTULO_MODALIDADE[m], m);
    assert.equal(S.rotuloModalidade('ecocardiograma'), 'Ecocardiograma'); assert.equal(S.rotuloModalidade('Doppler vascular'), 'Doppler vascular');
    assert.equal(S.ROTULO_TIPO_SALA.exames, 'Sala de exames');
});
