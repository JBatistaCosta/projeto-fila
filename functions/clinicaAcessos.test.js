const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('./clinicaAcessos.js');

test('ação da gravação: criou, editou, arquivou, reativou, apagado ignorado', () => {
    assert.equal(A.acaoDaGravacao(null, { name: 'A' }), 'criou');
    assert.equal(A.acaoDaGravacao({ name: 'A', arquivado: false }, { name: 'B', arquivado: false }), 'editou');
    assert.equal(A.acaoDaGravacao({ arquivado: false }, { arquivado: true }), 'arquivou');
    assert.equal(A.acaoDaGravacao({ arquivado: true }, { arquivado: false }), 'reativou');
    assert.equal(A.acaoDaGravacao({ arquivado: true, atualizadoEm: 1 }, { arquivado: true, atualizadoEm: 2 }), 'editou');
    assert.equal(A.acaoDaGravacao({ name: 'A' }, null), null);
});
test('linha do log: só quem, o quê e qual paciente (sem conteúdo)', () => {
    const l = A.linhaDeLog({ acao: 'criou', uid: 'u1', pacienteId: 'p1', nomePaciente: 'Maria' });
    assert.deepEqual(Object.keys(l).sort(), ['acao', 'paciente', 'pacienteId', 'uid']);
    assert.throws(() => A.linhaDeLog({ acao: 'xx' }));
});
test('abertura de ficha é uma ação válida do log', () => {
    assert.ok(A.ACOES.includes('abriu'));
    assert.equal(A.linhaDeLog({ acao: 'abriu', uid: 'u', pacienteId: 'p', nomePaciente: 'X' }).acao, 'abriu');
});

test('só temAlergia mudou: sem linha de log (a Function clínica já registra)', () => {
    const { acaoDaGravacao } = require('./clinicaAcessos');
    assert.equal(acaoDaGravacao({ name: 'A', temAlergia: false, atualizadoPor: 'u' }, { name: 'A', temAlergia: true, atualizadoPor: 'u' }), null);
    assert.equal(acaoDaGravacao({ name: 'A', temAlergia: false }, { name: 'B', temAlergia: true }), 'editou');
});
