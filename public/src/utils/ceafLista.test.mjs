import test from 'node:test';
import assert from 'node:assert/strict';
import { linhasDaLista, gruposDaLista, cidsDaLista } from './ceafLista.js';
import { ALTO_CUSTO_LME } from '../data/altoCustoLme.js';

test('adalimumabe tem grupo 1A e CIDs de artrite', () => {
    assert.deepEqual(gruposDaLista('adalimumabe'), ['1A']);
    assert.ok(cidsDaLista('adalimumabe 40 mg').includes('M05.0'));
});
test('nome com dose e acento casa', () => {
    assert.ok(linhasDaLista('ácido ursodesoxicólico 150 mg').length >= 1);
    assert.deepEqual(cidsDaLista('ácido ursodesoxicólico'), ['K74.3']);
});
test('colírio com sufixo casa; ativo desconhecido não', () => {
    assert.ok(linhasDaLista('latanoprosta').length >= 1);
    assert.equal(linhasDaLista('paracetamol').length, 0);
    assert.equal(linhasDaLista('').length, 0);
});
test('insulina glargina usa a linha de ação prolongada', () => {
    assert.ok(linhasDaLista('insulina glargina').length >= 1);
});
test('a lista cobre a maioria do selo LME', () => {
    const com = ALTO_CUSTO_LME.filter((a) => linhasDaLista(a).length).length;
    assert.ok(com / ALTO_CUSTO_LME.length > 0.75, `só ${com}/${ALTO_CUSTO_LME.length}`);
});
