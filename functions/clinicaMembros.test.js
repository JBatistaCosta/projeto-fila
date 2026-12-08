const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('./clinicaMembros.js');

test('atendente: sem registro nem procedimentos', () => {
    const r = C.validarMembro({ papel: 'atendente' });
    assert.ok(r.ok); assert.equal(r.membro.registro, null); assert.deepEqual(r.membro.procedimentosHabilitados, []);
    assert.equal(C.validarMembro({ papel: 'atendente', procedimentosHabilitados: ['ecg'] }).ok, false);
});
test('registro exige conselho certo, número e UF', () => {
    assert.equal(C.validarMembro({ papel: 'medico' }).ok, false);
    assert.equal(C.validarMembro({ papel: 'medico', registro: { conselho: 'CRO', numero: '1', uf: 'SP' } }).ok, false);
    assert.equal(C.validarMembro({ papel: 'odonto', registro: { conselho: 'CRO', numero: '12345', uf: 'XX' } }).ok, false);
    const r = C.validarMembro({ papel: 'medico', registro: { conselho: 'crm', numero: '12.345', uf: 'ce' } });
    assert.ok(r.ok); assert.deepEqual(r.membro.registro, { conselho: 'CRM', numero: '12345', uf: 'CE' });
});
test('técnico: procedimentos habilitados do catálogo, sem repetição', () => {
    const base = { papel: 'tecnico_enf', registro: { conselho: 'COREN', numero: '99', uf: 'CE' } };
    const r = C.validarMembro({ ...base, procedimentosHabilitados: ['ecg', 'curativo', 'ecg'] });
    assert.ok(r.ok); assert.deepEqual(r.membro.procedimentosHabilitados, ['ecg', 'curativo']);
    assert.equal(C.validarMembro({ ...base, procedimentosHabilitados: ['cirurgia'] }).ok, false);
    assert.ok(C.podeRegistrarProcedimento(r.membro, 'ecg'));
    assert.equal(C.podeRegistrarProcedimento(r.membro, 'coleta_sangue'), false);
    assert.equal(C.podeRegistrarProcedimento({ ...r.membro, ativo: false }, 'ecg'), false);
});
test('papel inválido e último admin', () => {
    assert.equal(C.validarMembro({ papel: 'dono' }).ok, false);
    const ms = [{ uid: 'a', papeis: ['admin'], ativo: true }, { uid: 'b', papeis: ['medico'], ativo: true }];
    assert.equal(C.deixariaSemAdmin(ms, 'a', { ativo: false }), true);
    assert.equal(C.deixariaSemAdmin(ms, 'b', { ativo: false }), false);
    assert.equal(C.deixariaSemAdmin([...ms, { uid: 'c', papeis: ['admin', 'medico'], ativo: true }], 'a', { ativo: false }), false);
});
test('dono que também é médico: admin + medico; dois clínicos não', () => {
    const reg = { conselho: 'CRM', numero: '1', uf: 'CE' };
    const r = C.validarMembro({ papeis: ['admin', 'medico'], registro: reg });
    assert.ok(r.ok); assert.deepEqual(r.membro.papeis, ['admin', 'medico']);
    assert.equal(C.validarMembro({ papeis: ['admin', 'medico'] }).ok, false, 'médico exige CRM');
    assert.equal(C.validarMembro({ papeis: ['medico', 'odonto'], registro: reg }).ok, false);
    assert.ok(C.validarMembro({ papeis: ['admin'] }).ok);
});
