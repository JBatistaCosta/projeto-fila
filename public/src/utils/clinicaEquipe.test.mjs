import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as E from './clinicaEquipe.js';

const S = createRequire(import.meta.url)('../../../functions/clinicaMembros.js');

test('paridade com o servidor: papéis, conselhos e procedimentos', () => {
    assert.deepEqual(E.PAPEIS, S.PAPEIS);
    assert.deepEqual(E.PROCEDIMENTOS, S.PROCEDIMENTOS);
    assert.deepEqual(E.CONSELHO_DO_PAPEL, S.CONSELHO_DO_PAPEL);
    for (const p of E.PROCEDIMENTOS) assert.ok(E.ROTULO_PROCEDIMENTO[p], p);
    for (const p of E.PAPEIS) assert.ok(E.ROTULO_PAPEL[p], p);
});

test('pedido de cada papel passa pela validação do servidor', () => {
    const casos = [
        { papel: 'atendente' },
        { admin: true },
        { admin: true, papel: 'medico', numero: '12.345', uf: 'ce' },
        { papel: 'odonto', numero: '77', uf: 'SP' },
        { papel: 'tecnico_enf', numero: '9', uf: 'CE', procedimentos: ['ecg', 'curativo', 'ecg', 'xx'] },
        { papel: 'enfermeiro', numero: '9', uf: 'CE', procedimentos: ['coleta_sangue'] },
    ];
    for (const f of casos) {
        const p = E.montarPedido(f);
        assert.deepEqual(E.validarPedido(p), [], JSON.stringify(f));
        const r = S.validarMembro(p);
        assert.ok(r.ok, JSON.stringify(f) + ' ' + r.erro);
    }
    const t = E.montarPedido({ papel: 'tecnico_enf', numero: '9', uf: 'CE', procedimentos: ['ecg', 'curativo', 'ecg', 'xx'] });
    assert.deepEqual(t.procedimentosHabilitados, ['ecg', 'curativo']);
});

test('atendente não leva registro nem procedimentos mesmo que o formulário traga', () => {
    const p = E.montarPedido({ papel: 'atendente', numero: '1', uf: 'CE', procedimentos: ['ecg'] });
    assert.equal(p.registro, null); assert.deepEqual(p.procedimentosHabilitados, []);
});

test('validação: papel, registro, UF e e-mail', () => {
    assert.deepEqual(E.validarPedido(E.montarPedido({})), ['Escolha o papel da pessoa.']);
    const m = E.montarPedido({ papel: 'medico' });
    assert.equal(E.validarPedido(m).length, 2);
    assert.match(E.validarPedido(E.montarPedido({ papel: 'atendente' }), { novo: true, email: 'x' })[0], /e-mail/);
    assert.deepEqual(E.validarPedido(E.montarPedido({ papel: 'atendente' }), { novo: true, email: 'a@b.com' }), []);
});

test('ordem da equipe, rótulos e textos', () => {
    const eq = [
        { uid: '1', nome: 'Zeca', papeis: ['atendente'], ativo: true },
        { uid: '2', nome: 'Ana', papeis: ['medico'], ativo: false },
        { uid: '3', nome: 'Bia', papeis: ['admin', 'medico'], ativo: true },
        { uid: '4', nome: 'Caio', papeis: ['tecnico_enf'], ativo: true },
    ];
    assert.deepEqual(E.ordenarEquipe(eq).map((m) => m.uid), ['3', '4', '1', '2']);
    assert.equal(E.rotuloPapeis(['admin', 'medico']), 'Administrador + Médico');
    assert.equal(E.papelPrincipal(['admin', 'medico']), 'medico');
    assert.equal(E.textoRegistro({ conselho: 'CRM', numero: '123', uf: 'CE' }), 'CRM 123/CE');
    assert.equal(E.textoProcedimentos(['ecg', 'curativo']), 'ECG, Curativo');
    assert.equal(E.ehAdmin({ papeis: ['admin'], ativo: false }), false);
});
