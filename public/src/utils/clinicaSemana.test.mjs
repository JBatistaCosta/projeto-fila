import test from 'node:test';
import assert from 'node:assert/strict';
import { diasDaSemana, faixaDeHoras, distribuirFaixas } from './clinicaSemana.js';
import { htmlAgendaSemana } from '../ui/AgendaSemanaView.js';

test('semana vai de segunda a domingo (inclusive virada de mês)', () => {
    assert.deepEqual(diasDaSemana('2026-12-10'), ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
    assert.equal(diasDaSemana('2026-12-13')[0], '2026-12-07');   // domingo pertence à semana que termina nele
    assert.equal(diasDaSemana('2026-12-07')[0], '2026-12-07');
    assert.deepEqual(diasDaSemana('2026-11-30').slice(0, 1).concat(diasDaSemana('2026-11-30').slice(-1)), ['2026-11-30', '2026-12-06']);
});

test('faixa de horas cobre expediente e atendimentos fora dele', () => {
    assert.deepEqual(faixaDeHoras([], {}), { de: 7, ate: 19 });
    assert.deepEqual(faixaDeHoras([], { 1: [{ ini: 360, fim: 1200 }] }), { de: 6, ate: 20 });
    assert.deepEqual(faixaDeHoras([{ inicioMin: 5 * 60 + 30, duracaoMin: 30 }, { inicioMin: 21 * 60, duracaoMin: 90 }], {}), { de: 5, ate: 23 });
    assert.deepEqual(faixaDeHoras([{ semHorario: true }], {}), { de: 7, ate: 19 });
});

test('sobreposições ficam lado a lado; sem sobreposição fica em faixa única', () => {
    const r = distribuirFaixas([{ id: 'a', inicioMin: 540, duracaoMin: 60 }, { id: 'b', inicioMin: 560, duracaoMin: 20 }, { id: 'c', inicioMin: 620, duracaoMin: 20 }, { id: 'd', inicioMin: 545, duracaoMin: 10 }]);
    const m = Object.fromEntries(r.map((x) => [x.a.id, [x.faixa, x.faixas]]));
    assert.deepEqual(m.a, [0, 2]); assert.deepEqual(m.b, [1, 2]); assert.deepEqual(m.d, [1, 2]); assert.deepEqual(m.c, [0, 1]);
});

test('grade: escapa, esconde cancelados, conta encaixes, filtra profissional', () => {
    const ags = [
        { id: '1', dia: '2026-12-10', inicioMin: 540, duracaoMin: 20, pacienteNome: 'Ana <b> Souza', profissionalUid: 'p', tipo: 'consulta', situacao: 'confirmado' },
        { id: '2', dia: '2026-12-10', inicioMin: 600, duracaoMin: 20, pacienteNome: 'Cancelada', profissionalUid: 'p', tipo: 'consulta', situacao: 'cancelado' },
        { id: '3', dia: '2026-12-11', semHorario: true, pacienteNome: 'Caio', profissionalUid: 'q', tipo: 'encaixe', situacao: 'chegou' },
    ];
    const h = htmlAgendaSemana({ dia: '2026-12-10', agendamentos: ags, nomes: { p: 'Dra. Ana', q: 'Dr. Caio' }, profissionais: [{ uid: 'p', nome: 'Dra. Ana' }, { uid: 'q', nome: 'Dr. Caio' }], rec: true, hoje: new Date('2026-12-10T12:00:00') });
    assert.ok(!h.includes('<b> Souza') && h.includes('Ana S.')); assert.ok(!h.includes('Cancelada'));
    assert.match(h, /1 encaixe/); assert.match(h, /data-ir-dia="2026-12-10"/); assert.match(h, /sm-hoje/); assert.match(h, /id="ag-marcar"/);
    const so = htmlAgendaSemana({ dia: '2026-12-10', agendamentos: ags, nomes: {}, filtroProf: 'q', hoje: new Date('2026-12-10T12:00:00') });
    assert.ok(!so.includes('Ana S.') && !so.includes('id="ag-marcar"'));
    assert.match(htmlAgendaSemana({ dia: '2026-12-10', agendamentos: [], hoje: new Date('2026-12-10T12:00:00') }), /Nenhum atendimento nesta semana/);
});
