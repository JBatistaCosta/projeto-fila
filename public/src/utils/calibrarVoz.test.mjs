import test from 'node:test';
import assert from 'node:assert/strict';
import { itensCalibracao, avaliarOuvido, apelidosDaCalibracao, IDS_CALIBRACAO } from './calibrarVoz.js';

const item = (id) => itensCalibracao().find((x) => x.id === id);
test('lista de calibração: todos os ids existem no catálogo, com sigla', () => {
    const l = itensCalibracao();
    assert.equal(l.length, IDS_CALIBRACAO.length);
    assert.ok(l.every((x) => x.sigla && x.nome));
    assert.equal(item('tsh').sigla, 'tsh');
});

test('avaliarOuvido: ok quando o texto já vira o exame; sugere apelido quando não', () => {
    assert.equal(avaliarOuvido(item('hdl'), 'hdl').estado, 'ok');
    assert.equal(avaliarOuvido(item('creatinina'), 'creatinina').estado, 'ok');
    assert.equal(avaliarOuvido(item('tsh'), 'tê ésse agá').estado, 'ok');   // letras já conhecidas
    assert.equal(avaliarOuvido(item('hb'), 'a gata bê').estado, 'ok');   // "a gata" é apelido padrão de agá
    const s = avaliarOuvido(item('ferritina'), 'ferri tina');
    assert.deepEqual([s.estado, s.fala, s.escrito], ['sugerir', 'ferri tina', 'ferritina']);
    assert.equal(avaliarOuvido(item('hb'), '').estado, 'vazio');
    assert.equal(avaliarOuvido(item('hb'), 'x'.repeat(60)).estado, 'longo');
});

test('apelidosDaCalibracao: junta, não repete e descarta fala ambígua', () => {
    const t = [
        { estado: 'sugerir', fala: 'a gata', escrito: 'hb' }, { estado: 'sugerir', fala: 'a gata', escrito: 'hb' }, { estado: 'ok' },
        { estado: 'sugerir', fala: 'te ge', escrito: 'tgo' }, { estado: 'sugerir', fala: 'te ge', escrito: 'tgp' },
    ];
    assert.deepEqual(apelidosDaCalibracao(t), [{ fala: 'a gata', escrito: 'hb' }]);
});
