import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHorarios } from './dosesPorHorario.js';
import { parseFases } from './fasesPosologia.js';

test('insulina: duas doses em horários diferentes', () => {
    const r = parseFases('6ui sc manhã, 14ui sc noite 30d');
    assert.deepEqual(r.erros, []);
    assert.equal(r.frase, 'Aplicar 6 UI pela manhã e 14 UI à noite, por via subcutânea, todos os dias, por 30 dias.');
    assert.equal(r.horarios.length, 2);
    assert.equal(parseFases('6ui sc manhã + 14 ui noite uc').erros.length, 0);
});
test('mesma dose em vários horários', () => {
    const r = parseFases('8ui sc almoço e jantar 30d');
    assert.deepEqual(r.erros, []);
    assert.match(r.frase, /^Aplicar 8 UI no almoço e no jantar, por via subcutânea/);
    assert.match(parseFases('5ui sc café, almoço e jantar uc').frase, /no café da manhã, no almoço e no jantar/);
});
test('decimais com vírgula não viram dois itens; sem horário não é esse formato', () => {
    assert.equal(parseHorarios('1,5ml vo 8/8h 7d'), null);
    assert.match(parseFases('1,5ml vo manhã, 2ml noite 7d').frase, /1,5 mL pela manhã e 2 mL à noite/);
    assert.equal(parseHorarios('1cp vo 8/8h 7d'), null);
});
test('erros: sem duração, sem horário, com frequência, com ciclo ou fases', () => {
    assert.ok(parseFases('6ui sc manhã + 14ui noite').erros.some((e) => /duração/.test(e)));
    assert.ok(parseFases('6ui sc manhã + 14ui 30d').erros.some((e) => /horário/.test(e)));
    assert.ok(parseFases('6ui sc manhã + 14ui 8/8h 30d').erros.length);
    assert.ok(parseFases('6ui sc manhã + 14ui noite 30d ciclo:21/7x6').erros.length);
    assert.ok(parseFases('6ui sc manhã + 14ui noite 5d > 1ui sc noite 5d').erros.length);
});
