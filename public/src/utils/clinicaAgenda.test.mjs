import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as C from './clinicaAgenda.js';
const S = createRequire(import.meta.url)('../../../functions/clinicaAgenda.js');

test('paridade com o servidor: situações, transições, papéis e fila', () => {
    assert.deepEqual(C.SITUACOES, S.SITUACOES); assert.deepEqual(C.ATIVAS, S.ATIVAS); assert.deepEqual(C.TIPOS, S.TIPOS);
    assert.deepEqual(C.TRANSICOES, S.TRANSICOES); assert.deepEqual(C.PAPEIS_PROFISSIONAL, S.PAPEIS_PROFISSIONAL); assert.deepEqual(C.PAPEIS_RECEPCAO, S.PAPEIS_RECEPCAO);
    const fila = [{ id: 'a', situacao: 'chegou', semHorario: true, chegouMs: 2 }, { id: 'b', situacao: 'chegou', inicioMin: 600, chegouMs: 9 }, { id: 'c', situacao: 'chegou', prioridade: true, semHorario: true, chegouMs: 5 }];
    assert.deepEqual(C.ordenarFila(fila).map((x) => x.id), S.ordenarFila(fila).map((x) => x.id));
    assert.equal(C.hhmm(570), S.hhmm(570));
    for (const [de, m] of Object.entries(C.TRANSICOES)) for (const para of Object.keys(m)) for (const papeis of [['atendente'], ['medico'], ['admin']]) {
        const cli = C.acoesPossiveis({ situacao: de, profissionalUid: 'm' }, papeis, 'm').includes(para);
        const srv = S.motivoNegado({ de, para, papeis, uid: 'm', profissionalUid: 'm' }) === '';
        assert.equal(cli, srv, `${de}→${para} ${papeis}`);
    }
});
test('hora e dia', () => {
    assert.equal(C.minutosDeHora('09:30'), 570); assert.ok(Number.isNaN(C.minutosDeHora('25:00'))); assert.ok(Number.isNaN(C.minutosDeHora('')));
    assert.equal(C.somarDias('2026-12-31', 1), '2027-01-01'); assert.equal(C.somarDias('2026-03-01', -1), '2026-02-28'); assert.equal(C.diaBR('2026-12-08'), '08/12/2026');
    assert.ok(C.ehHoje('2026-12-08', new Date('2026-12-08T10:00:00')));
});
test('agenda do dia sem encaixes, em ordem', () => {
    assert.deepEqual(C.doDiaComHorario([{ id: 'x', inicioMin: 600 }, { id: 'e', semHorario: true }, { id: 'y', inicioMin: 540 }]).map((a) => a.id), ['y', 'x']);
});
test('habilitação do formulário = servidor; visibilidade por papel', () => {
    for (const m of [{ papeis: ['medico'] }, { papeis: ['tecnico_enf'], procedimentosHabilitados: ['ecg'] }, { papeis: ['tecnico_enf'] }, { papeis: ['atendente'] }, { papeis: ['enfermeiro', 'odonto'] }])
        for (const t of C.TIPOS) assert.equal(C.profissionalPodeAtender(m, t), S.profissionalPodeAtender(m, t), JSON.stringify(m) + t);
    const ags = [{ profissionalUid: 'a' }, { profissionalUid: 'b' }];
    assert.equal(C.visiveisPara(ags, ['atendente'], 'x').length, 2); assert.equal(C.visiveisPara(ags, ['medico'], 'a').length, 1);
});

import { especialidadesDisponiveis, profissionaisDaEspecialidade, SEM_ESPECIALIDADE, temEspecialidade, especialidadesDoMembro } from './clinicaAgenda.js';
test('marcação: especialidades vêm de quem está habilitado para o tipo; depois o profissional da especialidade', () => {
    const eq = [
        { uid: 'a', papeis: ['medico'], especialidades: ['Reumatologia', 'Clínica médica'] },
        { uid: 'b', papeis: ['medico'], especialidade: 'clinica medica' },          // campo antigo, sem acento/maiúscula
        { uid: 'c', papeis: ['medico'] },                                            // sem especialidade
        { uid: 'd', papeis: ['enfermeiro'], especialidades: ['Estomaterapia'], procedimentosHabilitados: ['curativo'] },
        { uid: 'e', papeis: ['medico'], ativo: false, especialidades: ['Cardiologia'] },
    ];
    const cons = especialidadesDisponiveis(eq, 'consulta');
    assert.deepEqual(cons.map((x) => [x.nome, x.total]), [['Clínica médica', 2], ['Reumatologia', 1], ['Sem especialidade definida', 1]]);
    assert.deepEqual(profissionaisDaEspecialidade(eq, 'consulta', cons[0].chave).map((m) => m.uid), ['a', 'b']);
    assert.deepEqual(profissionaisDaEspecialidade(eq, 'consulta', SEM_ESPECIALIDADE).map((m) => m.uid), ['c']);
    assert.deepEqual(especialidadesDisponiveis(eq, 'procedimento').map((x) => x.nome), ['Clínica médica', 'Estomaterapia', 'Reumatologia', 'Sem especialidade definida']);
    assert.deepEqual(especialidadesDisponiveis(eq, 'consulta').map((x) => x.nome).includes('Estomaterapia'), false);   // enfermeiro não faz consulta
    assert.equal(temEspecialidade(eq[1], 'Clínica Médica'), true);
    assert.deepEqual(especialidadesDoMembro({}), []);
});
