'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { newPkce, challengeFor } = require('./pkce');
const { IntegraIcpClient, IntegraIcpError } = require('./integraicp');

test('PKCE: vetor de teste da RFC 7636 (apêndice B)', () => {
    assert.equal(challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});

test('PKCE: verifier de 43 caracteres base64url e diferente a cada vez', () => {
    const a = newPkce();
    const b = newPkce();
    assert.match(a.verifier, /^[A-Za-z0-9_-]{43}$/);
    assert.notEqual(a.verifier, b.verifier);
    assert.equal(challengeFor(a.verifier), a.challenge);
});

function fakeFetch(handler) {
    const calls = [];
    const fn = async (url, init) => {
        calls.push({ url, init });
        const r = handler(url, init);
        return {
            ok: r.status >= 200 && r.status < 300, status: r.status,
            headers: { get: (k) => (r.headers || {})[k.toLowerCase()] || null },
            json: async () => { if (r.body === undefined) throw new Error('sem corpo'); return r.body; },
        };
    };
    fn.calls = calls;
    return fn;
}

const client = (f) => new IntegraIcpClient({ channelId: 'canal-1', fetchImpl: f });

test('authentications: monta a consulta com PKCE e devolve os provedores', async () => {
    const f = fakeFetch(() => ({
        status: 200,
        body: { data: { requestId: 'r1', executionStatus: { currentStatus: 'PENDING_AUTHORIZATON' }, clearances: [
            { clearanceId: 'c1', productName: 'VIDaaS', providerName: 'Valid', clearanceEndpoint: 'https://x/c1' },
            { clearanceId: 'c2', productName: 'BirdID', providerName: 'Soluti', clearanceEndpoint: 'https://x/c2' },
        ] } },
    }));
    const r = await client(f).authentications({ cpf: '123.456.789-09', challenge: 'CH', callbackUri: 'https://app/retorno?s=1' });
    const u = new URL(f.calls[0].url);
    assert.equal(u.pathname, '/c/canal-1/icp/v3/authentications');
    assert.equal(u.searchParams.get('subject_key'), '12345678909');
    assert.equal(u.searchParams.get('subject_type'), 'CPF');
    assert.equal(u.searchParams.get('secret_data'), 'CH');
    assert.equal(u.searchParams.get('secret_type'), 'code_challenge');
    assert.equal(u.searchParams.get('callback_uri'), 'https://app/retorno?s=1');
    assert.equal(r.unavailable, false);
    assert.deepEqual(r.clearances.map((c) => c.produto), ['VIDaaS', 'BirdID']);
});

test('authentications: sem provedores (UNAVAILABLE_CLEARANCES)', async () => {
    const f = fakeFetch(() => ({ status: 200, body: { data: { executionStatus: { currentStatus: 'UNAVAILABLE_CLEARANCES' }, clearances: [] } } }));
    const r = await client(f).authentications({ cpf: '12345678909', challenge: 'CH', callbackUri: 'https://app/r' });
    assert.equal(r.unavailable, true);
});

test('credential: devolve CPF e certificado', async () => {
    const f = fakeFetch(() => ({ status: 200, body: { data: { credentialId: 'k', executionStatus: { currentStatus: 'PENDING_SIGNATURE' },
        subjectIdentification: { identificationKey: '12345678909', identificationType: 'CPF' },
        certificateInformation: { encodedX509: '-----BEGIN CERTIFICATE-----\nAA==\n-----END CERTIFICATE-----\n', serialNumber: '01', issuerName: 'AC', subjectName: 'MEDICO' } } } }));
    const r = await client(f).credential({ credentialId: 'k', verifier: 'V' });
    assert.equal(r.cpf, '12345678909');
    assert.equal(new URL(f.calls[0].url).searchParams.get('secret_data'), 'V');
});

test('sign: envia digest Base64, verifier e política; devolve a assinatura', async () => {
    const f = fakeFetch(() => ({ status: 200, body: { data: { signatures: [{ signedContent: Buffer.from('CMS').toString('base64') }] } } }));
    const r = await client(f).sign({ credentialId: 'k', verifier: 'V', digestBase64: 'ZGln', policy: 'CMS' });
    const body = JSON.parse(f.calls[0].init.body);
    assert.equal(body.credentialId, 'k');
    assert.equal(body.secretType, 'code_verifier');
    assert.equal(body.secretData, 'V');
    assert.deepEqual(body.requests[0].contentDigest, 'ZGln');
    assert.equal(body.requests[0].signaturePolicy, 'CMS');
    assert.equal(r.signedContent.toString(), 'CMS');
});

test('erros 403/404/400 viram mensagens em português, sem vazar o corpo', async () => {
    for (const [status, re] of [[403, /expirada|inválido/], [404, /não encontrada/], [400, /inválidos/]]) {
        const f = fakeFetch(() => ({ status, body: { error: { code: 403201, message: 'Invalid Verification Code (PKCE).' } } }));
        await assert.rejects(client(f).credential({ credentialId: 'k', verifier: 'V' }), (e) => {
            assert.ok(e instanceof IntegraIcpError);
            assert.match(e.message, re);
            assert.ok(!/PKCE/.test(e.message));
            assert.equal(e.status, status);
            return true;
        });
    }
});

test('falha de rede vira erro amigável; sem channel não cria cliente', async () => {
    const f = async () => { throw new Error('ECONNRESET'); };
    await assert.rejects(client(f).credential({ credentialId: 'k', verifier: 'V' }), /Não foi possível falar/);
    assert.throws(() => new IntegraIcpClient({}), /channel/);
});

test('signedContent ausente é erro', async () => {
    const f = fakeFetch(() => ({ status: 200, body: { data: { signatures: [] } } }));
    await assert.rejects(client(f).sign({ credentialId: 'k', verifier: 'V', digestBase64: 'x' }), /não devolveu/);
});
