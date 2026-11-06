import test from 'node:test';
import assert from 'node:assert/strict';
import { idadeParaTexto } from './idade.js';

const hoje = { year: 2026, month: 11, day: 6 };
const idade = (n) => idadeParaTexto(n, hoje);

test('idade: concordância e precisão por faixa', () => {
    assert.equal(idade('2026-11-06'), '0 dias');
    assert.equal(idade('2026-11-05'), '1 dia');
    assert.equal(idade('2026-10-30'), '7 dias');
    assert.equal(idade('2026-10-06'), '1 mês');
    assert.equal(idade('2026-10-01'), '1 mês e 5 dias');
    assert.equal(idade('2026-05-06'), '6 meses');
    assert.equal(idade('2025-11-07'), '11 meses e 30 dias');
    assert.equal(idade('2025-11-06'), '1 ano');
    assert.equal(idade('2025-05-11'), '1 ano e 5 meses');
    assert.equal(idade('2025-05-06'), '1 ano e 6 meses');
    assert.equal(idade('2024-11-06'), '2 anos');
    assert.equal(idade('2022-05-06'), '4 anos e 6 meses');
    assert.equal(idade('2021-05-06'), '5 anos');
    assert.equal(idade('2020-02-10'), '6 anos');
});

test('idade: data inválida ou futura', () => {
    assert.equal(idade(''), '');
    assert.equal(idade('abc'), '');
    assert.equal(idade('2027-01-01'), '');
});

test('idade: virada de mês usa os dias do mês anterior', () => {
    assert.equal(idadeParaTexto('2026-01-31', { year: 2026, month: 3, day: 1 }), '1 mês e 1 dia');
});
