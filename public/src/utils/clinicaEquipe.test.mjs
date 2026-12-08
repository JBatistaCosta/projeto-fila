import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as E from './clinicaEquipe.js';

const S = createRequire(import.meta.url)('../../../functions/clinicaMembros.js');

test('paridade com o servidor: papéis, conselhos e procedimentos', () => {
    assert.deepEqual(E.PAPEIS, S.PAPEIS);
    assert.deepEqual(E.PROCEDIMENTOS, S.PROCEDIMENTOS);
    assert.deepEqual(E.CONSELHO_DO_PAPEL, S.CONSELHO_DO_PAPEL);
    assert.deepEqual(E.PAPEIS_COM_PROCEDIMENTO, S.PAPEIS_COM_PROCEDIMENTO);
    for (const p of E.PROCEDIMENTOS) assert.ok(E.ROTULO_PROCEDIMENTO[p], p);
    for (const p of E.PAPEIS) assert.ok(E.ROTULO_PAPEL[p], p);
});

test('pedido de qualquer combinação passa pela validação do servidor', () => {
    const reg = { CRM: { numero: '12.345', uf: 'ce' }, CRO: { numero: '77', uf: 'SP' }, COREN: { numero: '9', uf: 'CE' } };
    const casos = [
        { papeis: ['atendente'] },
        { papeis: ['admin'] },
        { papeis: ['admin', 'medico'], registros: reg },
        { papeis: ['medico', 'odonto', 'admin'], registros: reg },
        { papeis: ['tecnico_enf', 'atendente'], registros: reg, procedimentos: ['ecg', 'curativo', 'ecg', 'xx'] },
        { papeis: ['enfermeiro', 'tecnico_enf'], registros: reg, procedimentos: ['coleta_sangue'] },
    ];
    for (const f of casos) {
        const p = E.montarPedido(f);
        assert.deepEqual(E.validarPedido(p), [], JSON.stringify(f));
        const r = S.validarMembro(p);
        assert.ok(r.ok, JSON.stringify(f) + ' ' + r.erro);
        assert.deepEqual(r.membro.papeis, p.papeis);
    }
    const t = E.montarPedido({ papeis: ['tecnico_enf'], registros: reg, procedimentos: ['ecg', 'curativo', 'ecg', 'xx'] });
    assert.deepEqual(t.procedimentosHabilitados, ['ecg', 'curativo']);
    assert.deepEqual(t.registros, [{ conselho: 'COREN', numero: '9', uf: 'CE' }]);
});

test('só leva registro dos conselhos exigidos e procedimentos de quem registra', () => {
    const p = E.montarPedido({ papeis: ['atendente'], registros: { CRM: { numero: '1', uf: 'CE' } }, procedimentos: ['ecg'] });
    assert.deepEqual(p.registros, []); assert.deepEqual(p.procedimentosHabilitados, []);
    assert.deepEqual(E.conselhosExigidos(['medico', 'odonto', 'enfermeiro', 'tecnico_enf']), ['CRM', 'CRO', 'COREN']);
});

test('validação: papel, um registro por conselho, UF e e-mail', () => {
    assert.deepEqual(E.validarPedido(E.montarPedido({})), ['Marque pelo menos um papel.']);
    assert.equal(E.validarPedido(E.montarPedido({ papeis: ['medico'] })).length, 1);
    const dois = E.montarPedido({ papeis: ['medico', 'odonto'], registros: { CRM: { numero: '1', uf: 'CE' } } });
    assert.deepEqual(E.validarPedido(dois), ['Informe o número do CRO.']);
    const semUf = E.montarPedido({ papeis: ['medico'], registros: { CRM: { numero: '1', uf: '' } } });
    assert.deepEqual(E.validarPedido(semUf), ['Escolha a UF do CRM.']);
    assert.match(E.validarPedido(E.montarPedido({ papeis: ['atendente'] }), { novo: true, email: 'x' })[0], /e-mail/);
    assert.deepEqual(E.validarPedido(E.montarPedido({ papeis: ['atendente'] }), { novo: true, email: 'a@b.com' }), []);
});

test('membro antigo (um registro só) ainda é exibido', () => {
    assert.equal(E.textoRegistro({ registro: { conselho: 'CRM', numero: '123', uf: 'CE' } }), 'CRM 123/CE');
    assert.equal(E.textoRegistro({ registros: [{ conselho: 'CRM', numero: '1', uf: 'CE' }, { conselho: 'CRO', numero: '2', uf: 'SP' }] }), 'CRM 1/CE · CRO 2/SP');
    assert.equal(E.textoRegistro({ registro: null }), '');
});

test('ordem da equipe, rótulos e textos', () => {
    const eq = [
        { uid: '1', nome: 'Zeca', papeis: ['atendente'], ativo: true },
        { uid: '2', nome: 'Ana', papeis: ['medico'], ativo: false },
        { uid: '3', nome: 'Bia', papeis: ['admin', 'medico'], ativo: true },
        { uid: '4', nome: 'Caio', papeis: ['tecnico_enf'], ativo: true },
    ];
    assert.deepEqual(E.ordenarEquipe(eq).map((m) => m.uid), ['3', '4', '1', '2']);
    assert.equal(E.rotuloPapeis(['admin', 'medico', 'odonto']), 'Administrador + Médico + Dentista');
    assert.equal(E.textoProcedimentos(['ecg', 'curativo']), 'ECG, Curativo');
    assert.equal(E.ehAdmin({ papeis: ['admin'], ativo: false }), false);
});
