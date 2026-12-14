import test from 'node:test';
import assert from 'node:assert/strict';
import { sugerirApelidos } from './aprenderCorrecao.js';

test('sugere apelido quando o médico troca a palavra ouvida pelo que quis escrever', () => {
    assert.deepEqual(sugerirApelidos('a gata 13,2 retina 45', 'hb 13,2 ferritina 45'), [{ fala: 'a gata', escrito: 'hb' }, { fala: 'retina', escrito: 'ferritina' }]);
    assert.deepEqual(sugerirApelidos('hemoglobina delicada 6,5', 'hba1c 6,5'), [{ fala: 'hemoglobina delicada', escrito: 'hba1c' }]);
});

test('não sugere para número trocado, texto acrescentado, tudo igual ou apelido que já existe', () => {
    assert.deepEqual(sugerirApelidos('hb 13,2', 'hb 13,4'), []);
    assert.deepEqual(sugerirApelidos('hb 13,2', 'hb 13,2 ht 40'), []);
    assert.deepEqual(sugerirApelidos('hb 13,2', 'hb 13,2'), []);
    assert.deepEqual(sugerirApelidos('retina 45', 'ferritina 45', [{ fala: 'retina' }]), []);
    assert.deepEqual(sugerirApelidos('', 'hb 13'), []);
    assert.deepEqual(sugerirApelidos('hb 13', ''), []);
});

test('ignora trocas grandes demais (provável texto novo) e limita a 3 sugestões', () => {
    assert.deepEqual(sugerirApelidos('um dois tres quatro cinco seis 10', 'hb 10'), []);
    const r = sugerirApelidos('aa 1 bb 2 cc 3 dd 4', 'x1 1 x2 2 x3 3 x4 4');
    assert.equal(r.length, 3);
});
