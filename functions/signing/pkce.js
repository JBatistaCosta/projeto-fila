'use strict';
// PKCE (RFC 7636), método S256, como exigido pelo IntegraICP.
const crypto = require('node:crypto');

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** code_challenge = BASE64URL(SHA256(ASCII(code_verifier))) */
function challengeFor(verifier) {
    return b64url(crypto.createHash('sha256').update(verifier, 'ascii').digest());
}

/** Gera um par novo (verifier de 43 caracteres, aleatório criptográfico — não Math.random). */
function newPkce() {
    const verifier = b64url(crypto.randomBytes(32));
    return { verifier, challenge: challengeFor(verifier) };
}

module.exports = { newPkce, challengeFor, b64url };
