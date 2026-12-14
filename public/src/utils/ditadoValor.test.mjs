import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretarValor, passoDitadoValor, itemDitavel } from './ditadoValor.js';
import { gramaticaNumeros } from './ditado.js';

test('interpretarValor: número, decimal, sinal, porcentagem e comandos', () => {
    assert.deepEqual(interpretarValor('treze vírgula dois'), { comando: '', valor: '13,2', aviso: '' });
    assert.equal(interpretarValor('quarenta').valor, '40');
    assert.equal(interpretarValor('nove mil seiscentos e setenta').valor, '9670');
    assert.equal(interpretarValor('menor que zero vírgula cinco').valor, '<0,5');
    assert.equal(interpretarValor('maior que cem').valor, '>100');
    assert.equal(interpretarValor('seis vírgula cinco por cento').valor, '6,5');
    assert.equal(interpretarValor('zero vírgula nove miligramas por decilitro').valor, '0,9');   // unidade falada é ignorada (a unidade tem campo próprio)
    assert.deepEqual(interpretarValor('treze vírgula dois próximo'), { comando: 'proximo', valor: '13,2', aviso: '' });
    assert.equal(interpretarValor('próximo').comando, 'proximo');
    assert.equal(interpretarValor('volta').comando, 'volta');
    assert.equal(interpretarValor('apagar').comando, 'apagar');
    assert.equal(interpretarValor('pronto').comando, 'pronto');
});

test('interpretarValor: vírgula sem número e lixo não viram valor', () => {
    assert.equal(interpretarValor('vírgula oito').valor, null);
    assert.match(interpretarValor('vírgula oito').aviso, /Faltou o número/);
    assert.equal(interpretarValor('banana').valor, null);
    assert.match(interpretarValor('banana').aviso, /Não entendi/);
});

test('interpretarValor: respostas qualitativas', () => {
    const r = ['Reagente', 'Não reagente', 'Indeterminado'];
    assert.equal(interpretarValor('reagente', 'qual', r).valor, 'Reagente');
    assert.equal(interpretarValor('não reagente', 'qual', r).valor, 'Não reagente');
    assert.equal(interpretarValor('não reagente próximo', 'qual', r).comando, 'proximo');
    assert.equal(interpretarValor('banana', 'qual', r).valor, null);
});

const itens = [
    { exameId: 'hb', nome: 'Hemoglobina', tipo: 'num' }, { exameId: 'eas', nome: 'EAS', tipo: 'texto' },
    { exameId: 'hiv', nome: 'Anti-HIV', tipo: 'qual' }, { exameId: 'ht', nome: 'Hematócrito', tipo: 'num' },
];
test('passoDitadoValor: valor entra no cartão em foco e avança, pulando o que não é ditável', () => {
    assert.equal(itemDitavel(itens[1]), false);
    let p = passoDitadoValor(itens, 0, 'treze vírgula dois', () => ['Reagente', 'Não reagente']);
    assert.deepEqual([p.idx, p.ajuste, p.parar], [2, { i: 0, valor: '13,2' }, false]);   // pulou o EAS (texto)
    p = passoDitadoValor(itens, 2, 'não reagente', () => ['Reagente', 'Não reagente']);
    assert.deepEqual([p.idx, p.ajuste.valor, p.parar], [3, 'Não reagente', false]);
    p = passoDitadoValor(itens, 3, 'quarenta', () => []);
    assert.deepEqual([p.ajuste, p.parar], [{ i: 3, valor: '40' }, true]);   // último: para
});

test('passoDitadoValor: próximo, volta, apagar, pronto e fala não entendida', () => {
    assert.equal(passoDitadoValor(itens, 0, 'próximo').idx, 2);
    assert.equal(passoDitadoValor(itens, 2, 'volta').idx, 0);
    assert.equal(passoDitadoValor(itens, 0, 'volta').idx, 0);
    assert.deepEqual(passoDitadoValor(itens, 3, 'apagar').ajuste, { i: 3, valor: '' });
    assert.equal(passoDitadoValor(itens, 0, 'pronto').parar, true);
    const n = passoDitadoValor(itens, 0, 'banana');
    assert.equal(n.ajuste, null); assert.equal(n.idx, 0); assert.equal(n.parar, false);
    assert.equal(passoDitadoValor(itens, 3, 'próximo').parar, true);
    assert.equal(passoDitadoValor([{ tipo: 'texto' }], 0, 'dez').parar, true);
});

test('gramática só-valor inclui os comandos e os números', () => {
    const g = JSON.parse(gramaticaNumeros())[0];
    for (const w of ['treze', 'vírgula', 'reagente', 'próximo', 'volta', 'pronto', 'menor']) assert.ok(g.includes(w), w);
});
