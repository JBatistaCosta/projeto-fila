// Rodar com: node --test public/src/utils/controlType.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveControlType as r, getTipoReceita as tipo, getTarjaInfo as tarja, isSystemicAntimicrobial as anti, getListaCode, getReceitaBadge } from './controlType.js';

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

test('antimicrobiano sistêmico: códigos J01 e J1x', () => {
    assert.equal(anti('J01C1 - Penicilinas'), true);
    assert.equal(anti('J01 - Antibacterianos de uso sistêmico'), true);
    assert.equal(anti('J1A - Tetraciclinas'), true);
    assert.equal(anti('J1C1 - Penicilinas de amplo espectro'), true);
});

test('antimicrobiano sistêmico: por descrição, sem tópicos/locais', () => {
    assert.equal(anti('X9 - Antibióticos sistêmicos'), true);
    assert.equal(anti('Antimicrobianos'), true);
    assert.equal(anti('D6A - Antibióticos e quimioterápicos tópicos'), false);
    assert.equal(anti('S1A - Antibióticos oftálmicos'), false);
    assert.equal(anti('J01 - Antibacterianos para uso tópico'), false);
});

test('não antimicrobianos', () => {
    assert.equal(anti('N2B1 - Analgésicos não narcóticos'), false);
    assert.equal(anti('J05 - Antivirais'), false);
    assert.equal(anti(''), false);
    assert.equal(anti(null), false);
});

test('tarja vermelha + antimicrobiano sistêmico: receita antimicrobiano (retenção)', () => {
    assert.equal(tipo('Tarja Vermelha', 'J01C1 - Penicilinas').label, 'Receita Antimicrobiano');
    assert.equal(tipo('Tarja Vermelha', 'N2B1 - Analgésicos').label, 'Receituário Simples');
    assert.equal(tipo('Tarja Vermelha', 'D6A - Antibióticos tópicos').label, 'Receituário Simples');
    assert.equal(tipo('Tarja Vermelha').label, 'Receituário Simples');
});

test('antimicrobiano não muda os outros tipos', () => {
    assert.equal(tipo('Tarja Preta', 'J01 - Antibacterianos').label, 'Receita de Controle Especial');
    assert.equal(tipo('ISENTO', 'J01 - Antibacterianos').label, 'Receituário Simples');
    assert.equal(tipo('C3', 'J01 - Antibacterianos').label, 'Receita com Retenção');
});

// ── Badge do tipo de receita: lista da Portaria 344/98 ─────────────────────


test('getListaCode: reconhece A1..D2 em texto livre', () => {
    assert.equal(getListaCode('B1'), 'B1');
    assert.equal(getListaCode('c3'), 'C3');
    assert.equal(getListaCode('Lista A2'), 'A2');
    assert.equal(getListaCode('C1 - Outras substâncias sujeitas a controle especial'), 'C1');
    assert.equal(getListaCode('B2 (Anorexígenos)'), 'B2');
    assert.equal(getListaCode('D1'), 'D1');
});

test('getListaCode: sem código ou código inválido', () => {
    assert.equal(getListaCode(''), '');
    assert.equal(getListaCode(null), '');
    assert.equal(getListaCode('Tarja Vermelha'), '');
    assert.equal(getListaCode('ISENTO'), '');
    assert.equal(getListaCode('AM'), '');
    assert.equal(getListaCode('A9'), '');
    assert.equal(getListaCode('B3'), '');
    assert.equal(getListaCode('MIP'), '');
});

test('getReceitaBadge: mostra o código quando há lista; senão o nome do tipo', () => {
    const c3 = getReceitaBadge('C3');
    assert.equal(c3.text, 'C3');
    assert.equal(c3.label, 'Receita com Retenção');
    assert.match(c3.title, /Lista C3 \(Portaria 344\/98\) · Receita com Retenção/);
    const b1 = getReceitaBadge('B1');
    assert.equal(b1.text, 'B1');
    assert.equal(b1.label, '');                       // tipo da lista B ainda não é afirmado
    assert.equal(b1.title, 'Lista B1 (Portaria 344/98)');
    assert.match(b1.cls, /blue/);
    assert.match(getReceitaBadge('A2').cls, /yellow/);
    assert.equal(getReceitaBadge('Tarja Vermelha').text, 'Receituário Simples');
    assert.equal(getReceitaBadge('Tarja Vermelha', 'J01 - Antibacterianos Sistêmicos').text, 'Receita Antimicrobiano');
    assert.equal(getReceitaBadge('').text, 'Receituário Simples');
});
