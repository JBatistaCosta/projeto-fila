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
