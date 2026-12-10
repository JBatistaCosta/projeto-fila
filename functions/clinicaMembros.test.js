const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('./clinicaMembros.js');

const crm = { conselho: 'CRM', numero: '12.345', uf: 'ce' };
const coren = { conselho: 'COREN', numero: '99', uf: 'CE' };

test('atendente: sem registro nem procedimentos', () => {
    const r = C.validarMembro({ papeis: ['atendente'] });
    assert.ok(r.ok); assert.deepEqual(r.membro.registros, []); assert.deepEqual(r.membro.procedimentosHabilitados, []);
    assert.equal(C.validarMembro({ papeis: ['atendente'], procedimentosHabilitados: ['ecg'] }).ok, false);
});
test('cada conselho exigido pede um registro; UF e número conferidos', () => {
    assert.equal(C.validarMembro({ papeis: ['medico'] }).ok, false);
    assert.equal(C.validarMembro({ papeis: ['medico'], registros: [{ conselho: 'CRO', numero: '1', uf: 'SP' }] }).ok, false);
    assert.equal(C.validarMembro({ papeis: ['odonto'], registros: [{ conselho: 'CRO', numero: '1', uf: 'XX' }] }).ok, false);
    const r = C.validarMembro({ papeis: ['medico'], registros: [crm] });
    assert.ok(r.ok); assert.deepEqual(r.membro.registros, [{ conselho: 'CRM', numero: '12345', uf: 'CE' }]);
    assert.ok(C.validarMembro({ papeis: ['medico'], registro: crm }).ok, 'formato antigo (objeto único) continua valendo');
});
test('vários papéis: admin + médico + dentista, cada um com seu registro', () => {
    const base = { papeis: ['odonto', 'admin', 'medico'] };
    assert.equal(C.validarMembro({ ...base, registros: [crm] }).ok, false, 'falta o CRO');
    const r = C.validarMembro({ ...base, registros: [crm, { conselho: 'CRO', numero: '7', uf: 'SP' }] });
    assert.ok(r.ok); assert.deepEqual(r.membro.papeis, ['admin', 'medico', 'odonto']);
    assert.deepEqual(r.membro.registros.map((x) => x.conselho), ['CRM', 'CRO']);
});
test('enfermeiro + técnico: um COREN só; procedimentos de qualquer papel que registra', () => {
    const r = C.validarMembro({ papeis: ['enfermeiro', 'tecnico_enf'], registros: [coren], procedimentosHabilitados: ['ecg', 'curativo', 'ecg'] });
    assert.ok(r.ok); assert.equal(r.membro.registros.length, 1); assert.deepEqual(r.membro.procedimentosHabilitados, ['ecg', 'curativo']);
    assert.equal(C.validarMembro({ papeis: ['tecnico_enf'], registros: [coren], procedimentosHabilitados: ['cirurgia'] }).ok, false);
    assert.ok(C.podeRegistrarProcedimento(r.membro, 'ecg'));
    assert.equal(C.podeRegistrarProcedimento(r.membro, 'coleta_sangue'), false);
    assert.equal(C.podeRegistrarProcedimento({ ...r.membro, ativo: false }, 'ecg'), false);
});
test('admin + atendente: procedimentos não valem (nenhum papel registra)', () => {
    assert.ok(C.validarMembro({ papeis: ['admin', 'atendente'] }).ok);
    assert.equal(C.validarMembro({ papeis: ['admin', 'atendente'], procedimentosHabilitados: ['ecg'] }).ok, false);
});
test('papel inválido e último admin', () => {
    assert.equal(C.validarMembro({ papeis: ['dono'] }).ok, false);
    assert.equal(C.validarMembro({ papeis: [] }).ok, false);
    const ms = [{ uid: 'a', papeis: ['admin'], ativo: true }, { uid: 'b', papeis: ['medico'], ativo: true }];
    assert.equal(C.deixariaSemAdmin(ms, 'a', { ativo: false }), true);
    assert.equal(C.deixariaSemAdmin(ms, 'b', { ativo: false }), false);
    assert.equal(C.deixariaSemAdmin([...ms, { uid: 'c', papeis: ['admin', 'medico'], ativo: true }], 'a', { ativo: false }), false);
});

test('salasIds: lista sem repetição, ids válidos, no máximo 30', () => {
    const base = { papeis: ['medico'], registros: [crm] };
    assert.deepEqual(C.validarMembro({ ...base, salasIds: ['a1', 'a1', 'b-2'] }).membro.salasIds, ['a1', 'b-2']);
    assert.deepEqual(C.validarMembro(base).membro.salasIds, []);
    assert.equal(C.validarMembro({ ...base, salasIds: ['a/b'] }).ok, false);
    assert.equal(C.validarMembro({ ...base, salasIds: Array.from({ length: 31 }, (_, i) => 's' + i) }).ok, false);
});

test('especialidades: lista ou texto por vírgula, sem repetição, até 10; `especialidade` = primeira', () => {
    const base = { papeis: ['medico'], registros: [crm] };
    const m = C.validarMembro({ ...base, especialidades: 'Reumatologia, clínica médica; reumatologia' }).membro;
    assert.deepEqual(m.especialidades, ['Reumatologia', 'clínica médica']);
    assert.equal(m.especialidade, 'Reumatologia');
    assert.deepEqual(C.validarMembro({ ...base, especialidade: 'Cardiologia' }).membro.especialidades, ['Cardiologia']);   // campo antigo
    const vazio = C.validarMembro(base).membro;
    assert.deepEqual(vazio.especialidades, []); assert.equal(vazio.especialidade, '');
    assert.equal(C.validarMembro({ ...base, especialidades: Array.from({ length: 11 }, (_, i) => 'e' + i) }).ok, false);
});
