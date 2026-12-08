import test from 'node:test';
import assert from 'node:assert/strict';
import { aliasDeAtivo, chaveAtivoDoItem, cabecalhoDaBula, ativosDoCabecalho, chaveAtivoDaBula } from './bulaAtivo.js';

const CAT = [{ nome: 'lenalidomida' }, { nome: 'vortioxetina' }, { nome: 'glicose' }, { nome: 'lactose' }, { nome: 'cloreto de sodio' }, { nome: 'sodio' }, { nome: 'losartana potassica' }, { nome: 'hidroclorotiazida' }];

test('cabeçalho vai até "COMPOSIÇÃO" e ignora excipientes', () => {
    const txt = 'Revlimid®\n(lenalidomida)\nCápsula dura\nAPRESENTAÇÕES\nCOMPOSIÇÃO\nExcipientes: lactose anidra';
    const cab = cabecalhoDaBula(txt);
    assert.ok(!/lactose/i.test(cab));
    assert.deepEqual(ativosDoCabecalho(cab, CAT), ['lenalidomida']);
});

test('nome dentro de outro: fica só o maior', () => {
    assert.deepEqual(ativosDoCabecalho('Soro: cloreto de sódio 0,9%', CAT), ['cloreto de sodio']);
});

test('associação: duas substâncias no cabeçalho', () => {
    const nomes = ativosDoCabecalho('Hyzaar losartana potássica + hidroclorotiazida', CAT);
    assert.equal(nomes.length, 2);
    assert.equal(chaveAtivoDaBula(nomes), 'x_hidroclorotiazida__losartana_potassica');
});

test('chaves: ativo único, associação e item sem ativo', () => {
    assert.equal(chaveAtivoDaBula(['lenalidomida']), 'a_lenalidomida');
    assert.equal(chaveAtivoDaBula([]), null);
    assert.equal(chaveAtivoDoItem({ catalog: { ativos_ids: ['a_lenalidomida'] } }), 'a_lenalidomida');
    assert.equal(chaveAtivoDoItem({ catalog: { ativos_ids: ['a_x', 'a_y'], associacao_id: 'x_x__y' } }), 'x_x__y');
    assert.equal(chaveAtivoDoItem({ catalog: { ativos_ids: ['a_x', 'a_y'] } }), null);
    assert.equal(chaveAtivoDoItem({}), null);
    assert.equal(aliasDeAtivo('a_lenalidomida'), 'anvisa_ativo_a_lenalidomida');
});

test('sem ativo do catálogo no cabeçalho: nada', () => {
    assert.deepEqual(ativosDoCabecalho('BULA PROFISSIONAL\nXarope', CAT), []);
});

test('sais e excipientes do catálogo não contam como ativo', () => {
    const cat = [{ nome: 'buspirona' }, { nome: 'cloridrato' }, { nome: 'colecalciferol' }, { nome: 'macrogol' }];
    assert.deepEqual(ativosDoCabecalho('ANSITEC cloridrato de buspirona', cat), ['buspirona']);
    assert.deepEqual(ativosDoCabecalho('ADDERA D3 colecalciferol macrogol', cat), ['colecalciferol']);
});
