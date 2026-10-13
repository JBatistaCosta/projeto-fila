// Rodar com: node --test public/src/utils/controlType.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveControlType as r, getTipoReceita as tipo, exigeReceitaEspecial, getTarjaInfo as tarja, isSystemicAntimicrobial as anti, getListaCode, getReceitaBadge } from './controlType.js';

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

test('retenção: pelo texto da tarja', () => {
    assert.equal(tipo('Tarja Vermelha - venda com retenção da receita').label, 'Receita com Retenção');
});

test('listas da Portaria 344/98 → tipo de receita', () => {
    for (const l of ['A1', 'A2', 'A3']) assert.equal(tipo(l).label, 'Notificação de Receita A');
    for (const l of ['B1', 'B2']) assert.equal(tipo(l).label, 'Notificação de Receita B');
    for (const l of ['C2', 'C3']) assert.equal(tipo(l).label, 'Notificação de Receita Especial');
    for (const l of ['C1', 'C4', 'C5']) assert.equal(tipo(l).label, 'Receita de Controle Especial');
    assert.equal(tipo('Lista B1 - psicotrópicos').label, 'Notificação de Receita B');
    assert.equal(tipo('D1').label, 'Receituário Simples');      // D1/D2 ficam como antes
    assert.equal(tipo('A2').retained, true);
});

test('exigeReceitaEspecial: listas A, B, C e tarja preta', () => {
    for (const l of ['A1', 'B2', 'C1', 'C3', 'C5', 'Tarja Preta']) assert.equal(exigeReceitaEspecial(l), true, l);
    for (const l of ['D1', 'Tarja Vermelha', 'ISENTO', '', 'AM']) assert.equal(exigeReceitaEspecial(l), false, l);
});

test('demais tipos de receita não mudam', () => {
    assert.equal(tipo('Tarja Preta').label, 'Receita de Controle Especial');
    assert.equal(tipo('C1').label, 'Receita de Controle Especial');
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
    assert.equal(tipo('C3', 'J01 - Antibacterianos').label, 'Notificação de Receita Especial');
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
    assert.equal(c3.label, 'Notificação de Receita Especial');
    assert.match(c3.title, /Lista C3 \(Portaria 344\/98\) · Notificação de Receita Especial \(a farmácia retém a receita\)/);
    const b1 = getReceitaBadge('B1');
    assert.equal(b1.text, 'B1');
    assert.equal(b1.label, 'Notificação de Receita B');
    assert.match(b1.title, /Lista B1 \(Portaria 344\/98\) · Notificação de Receita B/);
    assert.match(b1.cls, /blue/);
    assert.match(getReceitaBadge('A2').cls, /yellow/);
    assert.equal(getReceitaBadge('Tarja Vermelha').text, 'Receituário Simples');
    assert.equal(getReceitaBadge('Tarja Vermelha', 'J01 - Antibacterianos Sistêmicos').text, 'Receita Antimicrobiano');
    assert.equal(getReceitaBadge('').text, 'Receituário Simples');
});

// ── resolveControlType: lista da Portaria 344 pelo princípio ativo (a CMED só informa a tarja) ──
import { resolveControlType as _resolve, getListaCode as _lista, getTipoReceita as _tipo, getReceitaBadge as _badge, exigeReceitaEspecial as _exige } from './controlType.js';

test('resolveControlType: sibutramina "Tarja Vermelha" da CMED passa a B2 → Notificação de Receita B', () => {
    const sibus = { trade_name: 'Sibus', name: 'Cloridrato De Sibutramina Monoidratado', form: 'Cápsula Dura', control_type: 'Tarja Vermelha', therapeutic_class: 'A08A - Preparações Antiobesidade, Exceto Os Dietéticos' };
    const ct = _resolve(sibus);
    assert.equal(_lista(ct), 'B2');
    assert.equal(_tipo(ct, sibus.therapeutic_class).label, 'Notificação de Receita B');
    assert.equal(_badge(ct).text, 'B2');
    assert.equal(_exige(ct), true);
    assert.match(ct, /Tarja Vermelha/);       // a tarja da CMED é preservada
});

test('resolveControlType: trazodona (Donaren) é C1 → Receita de Controle Especial', () => {
    const ct = _resolve({ trade_name: 'Donaren', name: 'Cloridrato De Trazodona', control_type: 'Tarja Vermelha' });
    assert.equal(_lista(ct), 'C1');
    assert.equal(_tipo(ct).label, 'Receita de Controle Especial');
});

test('resolveControlType: negativos — simples continua simples; lista do catálogo nunca é trocada', () => {
    const dip = _resolve({ name: 'Dipirona Sódica', control_type: 'Tarja Vermelha' });
    assert.equal(dip, 'Tarja Vermelha');
    assert.equal(_tipo(dip).label, 'Receituário Simples');
    assert.equal(_resolve({ name: 'Cloridrato De Sibutramina', control_type: 'B1' }), 'B1');   // o catálogo manda
    assert.equal(_resolve({ name: 'Paracetamol' }), '');
    assert.equal(_resolve(null), '');
});

test('resolveControlType: ISENTO/sem tarja contradiz a lista; catálogo local (tarja) também recebe a lista', () => {
    assert.equal(_resolve({ name: 'Fluoxetina', control_type: 'ISENTO' }), 'C1');
    assert.equal(_lista(_resolve({ name: 'Clonazepam', tarja: 'preta' })), 'B1');
    assert.equal(_resolve({ name: 'Dipirona', tarja: 'livre' }), 'ISENTO');
});

test('resolveControlType: antimicrobiano segue por classe terapêutica (sem lista da Portaria 344)', () => {
    const ct = _resolve({ name: 'Amoxicilina', control_type: 'Tarja Vermelha' });
    assert.equal(_tipo(ct, 'J01C1 - Penicilinas').label, 'Receita Antimicrobiano');
});
