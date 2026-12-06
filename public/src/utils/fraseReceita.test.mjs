import test from 'node:test';
import assert from 'node:assert/strict';
import { pareceReceita } from './fraseReceita.js';

test('prescrição de verdade passa', () => {
    assert.ok(pareceReceita('Adultos e crianças a partir de 12 anos: 2 comprimidos de Bactrim a cada 12 horas.'));
    assert.ok(pareceReceita('Para o tratamento da osteoartrite: a dose recomendada é de 60 mg uma vez ao dia.'));
    assert.ok(pareceReceita('1ª semana: 1,25 mg uma vez ao dia; 2ª semana: 2,5 mg uma vez ao dia.'));
    assert.ok(pareceReceita('Tomar 500 mg de 6 em 6 horas por 7 dias.') || pareceReceita('500 mg a cada 6 horas por 7 dias.'));
});

test('número por extenso também vale como dose', () => {
    assert.ok(pareceReceita('Para a prevenção das deficiências de vitaminas: duas gotas ao dia.'));
    assert.ok(pareceReceita('A dose usual é de um comprimido tomado uma vez por dia por via oral.'));
});

test('frase explicativa ou de estudo não passa', () => {
    assert.ok(!pareceReceita('Os comprimidos de 0,5 mg facilitam a administração de doses mais baixas para adultos.'));
    assert.ok(!pareceReceita('Em 15% dos pacientes do grupo 40 mg houve resposta.'));
    assert.ok(!pareceReceita('O tratamento deve ser descontinuado gradativamente.'));
});
