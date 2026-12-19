import test from 'node:test';
import assert from 'node:assert/strict';
import { decidirAviso, textoAviso } from './versionChecker.js';

test('decidirAviso: igual ou sem leitura não avisa; diferente avisa; "Depois" adia', () => {
    assert.equal(decidirAviso({ atual: 'a', nova: 'a' }), 'nada');
    assert.equal(decidirAviso({ atual: 'a', nova: null }), 'nada');
    assert.equal(decidirAviso({ atual: null, nova: 'b' }), 'nada');
    assert.equal(decidirAviso({ atual: 'a', nova: 'b', adiadoAte: 0, agora: 1000 }), 'avisar');
    assert.equal(decidirAviso({ atual: 'a', nova: 'b', adiadoAte: 5000, agora: 1000 }), 'adiado');
    assert.equal(decidirAviso({ atual: 'a', nova: 'b', adiadoAte: 5000, agora: 5000 }), 'avisar');
});

test('textoAviso: avisa de dado não salvo quando há alteração', () => {
    assert.match(textoAviso().titulo, /Nova versão/);
    assert.doesNotMatch(textoAviso().detalhe, /não salvas/);
    assert.match(textoAviso({ temAlteracoes: true }).detalhe, /não salvas/);
});
