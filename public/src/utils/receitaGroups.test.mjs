// Rodar com: node --test public/src/utils/receitaGroups.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS, naturalGroup, canMove, allowedTargets, buildDocuments, normalizeSheets, assignSheet, splitAll, mergeAll } from './receitaGroups.js';

const med = (name, control_type, extra = {}) => ({ name, catalog: control_type === undefined ? null : { control_type, therapeutic_class: extra.tc || '' } });
const obs = (usage) => ({ name: '', usage, isObs: true });
const keys = (docs) => docs.map(d => d.key);
const names = (d) => d.items.map(i => i.name || i.usage);

test('naturalGroup: pelo tipo de receita do medicamento', () => {
    assert.equal(naturalGroup(med('X', 'A2')), 'notifA');
    assert.equal(naturalGroup(med('X', 'B1')), 'notifB');
    assert.equal(naturalGroup(med('X', 'C3')), 'notifEsp');
    assert.equal(naturalGroup(med('X', 'C5')), 'controleEsp');
    assert.equal(naturalGroup(med('X', 'Tarja Preta')), 'controleEsp');
    assert.equal(naturalGroup(med('X', 'Tarja Vermelha', { tc: 'J01C1 - Penicilinas' })), 'antimicrobiano');
    assert.equal(naturalGroup(med('X', 'Tarja Vermelha - venda com retenção da receita')), 'retencao');
    assert.equal(naturalGroup(med('X', 'Tarja Vermelha')), 'simples');
    assert.equal(naturalGroup(med('Digitado à mão')), 'simples');   // sem catálogo
});

test('GROUPS: ordem de risco, chaves únicas, notificações com nota do talonário', () => {
    assert.deepEqual(GROUPS.map(g => g.key), ['notifA', 'notifB', 'notifEsp', 'controleEsp', 'antimicrobiano', 'retencao', 'simples']);
    assert.equal(new Set(GROUPS.map(g => g.key)).size, GROUPS.length);
    for (const k of ['notifA', 'notifB', 'notifEsp']) {
        const g = GROUPS.find(x => x.key === k);
        assert.match(g.title, /^PRESCRIÇÃO PARA NOTIFICAÇÃO DE RECEITA/);
        assert.match(g.note, /Transcrever no talonário oficial/);
    }
    assert.equal(GROUPS.find(g => g.key === 'controleEsp').title, 'RECEITA DE CONTROLE ESPECIAL');
});

test('buildDocuments: um documento por tipo, em ordem de risco', () => {
    const docs = buildDocuments([med('Dipirona', 'Tarja Vermelha'), med('Diazepam', 'B1'), med('Oxandrolona', 'C5'), med('Amoxicilina', 'Tarja Vermelha', { tc: 'J01C1 - Penicilinas' }), med('Vitamina D')]);
    assert.deepEqual(keys(docs), ['notifB', 'controleEsp', 'antimicrobiano', 'simples']);
    assert.deepEqual(names(docs[3]), ['Dipirona', 'Vitamina D']);
});

test('buildDocuments: receita só de simples gera um documento simples', () => {
    const docs = buildDocuments([med('Dipirona', 'Tarja Vermelha'), med('Soro', undefined)]);
    assert.deepEqual(keys(docs), ['simples']);
    assert.equal(docs[0].printType, 'SIMPLES');
    assert.deepEqual(buildDocuments([]), []);
});

test('observações acompanham o medicamento anterior', () => {
    const docs = buildDocuments([med('Dipirona', 'Tarja Vermelha'), obs('obs da dipirona'), med('Diazepam', 'B1'), obs('obs do diazepam')]);
    assert.deepEqual(keys(docs), ['notifB', 'simples']);
    assert.deepEqual(names(docs[0]), ['Diazepam', 'obs do diazepam']);
    assert.deepEqual(names(docs[1]), ['Dipirona', 'obs da dipirona']);
});

test('observações no início vão para o primeiro documento, na ordem original', () => {
    const docs = buildDocuments([obs('o1'), obs('o2'), med('Dipirona', 'Tarja Vermelha'), med('Diazepam', 'B1')]);
    assert.deepEqual(keys(docs), ['notifB', 'simples']);
    assert.deepEqual(names(docs[1]), ['Dipirona']);
    assert.deepEqual(names(docs[0]), ['o1', 'o2', 'Diazepam']);
});

test('canMove: controlado nunca vai para simples; simples pode subir de rigor', () => {
    const dipirona = med('Dipirona', 'Tarja Vermelha'), diazepam = med('Diazepam', 'B1'), oxan = med('Oxandrolona', 'C5'), amox = med('Amox', 'Tarja Vermelha', { tc: 'J01 - Antibacterianos' });
    assert.equal(canMove(diazepam, 'simples'), false);
    assert.equal(canMove(oxan, 'simples'), false);
    assert.equal(canMove(diazepam, 'controleEsp'), false);
    assert.equal(canMove(diazepam, 'notifB'), true);
    assert.equal(canMove(dipirona, 'controleEsp'), true);
    assert.equal(canMove(dipirona, 'antimicrobiano'), true);
    assert.equal(canMove(dipirona, 'notifB'), false);
    assert.equal(canMove(amox, 'controleEsp'), true);
    assert.equal(canMove(amox, 'simples'), false);
    assert.deepEqual(allowedTargets(dipirona).map(g => g.key), ['controleEsp', 'antimicrobiano', 'retencao', 'simples']);
});

test('overrides: válidos movem (com a observação); inválidos são ignorados', () => {
    const items = [med('Dipirona', 'Tarja Vermelha'), obs('tomar com água'), med('Diazepam', 'B1')];
    const docs = buildDocuments(items, { 0: 'controleEsp' });
    assert.deepEqual(keys(docs), ['notifB', 'controleEsp']);
    assert.deepEqual(names(docs[1]), ['Dipirona', 'tomar com água']);
    const bad = buildDocuments(items, { 2: 'simples', 0: 'notifA' });
    assert.deepEqual(keys(bad), ['notifB', 'simples']);              // Diazepam segue em B; Dipirona segue em simples
});

test('receitas do mesmo tipo: nº da receita por medicamento (sheets), com a observação', () => {
    const items = [med('Dipirona', 'Tarja Vermelha'), obs('obs da dipirona'), med('Vitamina D'), med('Soro'), med('Diazepam', 'B1')];
    const docs = buildDocuments(items, {}, { 0: 2 });
    assert.deepEqual(docs.map(d => d.id), ['notifB', 'simples', 'simples#2']);
    assert.deepEqual(docs.map(d => [d.sheet, d.sheetCount, d.separate]), [[1, 1, false], [1, 2, false], [2, 2, true]]);
    assert.deepEqual(names(docs[1]), ['Vitamina D', 'Soro']);
    assert.deepEqual(names(docs[2]), ['Dipirona', 'obs da dipirona']);
    assert.equal(docs[2].title, docs[1].title, 'mesmo tipo de receituário');
});

test('números sem buracos: receitas usadas viram 1..k na ordem', () => {
    const items = [med('A', null), med('B', null), med('C', null)];
    assert.deepEqual(buildDocuments(items, {}, { 0: 5, 1: 5, 2: 9 }).map(d => [d.id, names(d)]), [['simples', ['A', 'B']], ['simples#2', ['C']]]);
    assert.deepEqual(normalizeSheets(items, {}, { 0: 5, 1: 5, 2: 9 }), { 2: 2 }, 'só o que foge do padrão (receita 1) fica no mapa');
    assert.deepEqual(normalizeSheets(items, {}, {}), {});
    assert.deepEqual(normalizeSheets(items, {}, { 0: 'x', 1: -3, 2: 0 }), {}, 'valores inválidos viram receita 1');
});

test('assignSheet: número existente, "new", clamp e esvaziar uma receita renumera', () => {
    const items = [med('A', null), med('B', null), med('C', null)];
    let sh = assignSheet(items, {}, {}, 0, 'new');                 // A vai para a receita 2
    assert.deepEqual(sh, { 0: 2 });
    assert.deepEqual(buildDocuments(items, {}, sh).map(d => names(d)), [['B', 'C'], ['A']]);
    sh = assignSheet(items, {}, sh, 2, 'new');                      // C vai para a receita 3
    assert.deepEqual(sh, { 0: 2, 2: 3 });
    sh = assignSheet(items, {}, sh, 2, 2);                          // C junta com A na receita 2
    assert.deepEqual(sh, { 0: 2, 2: 2 });
    sh = assignSheet(items, {}, sh, 0, 1);                          // A volta para a 1; C sozinho na 2
    assert.deepEqual(sh, { 2: 2 });
    sh = assignSheet(items, {}, sh, 2, 1);                          // tudo junto de novo
    assert.deepEqual(sh, {});
    assert.deepEqual(assignSheet(items, {}, {}, 1, 99), { 1: 2 }, 'número acima do possível vira a próxima receita');
    // esvaziar a receita 2 faz a 3 virar 2
    sh = assignSheet(items, {}, { 0: 2, 1: 3 }, 0, 1);
    assert.deepEqual(sh, { 1: 2 });
});

test('splitAll e mergeAll por grupo', () => {
    const items = [med('A', null), med('B', null), med('Diazepam', 'B1'), med('C', null)];
    const sh = splitAll(items, {}, {}, 'simples');
    assert.deepEqual(buildDocuments(items, {}, sh).map(d => d.id + ':' + names(d).join('+')), ['notifB:Diazepam', 'simples:A', 'simples#2:B', 'simples#3:C']);
    assert.deepEqual(mergeAll(items, {}, sh, 'simples'), {});
    assert.deepEqual(buildDocuments(items, {}, mergeAll(items, {}, sh, 'simples')).map(d => d.id), ['notifB', 'simples']);
});

test('sheets valem no grupo de destino quando o item muda de tipo (override)', () => {
    const items = [med('Dipirona', 'Tarja Vermelha'), med('Oxandrolona', 'C5')];
    const docs = buildDocuments(items, { 0: 'controleEsp' }, { 0: 2 });
    assert.deepEqual(docs.map(d => d.id), ['controleEsp', 'controleEsp#2']);
    assert.deepEqual(names(docs[1]), ['Dipirona']);
    assert.deepEqual(buildDocuments(items, {}, {}).map(d => d.id), ['controleEsp', 'simples']);
});

test('observação inicial vai para o primeiro documento', () => {
    const docs = buildDocuments([obs('o1'), med('A', null), med('B', null)], {}, { 1: 2 });
    assert.deepEqual(docs.map(d => d.id), ['simples', 'simples#2']);
    assert.deepEqual(names(docs[0]), ['o1', 'B']);
});

// ── agrupamento de documentos com o tipo resolvido pelo princípio ativo ──
import { resolveControlType } from './controlType.js';

const comCatalogo = (name, generic, tarja, tc = '') => ({ name, catalog: { control_type: resolveControlType({ name: generic, control_type: tarja }), therapeutic_class: tc } });

test('sibutramina vai para Notificação B; trazodona para Controle Especial; dipirona continua simples', () => {
    assert.equal(naturalGroup(comCatalogo('Sibus', 'Cloridrato De Sibutramina Monoidratado', 'Tarja Vermelha')), 'notifB');
    assert.equal(naturalGroup(comCatalogo('Donaren', 'Cloridrato De Trazodona', 'Tarja Vermelha')), 'controleEsp');
    assert.equal(naturalGroup(comCatalogo('Novalgina', 'Dipirona Sódica', 'Tarja Vermelha')), 'simples');
    assert.equal(naturalGroup(comCatalogo('Amoxil', 'Amoxicilina', 'Tarja Vermelha', 'J01C1 - Penicilinas')), 'antimicrobiano');
});

test('buildDocuments: receita com Sibus + Donaren + dipirona gera 3 documentos, nesta ordem', () => {
    const docs = buildDocuments([
        comCatalogo('Novalgina', 'Dipirona Sódica', 'Tarja Vermelha'),
        comCatalogo('Donaren', 'Cloridrato De Trazodona', 'Tarja Vermelha'),
        comCatalogo('Sibus', 'Cloridrato De Sibutramina Monoidratado', 'Tarja Vermelha'),
    ]);
    assert.deepEqual(keys(docs), ['notifB', 'controleEsp', 'simples']);
    assert.deepEqual(names(docs[0]), ['Sibus']);
    // controlado nunca vai para o documento simples
    assert.equal(canMove(docs[0].items[0], 'simples'), false);
    assert.equal(canMove(docs[1].items[0], 'simples'), false);
});
