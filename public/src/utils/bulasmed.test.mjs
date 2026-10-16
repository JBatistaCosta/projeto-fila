import test from 'node:test';
import assert from 'node:assert/strict';
import { bulasmedKey, bulasmedUrl } from './bulasmed.js';
import { BULASMED_INDEX, BULASMED_PREFIXO } from '../data/bulasmedIndex.js';

test('chave ignora acento, caixa e parênteses', () => {
    assert.equal(bulasmedKey('Decadron Colírio'), 'decadron colirio');
    assert.equal(bulasmedKey('Aberalgina (Gotas)'), 'aberalgina');
});

test('acha a bula pelo primeiro nome que existir e devolve null se nenhum existir', () => {
    const idx = { stugeron: '1/stugeron.htm' };
    assert.equal(bulasmedUrl(idx, 'https://x/', ['Nada Disso', 'STUGERON']), 'https://x/1/stugeron.htm');
    assert.equal(bulasmedUrl(idx, 'https://x/', ['Nada Disso']), null);
    assert.equal(bulasmedUrl(idx, 'https://x/', [undefined, '']), null);
});

test('índice real: nomes conhecidos casam e o endereço é do BulasMed', () => {
    const url = bulasmedUrl(BULASMED_INDEX, BULASMED_PREFIXO, ['Stugeron']);
    assert.match(url, /^https:\/\/www\.bulas\.med\.br\/p\/bulas-de-medicamentos\/bula\/\d+\/stugeron/);
    assert.ok(Object.keys(BULASMED_INDEX).length > 5000);
});

import { escolherVariante, bulasmedCandidatas, bulasmedUrlPorApresentacao } from './bulasmed.js';
import { BULASMED_VARIANTES } from '../data/bulasmedVariantes.js';

test('várias bulas do mesmo nome: escolhe pela apresentação do cadastro', () => {
    const c = BULASMED_VARIANTES['atak clav'];
    assert.equal(escolherVariante(c, 'Pó para suspensão oral, Frasco 75 mL')[1], 'Pó para suspensão oral');
    assert.equal(escolherVariante(c, 'Comprimido revestido 500 mg + 125 mg')[1], 'Comprimido');
    assert.equal(escolherVariante(c, ''), null);
    assert.equal(escolherVariante(c, 'Pomada'), null);
});

test('várias bulas: a dose decide entre comprimidos do mesmo nome', () => {
    const c = [['1/a.htm', 'Comprimido 10 mg'], ['2/a.htm', 'Comprimido 20 mg']];
    assert.equal(escolherVariante(c, 'Comprimidos 20 mg, caixa com 30')[0], '2/a.htm');
    assert.equal(escolherVariante(c, 'comprimido 0,5 mg'), null);
});

test('url por apresentação: usa a variante e cai na bula do índice sem dica', () => {
    const pre = BULASMED_PREFIXO;
    assert.match(bulasmedUrlPorApresentacao(BULASMED_INDEX, BULASMED_VARIANTES, pre, ['Clavulin'], 'Suspensão oral 50 mg/mL'), /clavulin-suspensao-oral/);
    assert.equal(bulasmedUrlPorApresentacao(BULASMED_INDEX, BULASMED_VARIANTES, pre, ['Clavulin'], ''), bulasmedUrl(BULASMED_INDEX, pre, ['Clavulin']));
    assert.ok(bulasmedCandidatas(BULASMED_VARIANTES, ['Clavulin']).length >= 2);
});
