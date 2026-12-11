import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlAgenda, htmlFila, htmlFormMarcar, profissionaisParaTipo } from './AgendaClinicaView.js';

const nomes = { m: 'Dra. <Ana>', t: 'Téc' };
const ags = [
    { id: '1', pacienteNome: 'Paulo', profissionalUid: 'm', tipo: 'consulta', inicioMin: 540, duracaoMin: 20, situacao: 'chegou', chegouMs: 1000 },
    { id: '2', pacienteNome: 'Rita <x>', profissionalUid: 'm', tipo: 'consulta', inicioMin: 600, duracaoMin: 20, situacao: 'agendado', salaId: 's1' },
    { id: '3', pacienteNome: 'Enzo', profissionalUid: 'm', tipo: 'encaixe', semHorario: true, duracaoMin: 20, situacao: 'chegou', chegouMs: 2000 },
];
const rec = { papeis: ['atendente'], uid: 'a' }, med = { papeis: ['medico'], uid: 'm' };

test('recepção vê marcar/encaixe e os botões dela; médico vê "Chamar" e não vê marcar', () => {
    const r = htmlAgenda({ dia: '2026-12-10', agendamentos: ags, nomes, salas: { s1: 'Consultório 1' }, ctx: rec, hoje: new Date('2026-12-08T10:00:00') });
    assert.ok(r.includes('ag-marcar') && r.includes('ag-encaixe') && r.includes('data-remarcar="2"') && r.includes('data-situacao="chegou" data-id="2"'));
    assert.ok(!r.includes('data-situacao="em_atendimento"'), 'recepção não chama');
    assert.match(r, /Consultório 1/); assert.match(r, /Ir para hoje/);
    const m = htmlAgenda({ dia: '2026-12-10', agendamentos: ags, nomes, ctx: med });
    assert.ok(!m.includes('ag-marcar') && m.includes('data-situacao="em_atendimento" data-id="1"'));
});
test('escapa nomes e mostra a fila na ordem (marcado antes do encaixe) com espera', () => {
    const h = htmlFila({ agendamentos: ags, nomes, ctx: rec, agoraMs: 1000 + 15 * 60000 });
    assert.match(h, /1º · Paulo/); assert.match(h, /2º · Enzo/); assert.match(h, /espera 15 min/); assert.match(h, /encaixe/);
    assert.ok(!h.includes('<Ana>')); assert.match(h, /Fila de espera <span class="ag-cont">2<\/span>/);
});
test('horários: encaixe não entra na lista de horários; vazio explica; paginado', () => {
    assert.match(htmlAgenda({ dia: '2026-12-10', agendamentos: [], ctx: rec }), /Nenhum horário marcado/);
    const muitos = Array.from({ length: 12 }, (_, i) => ({ id: 'x' + i, pacienteNome: 'P' + i, profissionalUid: 'm', tipo: 'consulta', inicioMin: 480 + i * 20, duracaoMin: 20, situacao: 'agendado' }));
    assert.match(htmlAgenda({ dia: '2026-12-10', agendamentos: muitos, ctx: rec }), /1–10 de 12/);
    assert.ok(!htmlAgenda({ dia: '2026-12-10', agendamentos: ags, ctx: rec }).match(/Horários de[^<]*\(3\)/));
});
test('formulário: marcação completa, encaixe simplificado, remarcação preenche', () => {
    const profs = [{ uid: 'm', nome: 'Ana', papeis: ['medico'] }];
    const f = htmlFormMarcar({ dia: '2026-12-10', profissionais: profs, salas: [{ id: 's1', nome: 'C1' }], duracaoPadrao: 20 });
    assert.ok(f.includes("ag-hora") && f.includes("ag-form-dia") && f.includes("Padrão: 20") && f.includes('ag-paciente'));
    const e = htmlFormMarcar({ encaixe: true, dia: '2026-12-10', profissionais: profs });
    assert.ok(!e.includes('ag-hora') && e.includes('value="encaixe"'));
    const r = htmlFormMarcar({ dia: '2026-12-10', profissionais: profs, remarcando: { pacienteNome: 'Paulo', tipo: 'consulta', profissionalUid: 'm', inicioMin: 540, duracaoMin: 30 } });
    assert.ok(r.includes('value="09:00"') && !r.includes('ag-busca') && r.includes('value="30"'));
});
test('profissionais do tipo', () => {
    const ms = [{ uid: 'a', papeis: ['medico'] }, { uid: 'b', papeis: ['tecnico_enf'], procedimentosHabilitados: ['ecg'] }, { uid: 'c', papeis: ['atendente'] }, { uid: 'd', papeis: ['medico'], ativo: false }];
    assert.deepEqual(profissionaisParaTipo(ms, 'consulta').map((m) => m.uid), ['a']);
    assert.deepEqual(profissionaisParaTipo(ms, 'exame').map((m) => m.uid), ['a', 'b']);
});
test('lembrete: botão só para a recepção em horário agendado/confirmado; mostra o último enviado', () => {
    const r = htmlAgenda({ dia: '2026-12-10', agendamentos: [{ ...ags[1], lembretes: [{ canal: 'email', emMs: new Date(2026, 11, 9, 14, 5).getTime() }] }], nomes, ctx: rec });
    assert.ok(r.includes('data-lembrar="2"')); assert.match(r, /Lembrete: E-mail em 09\/12 às 14:05/);
    assert.ok(!htmlAgenda({ dia: '2026-12-10', agendamentos: ags, nomes, ctx: med }).includes('data-lembrar'));
    assert.ok(!htmlAgenda({ dia: '2026-12-10', agendamentos: [ags[0]], nomes, ctx: rec }).includes('data-lembrar'), 'quem já chegou não precisa de lembrete');
});
test('avisa os bloqueios do dia', () => {
    const h = htmlAgenda({ dia: '2026-12-10', agendamentos: [], ctx: rec, bloqueios: ['10:00–11:00 Sala <1> (manutenção)'] });
    assert.match(h, /Bloqueado neste dia/); assert.match(h, /Sala &lt;1&gt;/);
    assert.ok(!htmlAgenda({ dia: '2026-12-10', agendamentos: [], ctx: rec }).includes('Bloqueado neste dia'));
});

import { htmlSalasAgora } from './AgendaClinicaView.js';
test('painel Salas agora: livres/ocupadas, escapa nomes, ignora desativadas', () => {
    const h = htmlSalasAgora({ salas: [{ id: 's1', nome: 'C<1>' }, { id: 's2', nome: 'C2' }, { id: 's3', nome: 'Velha', ativa: false }],
        agendamentos: [{ situacao: 'em_atendimento', salaId: 's1', pacienteNome: 'Ana', profissionalUid: 'p' }], nomes: { p: 'Dr. X' } });
    assert.match(h, /1 livre de 2/); assert.match(h, /sa-ocupada/); assert.match(h, /Dr\. X/);
    assert.ok(!h.includes('C<1>') && !h.includes('Velha'));
    assert.equal(htmlSalasAgora({ salas: [] }), '');
});
