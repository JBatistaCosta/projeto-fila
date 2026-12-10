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

test('expediente: normaliza, sem expediente tudo cabe, atendimento tem de caber inteiro num período', () => {
    const I = (ini, fim) => ({ ini, fim });
    const e = { 1: [I(840, 1080), I(480, 720), I(700, 800), I(900, 100)], 2: 'x' };
    assert.deepEqual(A.normalizarExpediente(e), { 1: [I(480, 720), I(840, 1080)] });
    assert.ok(A.dentroDoExpediente({}, '2026-12-07', 0, 30) && A.dentroDoExpediente(null, '2026-12-07', 0, 30));
    // 2026-12-07 é segunda-feira
    assert.ok(A.dentroDoExpediente(e, '2026-12-07', 480, 20));
    assert.ok(!A.dentroDoExpediente(e, '2026-12-07', 710, 20), 'passa do fim do período');
    assert.ok(!A.dentroDoExpediente(e, '2026-12-07', 730, 20), 'no intervalo de almoço');
    assert.ok(!A.dentroDoExpediente(e, '2026-12-08', 480, 20), 'terça sem expediente');
    assert.ok(A.temExpediente(e) && !A.temExpediente({}));
});
test('bloqueio: validação e alvo (clínica, sala, profissional); desativado não vale', () => {
    const ok = { dia: '2026-12-10', alvo: 'sala', alvoId: 's1', inicioMin: 600, fimMin: 660, motivo: 'Manutenção' };
    assert.deepEqual(A.validarBloqueio(ok), []);
    assert.ok(A.validarBloqueio({ ...ok, alvoId: '' }).length && A.validarBloqueio({ ...ok, fimMin: 600 }).length && A.validarBloqueio({ ...ok, alvo: 'x' }).length);
    const q = { dia: '2026-12-10', inicioMin: 620, duracaoMin: 20, profissionalUid: 'm', salaId: 's1' };
    assert.ok(A.acharBloqueio([ok], q));
    assert.equal(A.acharBloqueio([ok], { ...q, salaId: 's2' }), null);
    assert.equal(A.acharBloqueio([{ ...ok, ativo: false }], q), null);
    assert.ok(A.acharBloqueio([{ ...ok, alvo: 'profissional', alvoId: 'm' }], { ...q, salaId: '' }));
    assert.ok(A.acharBloqueio([{ ...ok, alvo: 'clinica', alvoId: '' }], q));
    assert.equal(A.acharBloqueio([ok], { ...q, inicioMin: 660 }), null, 'encostar não bloqueia');
});

test('quem atende na sala pode chamar o paciente de outro profissional (só em_atendimento, só se puder o tipo)', () => {
    const A = require('./clinicaAgenda.js');
    const membro = { papeis: ['medico'], salasIds: ['s1'] };
    assert.equal(A.salaVinculada(membro, 's1'), true);
    assert.equal(A.salaVinculada(membro, 's2'), false);
    assert.equal(A.salaVinculada(membro, ''), false);
    const base = { de: 'chegou', papeis: ['medico'], uid: 'eu', profissionalUid: 'outro' };
    assert.equal(A.motivoNegado({ ...base, para: 'em_atendimento', salaVinculada: true, podeTipo: true }), '');
    assert.notEqual(A.motivoNegado({ ...base, para: 'em_atendimento', salaVinculada: false, podeTipo: true }), '');
    assert.notEqual(A.motivoNegado({ ...base, para: 'em_atendimento', salaVinculada: true, podeTipo: false }), '');
    assert.notEqual(A.motivoNegado({ ...base, de: 'em_atendimento', para: 'atendido', salaVinculada: true, podeTipo: true }), '');
});

test('temEspecialidade ignora acento/maiúscula e aceita o campo antigo', () => {
    const A = require('./clinicaAgenda.js');
    assert.equal(A.temEspecialidade({ especialidades: ['Clínica médica'] }, 'clinica MEDICA'), true);
    assert.equal(A.temEspecialidade({ especialidade: 'Cardiologia' }, 'cardiologia'), true);
    assert.equal(A.temEspecialidade({ especialidades: ['Cardiologia'] }, 'Reumatologia'), false);
    assert.equal(A.temEspecialidade({}, ''), false);
});
