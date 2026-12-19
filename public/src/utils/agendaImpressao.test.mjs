import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlAgendaImpressao } from './agendaImpressao.js';

test('agenda impressa: ordena por hora, escapa texto, risca cancelados, separa encaixes e não traz dado clínico', () => {
    const h = htmlAgendaImpressao({ clinicaNome: 'Clínica <X>', dia: '2026-12-10', nomes: { p: 'Dra. Ana' }, salas: { s1: 'Sala 1' }, emitidoPor: 'Recepção', emitidoEm: '10/12/2026 13:11',
        agendamentos: [
            { id: '2', pacienteNome: 'Bia', tipo: 'consulta', inicioMin: 600, duracaoMin: 20, profissionalUid: 'p', salaId: 's1', situacao: 'cancelado', especialidade: 'Reumatologia' },
            { id: '1', pacienteNome: 'Ana <b>', tipo: 'consulta', inicioMin: 540, duracaoMin: 20, profissionalUid: 'p', situacao: 'confirmado', observacao: 'dor no peito' },
            { id: '3', pacienteNome: 'Caio', tipo: 'encaixe', semHorario: true, profissionalUid: 'p', situacao: 'chegou' },
        ] });
    assert.ok(h.indexOf('Ana &lt;b&gt;') < h.indexOf('Bia'));
    assert.ok(h.includes('Clínica &lt;X&gt;') && !h.includes('<X>'));
    assert.match(h, /class="inativo"/); assert.match(h, /Encaixes/); assert.match(h, /09:00–09:20/); assert.match(h, /Reumatologia/);
    assert.ok(!h.includes('dor no peito'));   // observação livre pode ter dado clínico: não imprime
    assert.match(h, /2 horários marcados/); assert.match(h, /1 na fila/);
});

test('agenda impressa mostra o logo da clínica (https ou código) e ignora logo inválido', async () => {
    const { htmlAgendaImpressao } = await import('./agendaImpressao.js');
    assert.ok(htmlAgendaImpressao({ clinicaNome: 'X', logo: 'https://x.test/a.png', dia: '2026-12-10' }).includes('<img class="logo" src="https://x.test/a.png"'));
    assert.ok(!htmlAgendaImpressao({ clinicaNome: 'X', logo: 'javascript:alert(1)', dia: '2026-12-10' }).includes('class="logo"'));
    assert.ok(!htmlAgendaImpressao({ clinicaNome: 'X', dia: '2026-12-10' }).includes('class="logo"'));
});
