import test from 'node:test';
import assert from 'node:assert/strict';
import { cpfValido, normalizarPaciente, validarPaciente, buscarPacientes, idadeTexto, dataBR, registroReceita, resumoItens, acharPorNome } from './pacientesMedico.js';

test('cpfValido confere os dígitos verificadores', () => {
    assert.equal(cpfValido('529.982.247-25'), true);
    assert.equal(cpfValido('529.982.247-24'), false);
    assert.equal(cpfValido('111.111.111-11'), false);
    assert.equal(cpfValido('123'), false);
});

test('validarPaciente: só o nome é obrigatório; CPF/CNS/nascimento informados precisam estar certos', () => {
    assert.deepEqual(validarPaciente({ name: 'Ana' }), []);
    assert.equal(validarPaciente({ name: '' }).length, 1);
    assert.match(validarPaciente({ name: 'Ana', cpf: '123.456.789-00' })[0], /CPF/);
    assert.match(validarPaciente({ name: 'Ana', cns: '123' })[0], /CNS/);
    assert.match(validarPaciente({ name: 'Ana', birthdate: '10/02/2020' })[0], /nascimento/);
    assert.deepEqual(validarPaciente({ name: 'Ana', cpf: '529.982.247-25', cns: '700 0000 0000 0001', birthdate: '2020-02-10' }), []);
});

test('normalizarPaciente tira espaços, deixa só dígitos no CNS e descarta gênero desconhecido', () => {
    const n = normalizarPaciente({ name: '  Ana  ', cns: '700 0000 0000 0001', gender: 'X' });
    assert.equal(n.name, 'Ana');
    assert.equal(n.cns, '700000000000001');
    assert.equal(n.gender, '');
});

test('buscarPacientes: nome sem acento e em qualquer ordem; CPF/CNS/telefone por dígitos', () => {
    const lista = [
        { id: '1', name: 'José da Conceição', cpf: '529.982.247-25', telefone: '(11) 99999-1234' },
        { id: '2', name: 'Maria Aparecida' },
        { id: '3', name: 'Ana Júlia' },
    ];
    assert.deepEqual(buscarPacientes(lista, '').map((p) => p.id), ['3', '1', '2']);
    assert.deepEqual(buscarPacientes(lista, 'jose conceicao').map((p) => p.id), ['1']);
    assert.deepEqual(buscarPacientes(lista, 'JÚLIA').map((p) => p.id), ['3']);
    assert.deepEqual(buscarPacientes(lista, '52998224').map((p) => p.id), ['1']);
    assert.deepEqual(buscarPacientes(lista, '99999').map((p) => p.id), ['1']);
    assert.deepEqual(buscarPacientes(lista, '12'), []);   // poucos dígitos não casam com documento
});

test('idadeTexto e dataBR', () => {
    const hoje = new Date(2026, 9, 19);
    assert.equal(idadeTexto('2020-10-19', hoje), '6 anos');
    assert.equal(idadeTexto('2020-10-20', hoje), '5 anos');
    assert.equal(idadeTexto('2025-12-19', hoje), '10 meses');
    assert.equal(idadeTexto('2026-10-10', hoje), '9 dias');
    assert.equal(idadeTexto('', hoje), '');
    assert.equal(dataBR('2020-02-10'), '10/02/2020');
});

test('registroReceita guarda itens enxutos, texto de prontuário e tipos sem repetir', () => {
    const items = [
        { name: 'Amoxicilina 500 mg', usage: 'Tomar 1 cápsula de 8/8 h por 7 dias', total: '21 cápsulas', catalog: { x: 1 } },
        { isObs: true, name: 'Obs', usage: 'Retornar se piorar' },
    ];
    const r = registroReceita({ paciente: { id: 'p1', name: 'Ana' }, items, local: { nome: 'Consultório' }, tipos: ['Comum', 'comum'], acao: 'copiada', agora: 5 });
    assert.equal(r.pacienteId, 'p1');
    assert.equal(r.acao, 'copiada');
    assert.deepEqual(r.tipos, ['comum']);
    assert.equal(r.localNome, 'Consultório');
    assert.equal(r.itens[0].catalog, undefined);
    assert.match(r.texto, /1\. Amoxicilina 500 mg/);
    assert.equal(r.emitida_em_ms, 5);
    assert.equal(registroReceita({ items: [], acao: 'outra' }).acao, 'impressa');
});

test('resumoItens', () => {
    assert.equal(resumoItens([{ name: 'A' }]), 'A');
    assert.equal(resumoItens([{ name: 'A' }, { name: 'B' }]), 'A e B');
    assert.equal(resumoItens([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D', isObs: true }]), 'A, B e mais 1');
});

test('acharPorNome ignora acento, maiúscula e espaços; nome vazio não casa', () => {
    const lista = [{ id: '1', name: 'José  da Conceição' }];
    assert.equal(acharPorNome(lista, ' jose da conceicao ')?.id, '1');
    assert.equal(acharPorNome(lista, 'José'), null);
    assert.equal(acharPorNome(lista, ''), null);
});
