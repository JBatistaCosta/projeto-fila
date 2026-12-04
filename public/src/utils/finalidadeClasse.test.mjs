import test from 'node:test';
import assert from 'node:assert/strict';
import { finalidadeSugerida } from './finalidadeClasse.js';

test('finalidade sugerida pela classe terapêutica', () => {
    assert.equal(finalidadeSugerida('C09A - Inibidores da ECA, Isolados'), 'Controlar a pressão e proteger o coração');
    assert.equal(finalidadeSugerida('c10a1 - Estatinas'), 'Baixar o colesterol');
    assert.equal(finalidadeSugerida('N06A - Antidepressivos'), 'Tratar depressão e ansiedade');
    assert.equal(finalidadeSugerida('N05B - Hipnóticos'), 'Tratar ansiedade');
    assert.equal(finalidadeSugerida('D07A - Corticoides tópicos'), 'Tratar a pele');
    assert.equal(finalidadeSugerida('Z99 - Qualquer'), '');
    assert.equal(finalidadeSugerida(''), '');
    assert.equal(finalidadeSugerida(null), '');
});
