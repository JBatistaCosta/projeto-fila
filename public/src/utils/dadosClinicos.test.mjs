// Rodar com: node --test public/src/utils/dadosClinicos.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarDado, normalizarDados, sincronizarDadosClinicos, registrarDado, mudarSituacao, removerDado, alergiasEmTexto } from './dadosClinicos.js';
import { normalizarPaciente } from './pacientesMedico.js';

test('registro limpo: sem nome não existe; situação e tipo inválidos viram padrão; "fim" só se resolvida', () => {
    assert.equal(normalizarDado({ nome: '  ' }), null);
    const d = normalizarDado({ nome: ' Dipirona ', tipo: 'x', situacao: 'y', fim: '2026-01-01' });
    assert.deepEqual([d.tipo, d.nome, d.situacao, d.fim], ['alergia', 'Dipirona', 'ativa', '']);
    assert.equal(normalizarDado({ nome: 'A', situacao: 'resolvida', fim: '2026-01-01' }).fim, '2026-01-01');
});
test('lista sem repetir tipo+nome (sem acento e caixa); alergias primeiro, ativas antes de resolvidas', () => {
    const l = normalizarDados([{ tipo: 'comorbidade', nome: 'Hipertensão' }, { nome: 'Penicilina', situacao: 'resolvida' }, { nome: 'dipirona' }, { nome: 'DIPIRONA' }, { nome: 'Látex', situacao: 'latente' }]);
    assert.deepEqual(l.map((d) => d.nome), ['dipirona', 'Látex', 'Penicilina', 'Hipertensão']);
});
test('cadastro antigo: alergias do texto entram sem data, ativas', () => {
    const r = sincronizarDadosClinicos({ allergies: 'dipirona, penicilina' }, '2026-12-05');
    assert.deepEqual(r.dadosClinicos.map((d) => [d.nome, d.situacao, d.data]), [['dipirona', 'ativa', ''], ['penicilina', 'ativa', '']]);
    assert.equal(r.allergies, 'dipirona, penicilina');
});
test('já estruturado: nome novo no texto entra com a data de hoje; nome que sumiu do texto vira resolvida (não some); resolvida digitada volta a ativa', () => {
    const base = normalizarDados([{ nome: 'dipirona', data: '2020-01-01' }, { nome: 'penicilina', data: '2021-01-01' }, { nome: 'látex', situacao: 'resolvida', fim: '2024-01-01' }]);
    const a = sincronizarDadosClinicos({ dadosClinicos: base, allergies: 'dipirona, sulfa' }, '2026-12-05');
    const por = Object.fromEntries(a.dadosClinicos.map((d) => [d.nome, d]));
    assert.equal(por.sulfa.data, '2026-12-05'); assert.equal(por.penicilina.situacao, 'resolvida'); assert.equal(por.penicilina.fim, '2026-12-05'); assert.equal(por.penicilina.data, '2021-01-01');
    assert.equal(a.allergies, 'dipirona, sulfa');
    const b = sincronizarDadosClinicos({ dadosClinicos: base, allergies: 'dipirona, penicilina, látex' }, '2026-12-05');
    assert.equal(b.dadosClinicos.find((d) => d.nome === 'látex').situacao, 'ativa');
});
test('comorbidade não entra no texto de alergias; latente entra (alerta por segurança); resolvida não', () => {
    const l = normalizarDados([{ tipo: 'comorbidade', nome: 'Asma' }, { nome: 'Látex', situacao: 'latente' }, { nome: 'Dipirona', situacao: 'resolvida' }]);
    assert.equal(alergiasEmTexto(l), 'Látex');
    assert.equal(sincronizarDadosClinicos({ dadosClinicos: l, allergies: 'Látex' }).dadosClinicos.length, 3);
});
test('registrar, mudar situação e remover', () => {
    let l = registrarDado([], { tipo: 'comorbidade', nome: 'Diabetes tipo 2', data: '2015-03-01' });
    l = registrarDado(l, { nome: 'Dipirona', data: '2020-01-01' });
    assert.deepEqual(l.map((d) => d.nome), ['Dipirona', 'Diabetes tipo 2']);
    l = mudarSituacao(l, 0, 'resolvida', '2026-12-05');
    assert.deepEqual([l[0].nome, l[0].situacao, l[0].fim], ['Dipirona', 'resolvida', '2026-12-05']);
    assert.equal(removerDado(l, 0).length, 1);
});
test('normalizarPaciente: texto de alergias vem da lista; paciente antigo migra sem perder nada', () => {
    const p = normalizarPaciente({ name: 'Ana', allergies: 'Dipirona; penicilina' });
    assert.equal(p.allergies, 'Dipirona, penicilina'); assert.equal(p.dadosClinicos.length, 2);
    const q = normalizarPaciente({ ...p, dadosClinicos: mudarSituacao(p.dadosClinicos, 0, 'resolvida', '2026-12-05'), allergies: 'penicilina' });
    assert.equal(q.allergies, 'penicilina');
});
