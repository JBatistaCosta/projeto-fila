import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHorarios } from './dosesPorHorario.js';
import { parseFases } from './fasesPosologia.js';

test('insulina: duas doses em horários diferentes', () => {
    const r = parseFases('6ui sc manhã, 14ui sc noite 30d');
    assert.deepEqual(r.erros, []);
    assert.equal(r.frase, 'Aplicar 6 UI pela manhã e 14 UI à noite, por via subcutânea, todos os dias, por 30 dias.');
    assert.equal(r.horarios.doses.length, 2);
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

test('chaves { } guardam texto livre sem perder palavras', () => {
    const r = parseFases('1cp vo 8/8h 7d momento{após o almoço} ?{dor ou febre} {Lembrar: não deitar > logo}');
    assert.deepEqual(r.erros, []);
    assert.equal(r.frase, 'Tomar 1 comprimido por via oral, de 8/8 horas, após o almoço, por 7 dias, se dor ou febre. Lembrar: não deitar > logo.');
    assert.match(parseFases('1cp vo 12/12h 5d se {dor, ou Febre}').frase, /se dor, ou Febre\./);
    assert.ok(parseFases('1cp vo 8/8h 5d {sem fechar').desconhecidos.length);
    assert.match(parseFases('6ui sc manhã + 14ui noite uc {aplicar no abdome}').frase, /Aplicar no abdome\.$/);
    assert.ok(parseFases('6ui sc manhã + 14ui noite uc ?{dor}').erros.length);
});

test('horário de relógio e antes/depois de refeição', () => {
    assert.equal(parseFases('6ui sc às 8h + 14ui sc às 20h30 30d').frase, 'Aplicar 6 UI às 8h e 14 UI às 20h30, por via subcutânea, todos os dias, por 30 dias.');
    assert.match(parseFases('6ui sc antes café + 14ui sc antes jantar uc').frase, /6 UI antes do café da manhã e 14 UI antes do jantar/);
    assert.match(parseFases('8ui sc antes 30min almoço e antes jantar uc').frase, /8 UI 30 min antes do almoço e antes do jantar/);
    assert.match(parseFases('8ui sc 08:00, 20:00 uc').frase, /8 UI às 8h e às 20h/);
    // dose única: vira o momento da dose; "8h" sozinho continua sendo "de 8 em 8 horas"
    assert.match(parseFases('1cp vo 24h apos almoço 7d').frase, /24\/24 horas, após o almoço, por 7 dias/);
    assert.match(parseFases('1cp vo 12/12h 08:00 5d').frase, /12\/12 horas, às 8h, por 5 dias/);
    assert.match(parseFases('1cp vo 8h 7d').frase, /de 8\/8 horas/);
});
