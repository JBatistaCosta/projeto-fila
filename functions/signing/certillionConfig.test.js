'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveCredentials } = require('./certillionConfig');

test('segredo + clientId do documento ⇒ credenciais', () => {
    const r = resolveCredentials({ secret: ' S3 ', doc: { clientId: 'id1', ambiente: 'test', baseUrl: 'https://x' } });
    assert.deepEqual(r.credentials, { clientId: 'id1', clientSecret: 'S3', baseUrl: 'https://x', ambiente: 'test' });
    assert.deepEqual(r.avisos, []);
});
test('variável de ambiente tem prioridade para clientId e ambiente', () => {
    const r = resolveCredentials({ secret: 's', env: { CERTILLION_CLIENT_ID: 'envid', CERTILLION_ENV: 'production' }, doc: { clientId: 'docid', ambiente: 'test' } });
    assert.equal(r.credentials.clientId, 'envid');
    assert.equal(r.credentials.ambiente, 'production');
});
test('sem segredo ⇒ não configurada, mesmo com clientId', () => {
    for (const secret of [undefined, '', '   ', null]) assert.equal(resolveCredentials({ secret, doc: { clientId: 'id' } }).credentials, null);
});
test('sem clientId ⇒ não configurada', () => assert.equal(resolveCredentials({ secret: 's', doc: {} }).credentials, null));
test('clientSecret em texto no Firestore é ignorado e avisado', () => {
    const r = resolveCredentials({ doc: { clientId: 'id', clientSecret: 'EM-TEXTO' } });
    assert.equal(r.credentials, null);
    assert.equal(r.avisos.length, 1);
    assert.ok(!r.avisos[0].includes('EM-TEXTO'));
    const ok = resolveCredentials({ secret: 'do-sm', doc: { clientId: 'id', clientSecret: 'EM-TEXTO' } });
    assert.equal(ok.credentials.clientSecret, 'do-sm');
});
