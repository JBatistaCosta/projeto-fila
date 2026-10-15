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
