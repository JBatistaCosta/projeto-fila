import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { perfisDisponiveis, perfilValido, salasDoPerfil, atendimentoDoPerfil, modeloAtendimento } from './clinicaAtendimento.js';
import { acoesPossiveis, salaVinculada } from './clinicaAgenda.js';
const require = createRequire(import.meta.url);
const S = require('../../../functions/clinicaAgenda.js');

const salas = [{ id: 's1', nome: 'Consultório 1', tipo: 'consultorio' }, { id: 's2', nome: 'Odonto 1', tipo: 'odontologica' }, { id: 's3', nome: 'Curativo', tipo: 'procedimento', ativa: false }];
const ag = (o) => ({ id: o.id, tipo: 'consulta', situacao: 'chegou', profissionalUid: 'x', chegouMs: 1, inicioMin: 600, ...o });

test('perfis = papéis profissionais; perfil inválido cai no primeiro', () => {
    assert.deepEqual(perfisDisponiveis(['atendente', 'odonto', 'medico']), ['medico', 'odonto']);
    assert.equal(perfilValido('odonto', ['medico', 'odonto']), 'odonto');
    assert.equal(perfilValido('enfermeiro', ['medico']), 'medico');
    assert.equal(perfilValido('', ['admin']), '');
});

test('salas do perfil: só vinculadas, ativas e do tipo que o perfil usa', () => {
    const membro = { salasIds: ['s1', 's2', 's3'] };
    assert.deepEqual(salasDoPerfil({ perfil: 'medico', membro, salas }).map((s) => s.id), ['s1']);
    assert.deepEqual(salasDoPerfil({ perfil: 'odonto', membro, salas }).map((s) => s.id), ['s2']);
    assert.deepEqual(salasDoPerfil({ perfil: 'enfermeiro', membro, salas }).map((s) => s.id), []);
});

test('fila do perfil: meus pacientes + pacientes das minhas salas, só dos tipos do perfil', () => {
    const membro = { salasIds: ['s1', 's2'], procedimentosHabilitados: [] };
    const lista = [
        ag({ id: 'a', profissionalUid: 'eu' }),
        ag({ id: 'b', salaId: 's1' }),
        ag({ id: 'c', salaId: 's2' }),                 // sala de dentista: não é do perfil médico
        ag({ id: 'd', salaId: 's1', tipo: 'procedimento' }),   // médico atende procedimento
        ag({ id: 'e', situacao: 'agendado', profissionalUid: 'eu' }),
        ag({ id: 'f', situacao: 'em_atendimento', profissionalUid: 'eu' }),
        ag({ id: 'g', situacao: 'atendido', profissionalUid: 'eu' }),
    ];
    const r = atendimentoDoPerfil({ agendamentos: lista, uid: 'eu', perfil: 'medico', membro, salas });
    assert.deepEqual(r.fila.map((a) => a.id).sort(), ['a', 'b', 'd']);
    assert.deepEqual(r.emAtendimento.map((a) => a.id), ['f']);
    assert.equal(r.atendidosHoje, 1);
    const o = atendimentoDoPerfil({ agendamentos: lista, uid: 'eu', perfil: 'odonto', membro, salas });
    assert.deepEqual(o.fila.map((a) => a.id).sort(), ['a', 'c']);
});

test('técnico sem procedimento habilitado não recebe fila; consulta nunca vai para técnico', () => {
    const lista = [ag({ id: 'a', profissionalUid: 'eu', tipo: 'procedimento' }), ag({ id: 'b', profissionalUid: 'eu', tipo: 'consulta' })];
    assert.equal(atendimentoDoPerfil({ agendamentos: lista, uid: 'eu', perfil: 'tecnico_enf', membro: {}, salas }).fila.length, 0);
    const com = atendimentoDoPerfil({ agendamentos: lista, uid: 'eu', perfil: 'tecnico_enf', membro: { procedimentosHabilitados: ['curativo'] }, salas });
    assert.deepEqual(com.fila.map((a) => a.id), ['a']);
});

test('modelo da página de atendimento depende do tipo e do perfil', () => {
    assert.equal(modeloAtendimento({ tipo: 'exame' }, 'medico'), 'exame');
    assert.equal(modeloAtendimento({ tipo: 'procedimento' }, 'enfermeiro'), 'procedimento');
    assert.equal(modeloAtendimento({ tipo: 'consulta' }, 'odonto'), 'consulta_odonto');
    assert.equal(modeloAtendimento({ tipo: 'encaixe' }, 'medico'), 'consulta');
});

test('botão Chamar para quem atende na sala (e paridade com o servidor)', () => {
    const a = ag({ id: 'a', salaId: 's1' });
    const membro = { salasIds: ['s1'] };
    assert.deepEqual(acoesPossiveis(a, ['medico'], 'eu', membro), ['em_atendimento']);
    assert.deepEqual(acoesPossiveis(a, ['medico'], 'eu', { salasIds: [] }), []);
    assert.equal(salaVinculada(membro, 's1'), S.salaVinculada(membro, 's1'));
    assert.deepEqual(acoesPossiveis({ ...a, tipo: 'consulta' }, ['enfermeiro'], 'eu', membro), []);   // enfermeiro não faz consulta
});

import { ocupacaoSalas, opcoesSalaChamada } from './clinicaAtendimento.js';
test('lotação: sugere a sala marcada se livre, senão a primeira livre das minhas; ocupada não é escolhável', () => {
    const sl = [{ id: 's1', nome: 'C1', tipo: 'consultorio' }, { id: 's2', nome: 'C2', tipo: 'consultorio' }, { id: 's3', nome: 'C3', tipo: 'consultorio' }];
    const membro = { salasIds: ['s1', 's2'] };
    const lista = [{ id: 'x', situacao: 'em_atendimento', salaId: 's1', pacienteNome: 'Ana' }];
    assert.deepEqual(Object.keys(ocupacaoSalas(lista)), ['s1']);
    const r = opcoesSalaChamada({ a: { id: 'a', salaId: 's1' }, membro, salas: sl, agendamentos: lista });
    assert.equal(r.sugerida, 's2');                                   // marcada (s1) ocupada → primeira livre das minhas
    assert.deepEqual(r.opcoes.map((o) => [o.id, o.livre, o.minha]), [['s1', false, true], ['s2', true, true], ['s3', true, false]]);
    assert.equal(opcoesSalaChamada({ a: { id: 'a', salaId: 's3' }, membro, salas: sl, agendamentos: lista }).sugerida, 's3');
    const cheio = opcoesSalaChamada({ a: { id: 'a' }, membro, salas: [sl[0]], agendamentos: lista });
    assert.equal(cheio.semSalaLivre, true); assert.equal(cheio.sugerida, '');
    // o próprio atendimento não bloqueia a sala em que já está (troca de sala)
    assert.equal(opcoesSalaChamada({ a: { id: 'x', salaId: 's1' }, membro, salas: sl, agendamentos: lista }).sugerida, 's1');
});
