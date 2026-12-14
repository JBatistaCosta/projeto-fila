import test from 'node:test';
import assert from 'node:assert/strict';
import { itensCalibracao, avaliarOuvido, apelidosDaCalibracao, IDS_CALIBRACAO, FRASES_CALIBRACAO, avaliarFrase, apelidosDasFrases, exportarCalibracao } from './calibrarVoz.js';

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

test('6 frases: todas têm itens lidos pelo leitor', () => {
    assert.equal(FRASES_CALIBRACAO.length, 6);
    for (const f of FRASES_CALIBRACAO) assert.ok(avaliarFrase(f, f.escrito).total >= 2, f.id);
});

test('avaliarFrase: ok, parcial com apelido sugerido e vazio', () => {
    const f = FRASES_CALIBRACAO.find((x) => x.id === 'hemograma');
    const falado = 'hemoglobina treze vírgula dois hematócrito trinta e oito vírgula cinco vcm oitenta e nove';
    assert.equal(avaliarFrase(f, falado).estado, 'ok');
    const r = avaliarFrase(f, 'hemoglobina treze vírgula dois emá tocrito trinta e oito vírgula cinco vcm oitenta e nove');
    assert.equal(r.estado, 'parcial');
    assert.ok(r.certos < r.total);
    assert.deepEqual(r.sugestoes.map((s) => s.escrito), ['hematocrito']);
    assert.equal(avaliarFrase(f, '').estado, 'vazio');
});

test('exportarCalibracao: só texto e contagens', () => {
    const f = FRASES_CALIBRACAO[0];
    const j = JSON.parse(exportarCalibracao([avaliarFrase(f, 'hemoglobina treze vírgula dois emá tocrito trinta e oito vírgula cinco vcm oitenta e nove')]));
    assert.equal(j.frases.length, 6);
    assert.deepEqual(apelidosDasFrases([avaliarFrase(f, 'hemoglobina treze vírgula dois emá tocrito trinta e oito vírgula cinco vcm oitenta e nove')]).map((a) => a.escrito), ['hematocrito']);
});

test('titulação falada vira fração', () => {
    const f = FRASES_CALIBRACAO.find((x) => x.id === 'titulos');
    assert.equal(avaliarFrase(f, 'fan um sobre cento e sessenta vdrl um sobre oito inr um vírgula um').estado, 'ok');
});
