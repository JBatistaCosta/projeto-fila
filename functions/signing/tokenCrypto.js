'use strict';
// Cifra do token da sessão do certificado ativo (AES-256-GCM). A chave fica no Secret Manager (CERT_SESSION_KEY),
// nunca no Firestore. Formato: v1.<iv>.<tag>.<texto cifrado>, tudo em base64url. AAD amarra o texto ao dono (uid|unidade).

const crypto = require('node:crypto');

const VERSION = 'v1';

class TokenCryptoError extends Error {
    constructor(code, message) { super(message); this.name = 'TokenCryptoError'; this.code = code; }
}

/** Chave base64 de exatamente 32 bytes → Buffer. */
function parseKey(keyB64) {
    const raw = typeof keyB64 === 'string' ? keyB64.trim() : '';
    const key = raw ? Buffer.from(raw, 'base64') : Buffer.alloc(0);
    if (key.length !== 32) throw new TokenCryptoError('KEY_INVALID', 'Chave de proteção da sessão ausente ou inválida (esperados 32 bytes em base64).');
    return key;
}

function encryptToken(plain, keyB64, aad) {
    if (typeof plain !== 'string' || !plain) throw new TokenCryptoError('DECRYPT_FAILED', 'Token vazio.');
    const key = parseKey(keyB64);
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', key, iv);
    c.setAAD(Buffer.from(String(aad), 'utf8'));
    const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return [VERSION, iv.toString('base64url'), c.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
}

function decryptToken(blob, keyB64, aad) {
    const key = parseKey(keyB64);
    const parts = typeof blob === 'string' ? blob.split('.') : [];
    if (parts.length !== 4 || parts[0] !== VERSION) throw new TokenCryptoError('DECRYPT_FAILED', 'Formato de token cifrado desconhecido.');
    try {
        const iv = Buffer.from(parts[1], 'base64url');
        const tag = Buffer.from(parts[2], 'base64url');
        if (iv.length !== 12 || tag.length !== 16) throw new Error('tamanho');
        const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
        d.setAAD(Buffer.from(String(aad), 'utf8'));
        d.setAuthTag(tag);
        return Buffer.concat([d.update(Buffer.from(parts[3], 'base64url')), d.final()]).toString('utf8');
    } catch (e) {
        throw new TokenCryptoError('DECRYPT_FAILED', 'Não foi possível abrir o token cifrado.');
    }
}

module.exports = { encryptToken, decryptToken, parseKey, TokenCryptoError };
