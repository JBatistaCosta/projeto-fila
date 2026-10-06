// Rodar com: node --test public/src/utils/controlType.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveControlType as r, getTipoReceita as tipo, getTarjaInfo as tarja } from './controlType.js';

test('control_type (global/favorito) tem prioridade', () => {
    assert.equal(r({ control_type: 'Tarja Preta', tarja: 'livre' }), 'Tarja Preta');
    assert.equal(r({ control_type: ' C1 ' }), 'C1');
});

test('tarja do catálogo local é convertida', () => {
    assert.equal(r({ tarja: 'vermelha' }), 'Tarja Vermelha');
    assert.equal(r({ tarja: 'Preta' }), 'Tarja Preta');
    assert.equal(r({ tarja: 'amarela' }), 'Tarja Amarela');
    assert.equal(r({ tarja: 'azul' }), 'Tarja Azul');
    assert.equal(r({ tarja: 'livre' }), 'ISENTO');
});

test('valor local desconhecido é preservado; ausência devolve vazio', () => {
    assert.equal(r({ tarja: 'especial-x' }), 'especial-x');
    assert.equal(r({}), '');
    assert.equal(r(null), '');
});

test('tarja vermelha comum: receituário simples, sem retenção', () => {
    assert.equal(tipo('Tarja Vermelha').label, 'Receituário Simples');
    assert.equal(tipo('TARJA VERMELHA').label, 'Receituário Simples');
    assert.equal(tipo('Tarja Vermelha sob restrição hospitalar').label, 'Receituário Simples');
});

test('retenção: só quando o texto diz ou nas listas C3, C4 e C5', () => {
    assert.equal(tipo('Tarja Vermelha - venda com retenção da receita').label, 'Receita com Retenção');
    assert.equal(tipo('C3').label, 'Receita com Retenção');
    assert.equal(tipo('C4').label, 'Receita com Retenção');
    assert.equal(tipo('C5').label, 'Receita com Retenção');
});

test('demais tipos de receita não mudam', () => {
    assert.equal(tipo('Tarja Preta').label, 'Receita de Controle Especial');
    assert.equal(tipo('C1').label, 'Receita de Controle Especial');
    assert.equal(tipo('C2').label, 'Receita de Controle Especial');
    assert.equal(tipo('Tarja Amarela').label, 'Receita Antimicrobiano');
    assert.equal(tipo('ANTIMICROBIANO').label, 'Receita Antimicrobiano');
    assert.equal(tipo('ISENTO').label, 'Receituário Simples');
    assert.equal(tipo('').label, 'Receituário Simples');
    assert.equal(tipo('Tarja Azul').label, 'Receituário Simples');
});

test('getTarjaInfo continua igual', () => {
    assert.equal(tarja('Tarja Vermelha').label, 'Tarja Vermelha');
    assert.equal(tarja('Tarja Preta').label, 'Tarja Preta');
    assert.equal(tarja('').label, 'Sem Tarja');
    assert.equal(tarja(' Xyz ').label, 'Xyz');
});
