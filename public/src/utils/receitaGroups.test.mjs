// Rodar com: node --test public/src/utils/receitaGroups.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS, naturalGroup, canMove, allowedTargets, buildDocuments } from './receitaGroups.js';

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

test('folha própria: o medicamento sai em documento à parte, do mesmo tipo, com a observação', () => {
    const items = [med('Dipirona', 'Tarja Vermelha'), obs('obs da dipirona'), med('Vitamina D'), med('Soro'), med('Diazepam', 'B1')];
    const docs = buildDocuments(items, {}, [0]);
    assert.deepEqual(docs.map(d => d.id), ['notifB', 'simples', 'simples#2']);
    assert.deepEqual(docs.map(d => d.separate), [false, false, true]);
    assert.deepEqual(names(docs[1]), ['Vitamina D', 'Soro']);
    assert.deepEqual(names(docs[2]), ['Dipirona', 'obs da dipirona']);
    assert.equal(docs[2].title, docs[1].title, 'mesmo tipo de receituário');
});

test('folha própria: todos separados = um documento por medicamento, ids únicos, na ordem escrita', () => {
    const items = [med('A', null), med('B', null), med('C', null)];
    const docs = buildDocuments(items, {}, new Set([0, 1, 2]));
    assert.deepEqual(docs.map(d => d.id), ['simples#2', 'simples#3', 'simples#4']);
    assert.deepEqual(docs.map(d => names(d)[0]), ['A', 'B', 'C']);
    assert.equal(new Set(docs.map(d => d.id)).size, 3);
});

test('folha própria combina com mover: vale no grupo de destino; sem separate tudo igual a antes', () => {
    const items = [med('Dipirona', 'Tarja Vermelha'), med('Oxandrolona', 'C5')];
    const docs = buildDocuments(items, { 0: 'controleEsp' }, [0]);
    assert.deepEqual(docs.map(d => d.id), ['controleEsp', 'controleEsp#2']);
    assert.deepEqual(names(docs[1]), ['Dipirona']);
    assert.deepEqual(buildDocuments(items, {}, []).map(d => d.id), ['controleEsp', 'simples']);
});

test('observação inicial vai para o primeiro documento que não seja folha própria', () => {
    const docs = buildDocuments([obs('o1'), med('A', null), med('B', null)], {}, [0 + 1]);
    assert.deepEqual(docs.map(d => d.id), ['simples', 'simples#2']);
    assert.deepEqual(names(docs[0]), ['o1', 'B']);
});
