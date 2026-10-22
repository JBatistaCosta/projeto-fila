import test from 'node:test';
import assert from 'node:assert/strict';
import { paginar } from './paginacao.js';

const lista = Array.from({ length: 25 }, (_, i) => i + 1);

test('paginar: primeira, última e intervalo mostrado', () => {
    const p1 = paginar(lista, 1);
    assert.deepEqual([p1.itens.length, p1.paginas, p1.de, p1.ate], [10, 3, 1, 10]);
    const p3 = paginar(lista, 3);
    assert.deepEqual([p3.itens, p3.de, p3.ate], [[21, 22, 23, 24, 25], 21, 25]);
});

test('paginar: página fora do limite é ajustada; lista vazia', () => {
    assert.equal(paginar(lista, 99).pagina, 3);
    assert.equal(paginar(lista, 0).pagina, 1);
    assert.equal(paginar(lista, 'x').pagina, 1);
    const v = paginar([], 1);
    assert.deepEqual([v.itens.length, v.paginas, v.de, v.ate], [0, 1, 0, 0]);
});
