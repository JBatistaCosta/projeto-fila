const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('./clinicaAgenda');

const base = { tipo: 'consulta', pacienteId: 'p', profissionalUid: 'm', dia: '2026-12-10', inicioMin: 540, duracaoMin: 20 };
test('pedido: válido, e erros claros', () => {
    assert.deepEqual(A.validarPedido(base), []);
    assert.ok(A.validarPedido({ ...base, dia: '2026-02-31' }).length);
    assert.ok(A.validarPedido({ ...base, inicioMin: 1430, duracaoMin: 20 }).length);
    assert.ok(A.validarPedido({ ...base, duracaoMin: 2 }).length);
    assert.ok(A.validarPedido({ ...base, tipo: 'x' }).length);
    assert.deepEqual(A.validarPedido({ tipo: 'encaixe', pacienteId: 'p', profissionalUid: 'm', dia: '2026-12-10' }), []);
});
test('conflito: mesmo profissional ou mesma sala; encostar não conflita; cancelado e encaixe não ocupam', () => {
    const ex = [{ id: 'a', profissionalUid: 'm', salaId: 's1', inicioMin: 540, duracaoMin: 20, situacao: 'agendado' }];
    assert.equal(A.acharConflito(ex, { profissionalUid: 'm', inicioMin: 550, duracaoMin: 20 }).tipo, 'profissional');
    assert.equal(A.acharConflito(ex, { profissionalUid: 'o', salaId: 's1', inicioMin: 550, duracaoMin: 20 }).tipo, 'sala');
    assert.equal(A.acharConflito(ex, { profissionalUid: 'm', inicioMin: 560, duracaoMin: 20 }), null);
    assert.equal(A.acharConflito(ex, { profissionalUid: 'o', salaId: 's2', inicioMin: 550, duracaoMin: 20 }), null);
    assert.equal(A.acharConflito([{ ...ex[0], situacao: 'cancelado' }], { profissionalUid: 'm', inicioMin: 550, duracaoMin: 20 }), null);
    assert.equal(A.acharConflito([{ ...ex[0], semHorario: true }], { profissionalUid: 'm', inicioMin: 550, duracaoMin: 20 }), null);
    assert.equal(A.acharConflito(ex, { profissionalUid: 'm', inicioMin: 550, duracaoMin: 20 }, 'a'), null, 'ao remarcar ignora o próprio');
});
test('habilitação: consulta só médico/dentista; técnico só com procedimento habilitado', () => {
    assert.ok(A.profissionalPodeAtender({ papeis: ['medico'] }, 'consulta'));
    assert.ok(!A.profissionalPodeAtender({ papeis: ['tecnico_enf'], procedimentosHabilitados: ['ecg'] }, 'consulta'));
    assert.ok(A.profissionalPodeAtender({ papeis: ['tecnico_enf'], procedimentosHabilitados: ['ecg'] }, 'exame'));
    assert.ok(!A.profissionalPodeAtender({ papeis: ['tecnico_enf'] }, 'procedimento'));
    assert.ok(!A.profissionalPodeAtender({ papeis: ['atendente'] }, 'exame'));
});
test('permissões das situações', () => {
    assert.equal(A.motivoNegado({ de: 'agendado', para: 'chegou', papeis: ['atendente'] }), '');
    assert.ok(A.motivoNegado({ de: 'agendado', para: 'chegou', papeis: ['medico'], uid: 'm' }));
    assert.equal(A.motivoNegado({ de: 'chegou', para: 'em_atendimento', papeis: ['medico'], uid: 'm', profissionalUid: 'm' }), '');
    assert.ok(A.motivoNegado({ de: 'chegou', para: 'em_atendimento', papeis: ['medico'], uid: 'x', profissionalUid: 'm' }));
    assert.ok(A.motivoNegado({ de: 'chegou', para: 'em_atendimento', papeis: ['atendente'], uid: 'a', profissionalUid: 'm' }));
    assert.equal(A.motivoNegado({ de: 'chegou', para: 'em_atendimento', papeis: ['admin'], uid: 'a', profissionalUid: 'm' }), '');
    assert.ok(A.motivoNegado({ de: 'atendido', para: 'cancelado', papeis: ['admin'] }), 'situação final não muda');
    assert.ok(A.motivoNegado({ de: 'agendado', para: 'atendido', papeis: ['admin'] }), 'não pula etapas');
});
test('fila: prioridade, marcados por hora, encaixes no fim por chegada', () => {
    const f = A.ordenarFila([
        { id: 'enc1', situacao: 'chegou', semHorario: true, chegouMs: 100 },
        { id: 'm2', situacao: 'chegou', inicioMin: 600, chegouMs: 300 },
        { id: 'm1', situacao: 'chegou', inicioMin: 540, chegouMs: 400 },
        { id: 'enc0', situacao: 'chegou', semHorario: true, chegouMs: 50 },
        { id: 'pri', situacao: 'chegou', semHorario: true, prioridade: true, chegouMs: 500 },
        { id: 'fora', situacao: 'agendado', inicioMin: 500 },
    ]);
    assert.deepEqual(f.map((a) => a.id), ['pri', 'm1', 'm2', 'enc0', 'enc1']);
});
