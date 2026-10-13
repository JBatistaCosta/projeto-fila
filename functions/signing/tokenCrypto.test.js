'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { encryptToken, decryptToken, parseKey } = require('./tokenCrypto');

const KEY = crypto.randomBytes(32).toString('base64');
const AAD = 'uid1|inst1';
const TOKEN = 'token-secreto-do-provedor';

test('ida e volta', () => assert.equal(decryptToken(encryptToken(TOKEN, KEY, AAD), KEY, AAD), TOKEN));
test('IV diferente a cada vez e texto cifrado sem o token', () => {
    const a = encryptToken(TOKEN, KEY, AAD), b = encryptToken(TOKEN, KEY, AAD);
    assert.notEqual(a, b);
    assert.ok(!a.includes(TOKEN) && !Buffer.from(a.split('.')[3], 'base64url').toString('utf8').includes(TOKEN));
    assert.ok(a.startsWith('v1.'));
});
test('adulterar um byte falha', () => {
    const p = encryptToken(TOKEN, KEY, AAD).split('.');
    const ct = Buffer.from(p[3], 'base64url'); ct[0] ^= 1; p[3] = ct.toString('base64url');
    assert.throws(() => decryptToken(p.join('.'), KEY, AAD), { code: 'DECRYPT_FAILED' });
});
test('AAD diferente falha', () => assert.throws(() => decryptToken(encryptToken(TOKEN, KEY, AAD), KEY, 'uid2|inst1'), { code: 'DECRYPT_FAILED' }));
test('chave errada falha', () => assert.throws(() => decryptToken(encryptToken(TOKEN, KEY, AAD), crypto.randomBytes(32).toString('base64'), AAD), { code: 'DECRYPT_FAILED' }));
test('chave de tamanho errado ou ausente', () => {
    for (const k of [undefined, '', 'abc', crypto.randomBytes(16).toString('base64')]) {
        assert.throws(() => parseKey(k), { code: 'KEY_INVALID' });
        assert.throws(() => encryptToken(TOKEN, k, AAD), { code: 'KEY_INVALID' });
    }
});
test('versão desconhecida, texto em claro e lixo falham', () => {
    for (const b of ['v2.a.b.c', TOKEN, '', null, undefined, 'v1.a.b']) assert.throws(() => decryptToken(b, KEY, AAD), { code: 'DECRYPT_FAILED' });
});
