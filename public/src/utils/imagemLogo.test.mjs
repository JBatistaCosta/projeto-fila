import test from 'node:test';
import assert from 'node:assert/strict';
import { validarImagem, tamanhoReduzido } from './imagemLogo.js';

test('validarImagem aceita PNG/JPEG/WEBP até 5 MB', () => {
    assert.equal(validarImagem({ type: 'image/png', size: 1000 }), '');
    assert.equal(validarImagem({ type: 'image/jpeg', size: 5 * 1024 * 1024 }), '');
    assert.match(validarImagem({ type: 'image/gif', size: 10 }), /PNG, JPEG ou WEBP/);
    assert.match(validarImagem({ type: 'image/svg+xml', size: 10 }), /PNG, JPEG ou WEBP/);
    assert.match(validarImagem({ type: 'image/png', size: 5 * 1024 * 1024 + 1 }), /5 MB/);
    assert.match(validarImagem(null), /Escolha/);
});

test('tamanhoReduzido mantém a proporção e nunca amplia', () => {
    assert.deepEqual(tamanhoReduzido(960, 480, 480), { largura: 480, altura: 240 });
    assert.deepEqual(tamanhoReduzido(300, 900, 480), { largura: 160, altura: 480 });
    assert.deepEqual(tamanhoReduzido(200, 100, 480), { largura: 200, altura: 100 });
});
