import test from 'node:test';
import assert from 'node:assert/strict';
import { nomeNoPainel, dadosPainel } from './painelClinica.js';
import { htmlPainel } from '../ui/PainelClinicaView.js';

test('nome no painel: primeiro nome + inicial do último sobrenome (LGPD)', () => {
    assert.equal(nomeNoPainel('PAULO SOUZA LIMA'), 'Paulo L.');
    assert.equal(nomeNoPainel('maria'), 'Maria');
    assert.equal(nomeNoPainel('  José da Silva '), 'José S.');
    assert.equal(nomeNoPainel(''), 'Paciente');
});

test('painel: chamando (mais recente primeiro, destaque só se recente) e fila ordenada com limite', () => {
    const agora = 1_000_000;
    const ags = [
        { id: 'a', pacienteNome: 'Ana Souza', situacao: 'em_atendimento', salaId: 's1', chamadoMs: agora - 5000 },
        { id: 'b', pacienteNome: 'Bia Lima', situacao: 'em_atendimento', salaId: 's2', chamadoMs: agora - 600000 },
        { id: 'c', pacienteNome: 'Caio Reis', situacao: 'chegou', chegouMs: 2, inicioMin: 600 },
        { id: 'd', pacienteNome: 'Dani Cruz', situacao: 'chegou', chegouMs: 1, inicioMin: 700, prioridade: true },
        { id: 'e', pacienteNome: 'Edu Dias', situacao: 'agendado', inicioMin: 500 },
    ];
    const d = dadosPainel({ agendamentos: ags, salas: { s1: 'Sala 1', s2: 'Sala 2' }, agoraMs: agora, max: 1 });
    assert.deepEqual(d.chamando.map((c) => [c.nome, c.sala, c.recente]), [['Ana S.', 'Sala 1', true], ['Bia L.', 'Sala 2', false]]);
    assert.deepEqual(d.fila.map((f) => [f.nome, f.prioridade]), [['Dani C.', true]]);
    assert.equal(d.totalFila, 2); assert.equal(d.restantes, 1);
});

test('HTML do painel escapa e nunca mostra nome completo', () => {
    const h = htmlPainel({ chamando: [{ id: 'a', nome: 'A<b> S.', sala: 'S<1>', recente: true }], fila: [], totalFila: 0, restantes: 0 }, { clinicaNome: 'C<x>', hora: '13:11' });
    assert.ok(!h.includes('A<b>') && !h.includes('<x>') && !h.includes('S<1>')); assert.match(h, /pn-nova/); assert.match(h, /Ninguém na fila/);
});
