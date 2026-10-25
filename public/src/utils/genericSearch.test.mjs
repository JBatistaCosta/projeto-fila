import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { slug, matchCatalog, genericPresentations, queryTermFor, genericizeResults, idsDosAtivos } from './genericSearch.js';
import { profileToMedData } from './profileAdapter.js';

const require = createRequire(import.meta.url);
const backend = require('../../../functions/catalogoAtivos.js');

const CAT = [
    { id: 'a_dipirona', kind: 'ativo', nome: 'Dipirona' },
    { id: 'a_amoxicilina', kind: 'ativo', nome: 'Amoxicilina' },
    { id: 'a_clavulanato', kind: 'ativo', nome: 'Clavulanato' },
    { id: 'x_amoxicilina__clavulanato', kind: 'associacao', nome: 'Amoxicilina + Clavulanato', membros: ['a_amoxicilina', 'a_clavulanato'] },
    { id: 'a_cloreto_de_sodio', kind: 'ativo', nome: 'Cloreto de Sódio' },
];

test('slug igual ao do backend', () => {
    for (const t of ['Olmesartana Medoxomila', 'Cloreto de Sódio', 'Água para Injeção', ' Ácido clavulânico ']) assert.equal(slug(t), backend.slug(t));
});

test('matchCatalog: prefixo, ordem e limites', () => {
    assert.deepEqual(matchCatalog('dipir', CAT).map(e => e.id), ['a_dipirona']);
    assert.deepEqual(matchCatalog('ona', CAT), []);
    assert.deepEqual(matchCatalog('amoxi', CAT).map(e => e.id), ['a_amoxicilina', 'x_amoxicilina__clavulanato']);
    assert.deepEqual(matchCatalog('clavulanato amoxicilina', CAT).map(e => e.id), ['x_amoxicilina__clavulanato']);
    assert.deepEqual(matchCatalog('cloreto sodio', CAT).map(e => e.id), ['a_cloreto_de_sodio']);
    assert.deepEqual(matchCatalog('di', CAT), []);
    assert.deepEqual(matchCatalog('123456', CAT), []);
});

test('queryTermFor tira o +', () => {
    assert.equal(queryTermFor(CAT[3]), 'Amoxicilina Clavulanato');
});

const prod = (id, ativos, concentration, form, unit_volume, trade_name) =>
    ({ id, data: { name: ativos.join(' – '), trade_name, concentration, form, unit_volume, ativos_nomes: ativos, registro_anvisa: '123' } });

test('apresentações distintas de um ativo (marcas juntas, associação fora)', () => {
    const products = [
        prod('1', ['Dipirona'], '500 mg/mL', 'Sol Inj', '2mL', 'Novalgina'),
        prod('2', ['Dipirona'], '500 mg/mL', 'Sol Inj', '2mL', 'Anador'),
        prod('3', ['Dipirona'], '500 mg', 'Com', null, 'Dorflex Gen'),
        prod('4', ['Dipirona', 'Cafeína'], '300 mg + 50 mg', 'Com', null, 'Dorflex'),
    ];
    const rows = genericPresentations(CAT[0], products);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].data.generic_count, 2);
    assert.equal(rows[0].data.name, 'Dipirona');
    assert.equal(rows[0].data.trade_name, null);
    assert.equal(rows[0].data.registro_anvisa, null);
});

test('associação: só produtos com exatamente os mesmos ativos, em qualquer ordem', () => {
    const products = [
        prod('1', ['Clavulanato', 'Amoxicilina'], '500 mg + 125 mg', 'Com Rev', null, 'Clavulin'),
        prod('2', ['Amoxicilina'], '500 mg', 'Cap', null, 'Amoxil'),
    ];
    const rows = genericPresentations(CAT[3], products);
    assert.deepEqual(rows.map(r => r.id), ['1']);
});

test('adapter leva os nomes dos ativos e ignora veículo', () => {
    const d = profileToMedData({ cmed: { name: 'X' }, regexmed: { ativos: [{ nome: 'Dipirona', tipo: 'ativo' }, { nome: 'Água', tipo: 'veiculo' }] } });
    assert.deepEqual(d.ativos_nomes, ['Dipirona']);
    assert.deepEqual(profileToMedData({ cmed: { name: 'X' } }).ativos_nomes, []);
});

test('genericizeResults: marca vira o ativo, apresentações iguais se juntam, sem ficha fica como está', () => {
    const r = (id, source, ativos, c, f, v, trade) => ({ source, id, data: { name: trade, trade_name: trade, concentration: c, form: f, unit_volume: v, ativos_nomes: ativos } });
    const out = genericizeResults([
        r('1', 'institutional', ['Dipirona'], '500 mg/mL', 'Solução injetável', '2 mL', 'Novalgina'),
        r('2', 'institutional', ['Dipirona'], '500 mg/mL', 'Solução injetável', '2 mL', 'Anador'),
        r('3', 'institutional', ['Dipirona'], '500 mg', 'Comprimido', '', 'Dorflex'),
        r('4', 'global_exceptional', ['Dipirona'], '500 mg/mL', 'Solução injetável', '2 mL', 'Outra'),
        r('5', 'institutional', ['Clavulanato', 'Amoxicilina'], '500 mg + 125 mg', 'Comprimido', '', 'Clavulin'),
        r('6', 'institutional', ['Planta X'], '', 'Chá', '', 'Chá X'),
        r('7', 'institutional', [], '', '', '', 'Sem ativo'),
    ], CAT);
    assert.deepEqual(out.map(o => [o.id, o.data.name, o.data.generic_count]), [
        ['1', 'Dipirona', 2], ['3', 'Dipirona', 1], ['4', 'Dipirona', 1],
        ['5', 'Amoxicilina + Clavulanato', 1], ['6', 'Chá X', undefined], ['7', 'Sem ativo', undefined],
    ]);
    assert.equal(out[0].data.trade_name, null);
});

test('idsDosAtivos gera os mesmos ids que o Sync grava em active_catalog', () => {
    const back = require('../../../functions/catalogoAtivos.js');
    const ativos = [{ nome: 'Clavulanato de Potássio', tipo: 'ativo' }, { nome: 'Amoxicilina', tipo: 'ativo' }];
    const mapa = new Map();
    back.coletarFichas(ativos, mapa);
    const { ativos_ids, associacao_id } = idsDosAtivos(ativos.map((a) => a.nome));
    assert.deepEqual([...mapa.keys()].sort(), [...ativos_ids, associacao_id].sort());
    assert.deepEqual(idsDosAtivos(['Dipirona']), { ativos_ids: ['a_dipirona'], associacao_id: null });
    assert.deepEqual(idsDosAtivos([]), { ativos_ids: [], associacao_id: null });
});

test('apresentação genérica carrega o id da ficha do catálogo de ativos', () => {
    const rows = genericPresentations({ id: 'a_dipirona', kind: 'ativo', nome: 'Dipirona' }, [
        { id: 'm1', data: { concentration: '500 mg', form: 'comprimido', ativos_nomes: ['Dipirona'] } },
    ]);
    assert.equal(rows[0].data.ativo_catalogo_id, 'a_dipirona');
});
