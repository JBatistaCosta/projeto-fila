import test from 'node:test';
import assert from 'node:assert/strict';
import { caminhoModelosExames, chaveItem, limparItem, montarModelo, juntarItens, filtrarModelos, resumoModelo } from './modelosExames.js';

test('caminho: coleção do usuário, não da unidade', () => {
    assert.equal(caminhoModelosExames('u1'), 'user_profiles/u1/modelos_exames');
});

test('montar modelo: exige nome e ao menos um exame; limpa campos e repetidos', () => {
    assert.match(montarModelo('lab', { name: ' ', itens: [{ name: 'X' }] }).erro, /nome/);
    assert.match(montarModelo('lab', { name: 'A', itens: [] }).erro, /pelo menos um exame/);
    assert.match(montarModelo('xyz', { name: 'A', itens: [{ name: 'X' }] }).erro, /inválido/);
    const { modelo } = montarModelo('lab', {
        name: '  Check-up   anual ', cid: 'Z00.0', justification: 'Rotina',
        itens: [{ name: 'Hemograma', tuss: '40304361', fn: () => 1, aninhado: { a: 1 } }, { name: 'Hemograma completo', tuss: '40304361' }, { name: 'Exame livre', isCustom: true }],
    });
    assert.equal(modelo.name, 'Check-up anual');
    assert.equal(modelo.itens.length, 2);   // mesmo TUSS não repete
    assert.deepEqual(Object.keys(modelo.itens[0]).sort(), ['name', 'tuss']);   // sem função nem objeto
    assert.equal(modelo.cid, 'Z00.0');
});

test('juntar itens: não repete o que já está no pedido', () => {
    const r = juntarItens([{ name: 'Glicose', tuss: '1' }], [{ name: 'Glicose', tuss: '1' }, { name: 'TSH', tuss: '2' }, { name: 'Livre' }, { name: 'livre' }]);
    assert.equal(r.adicionados, 2); assert.equal(r.repetidos, 2);
    assert.deepEqual(r.lista.map((i) => i.name), ['Glicose', 'TSH', 'Livre']);
    assert.notEqual(chaveItem({ tuss: '1' }), chaveItem({ tuss: '2' }));
});

test('filtrar por tipo e busca (sem acento), em ordem alfabética', () => {
    const lista = [
        { id: '1', tipo: 'lab', name: 'Pré-natal', itens: [{ name: 'Hemograma' }] },
        { id: '2', tipo: 'imagem', name: 'Coluna', itens: [{ bodyPart: 'Coluna lombar' }] },
        { id: '3', tipo: 'lab', name: 'Check-up', itens: [{ name: 'Glicose' }] },
    ];
    assert.deepEqual(filtrarModelos(lista, 'lab').map((m) => m.id), ['3', '1']);
    assert.deepEqual(filtrarModelos(lista, 'lab', 'pre natal').map((m) => m.id), []);   // "pré-natal" tem hífen
    assert.deepEqual(filtrarModelos(lista, 'lab', 'pre-natal').map((m) => m.id), ['1']);
    assert.deepEqual(filtrarModelos(lista, 'lab', 'glicose').map((m) => m.id), ['3']);
    assert.deepEqual(filtrarModelos(lista, 'imagem', 'lombar').map((m) => m.id), ['2']);
});

test('resumo curto e limpar item', () => {
    assert.equal(resumoModelo({ itens: [{ name: 'A' }] }), '1 exame: A');
    assert.equal(resumoModelo({ itens: ['A', 'B', 'C', 'D'].map((n) => ({ name: n })) }), '4 exames: A, B, C…');
    assert.deepEqual(limparItem({ a: 'x'.repeat(400), b: 2, c: true, d: {} }).a.length, 300);
});
