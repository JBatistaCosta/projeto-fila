'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { CertillionClient, CertillionError } = require('./certillion');
const svc = require('./service');
const pades = require('./pades');
const { makePki, signDetached } = require('./testPki');

function resp(status, body, binary) {
    return { ok: status >= 200 && status < 300, status, json: async () => { if (body === undefined) throw new Error('sem corpo'); return body; }, arrayBuffer: async () => binary };
}
function fake(handler) { const calls = []; const f = async (url, init) => { const u = new URL(url); calls.push({ path: u.pathname, query: Object.fromEntries(u.searchParams), init }); return handler(u.pathname, init, calls); }; f.calls = calls; return f; }
const cli = (f) => new CertillionClient({ clientId: 'cid', clientSecret: 'csec', fetchImpl: f });

test('sem credenciais não cria o cliente', () => assert.throws(() => new CertillionClient({}), /não configurada/));

test('clientToken, findPscAccounts (só status S) e authorizeUrl com PKCE', async () => {
    const f = fake((p) => p.endsWith('client_token') ? resp(200, { access_token: 'CT' }) : resp(200, { pscs: [{ psc: 'VIDAAS', status: 'S' }, { psc: 'SAFEID', status: 'N' }, { psc: 'REMOTEID', status: 'S' }] }));
    const c = cli(f);
    assert.equal(await c.clientToken(), 'CT');
    assert.deepEqual(await c.findPscAccounts('123.456.789-09'), ['VIDAAS', 'REMOTEID']);
    const body = JSON.parse(f.calls[1].init.body);
    assert.deepEqual([body.client_id, body.user_cpf_cnpj, body.val_cpf_cnpj], ['cid', 'CPF', '12345678909']);
    const url = new URL(c.authorizeUrl({ challenge: 'CH', psc: 'VIDAAS', redirectUri: 'https://app/r?sessao=1', state: 'S1', cpf: '12345678909' }));
    assert.equal(url.pathname, '/css/restful/application/oauth/authorize');
    for (const [k, v] of Object.entries({ response_type: 'code', manager_id: 'cid', code_challenge: 'CH', code_challenge_method: 'S256', psc: 'VIDAAS', scope: 'single_signature', state: 'S1', login_hint: '12345678909' })) assert.equal(url.searchParams.get(k), v, k);
    assert.ok(!url.toString().includes('csec'));   // o segredo nunca vai na URL do navegador
});

test('token envia manager_id/manager_secret e o psc na query; devolve CPF autorizado', async () => {
    const f = fake(() => resp(200, { access_token: 'ST', expires_in: 900, authorized_identification: '12345678909' }));
    const t = await cli(f).token({ code: 'C', verifier: 'V', psc: 'VIDAAS', redirectUri: 'https://app/r' });
    assert.deepEqual(t, { accessToken: 'ST', expiresIn: 900, cpf: '12345678909' });
    assert.equal(f.calls[0].query.psc, 'VIDAAS');
    const form = new URLSearchParams(f.calls[0].init.body);
    assert.deepEqual([form.get('manager_id'), form.get('manager_secret'), form.get('code_verifier'), form.get('grant_type')], ['cid', 'csec', 'V', 'authorization_code']);
});

test('sign exige status 140 e usa PADES/AD_RB uma única vez; erro preserva o JSON original (R13)', async () => {
    const ok = fake(() => resp(200, { signatures: [{ id: '1', transaction: 147169519, status: { code: 140, name: 'SIGNATURE_VALID' } }], signer_identifier: '12345678909' }));
    const r = await cli(ok).sign({ documentHash: 'H', signingToken: 'ST' });
    assert.deepEqual(r, { transaction: '147169519', signerCpf: '12345678909' });
    const b = JSON.parse(ok.calls[0].init.body);
    assert.deepEqual([b.signature_standard, b.signature_policy, b.pki_name, b.detached, b.hashes[0].hash], ['PADES', 'AD_RB', 'ICP_BR', false, 'H']);
    const ruim = fake(() => resp(200, { signatures: [{ status: { code: 620, name: 'CERTIFICATE_NOT_FOUND', detail: 'x' } }] }));
    await assert.rejects(cli(ruim).sign({ documentHash: 'H', signingToken: 'ST' }), (e) => {
        assert.ok(e instanceof CertillionError);
        assert.match(e.message, /Nenhum certificado válido/);
        assert.equal(e.certillion.code, 620); assert.equal(e.certillion.name, 'CERTIFICATE_NOT_FOUND');
        return true;
    });
});

test('erros HTTP: mensagem pelo código real, nunca texto fixo; código desconhecido fica neutro com os detalhes', async () => {
    const e218 = fake(() => resp(400, { status: { code: 218, name: 'USERS_EXCEEDED_MAXIMUM_ALLOWED', detail: 'sem crédito' } }));
    await assert.rejects(cli(e218).token({ code: 'c', verifier: 'v', psc: 'P', redirectUri: 'r' }), (e) => /créditos/.test(e.message) && e.certillion.code === 218 && e.http === 400);
    const e250 = fake(() => resp(401, { status: { code: 250, name: 'INVALID_ACCESS_TOKEN' } }));
    await assert.rejects(cli(e250).sign({ documentHash: 'H', signingToken: 'ST' }), (e) => /sessão de assinatura expirou/.test(e.message));
    const desconhecido = fake(() => resp(500, { status: { code: 9999, name: 'ALGO' } }));
    await assert.rejects(cli(desconhecido).clientToken(), (e) => /ver detalhes/.test(e.message) && e.certillion.code === 9999);
    const rede = async () => { throw new Error('ECONNRESET'); };
    await assert.rejects(cli(rede).clientToken(), /Não foi possível falar/);
});

test('download pede octet-stream e devolve bytes', async () => {
    const f = fake(() => resp(200, undefined, Uint8Array.from([37, 80, 68, 70]).buffer));
    const buf = await cli(f).download('147169519', 'CT');
    assert.equal(buf.toString(), '%PDF');
    assert.equal(f.calls[0].init.headers.Accept, 'application/octet-stream');
    assert.equal(f.calls[0].path, '/css/restful/application/oauth/document/147169519');
});

// ── fluxo completo com servidor Certillion simulado que assina de verdade (PKI de teste) ──
const ID = 'ABCDEFGHIJKLMNOPQRSTUV';
const DOC = { hash: 'a1b2c3d4e5f6', codigoCurto: 'K7M4-2QXP-9TZB', numero: 7, resumo: { itens: [{ nome: 'Amoxicilina', quantidade: '21' }], emitente: { nome: 'Dra. Ana', conselho: 'CRM', numero: '1', uf: 'SP' }, unidade: 'UPA', pacienteIniciais: 'M.S.' } };

function servidor(pki, { cpfToken = '12345678909', falhaUpload = 0, downloadsRuins = 0 } = {}) {
    const estado = { uploads: 0, assinaturas: 0, downloads: 0, ultimoPdf: null };
    const f = fake(async (p, init) => {
        if (p.endsWith('/client_token')) return resp(200, { access_token: 'CT' });
        if (p.endsWith('/oauth/token')) return resp(200, { access_token: 'ST', expires_in: 900, authorized_identification: cpfToken });
        if (p.endsWith('/oauth/document') && init.method === 'POST') {
            estado.uploads++;
            if (estado.uploads <= falhaUpload) return resp(503, { error: 'busy' });
            estado.ultimoPdf = Buffer.from(await init.body.get('file').arrayBuffer());
            return resp(200, { document_hash: 'DH' });
        }
        if (p.endsWith('/oauth/signature')) { estado.assinaturas++; return resp(200, { signatures: [{ id: '1', transaction: 42, status: { code: 140 } }], signer_identifier: cpfToken }); }
        if (p.includes('/oauth/document/')) {
            estado.downloads++;
            if (estado.downloads <= downloadsRuins) return resp(503, { error: 'busy' });
            const { pdf } = pades.prepareForSigning(await pades.addSignaturePlaceholder(estado.ultimoPdf));
            const sg = pades.extractSignature(pdf);
            const cms = await signDetached({ data: sg.signedBytes, leaf: pki.leaf, root: pki.root, leafKey: pki.leafKey });
            const signed = pades.embedCms(pdf, cms);
            return resp(200, undefined, signed.buffer.slice(signed.byteOffset, signed.byteOffset + signed.length));
        }
        return resp(404, {});
    });
    return { f, estado };
}
const args = (pki, f, extra = {}) => ({ client: cli(f), code: 'C', verifier: 'V', psc: 'VIDAAS', redirectUri: 'https://app/r', expectedCpf: '123.456.789-09', trustRoots: [pki.root], docId: ID, hash: DOC.hash, ...extra });

test('Certillion ponta a ponta: assina uma vez e o verificador aprova', async () => {
    const pki = await makePki({ cpf: '12345678909' });
    const { f, estado } = servidor(pki);
    const base = await svc.buildReceitaPdf(ID, DOC);
    const r = await svc.signWithCertillion(args(pki, f, { basePdf: base }));
    assert.equal(r.verified, true, r.reason);
    assert.deepEqual([estado.uploads, estado.assinaturas, estado.downloads], [1, 1, 1]);
});

test('CPF autorizado diferente do médico: recusa ANTES de enviar o PDF ou assinar (sem custo)', async () => {
    const pki = await makePki();
    const { f, estado } = servidor(pki, { cpfToken: '11144477735' });
    const r = await svc.signWithCertillion(args(pki, f, { basePdf: await svc.buildReceitaPdf(ID, DOC) }));
    assert.equal(r.verified, false);
    assert.deepEqual([estado.uploads, estado.assinaturas], [0, 0]);
});

test('falhas passageiras: repete só upload e download; a assinatura (cobrada) nunca é repetida', async () => {
    const pki = await makePki();
    const { f, estado } = servidor(pki, { falhaUpload: 1, downloadsRuins: 2 });
    const r = await svc.signWithCertillion(args(pki, f, { basePdf: await svc.buildReceitaPdf(ID, DOC) }));
    assert.equal(r.verified, true, r.reason);
    assert.deepEqual([estado.uploads, estado.assinaturas, estado.downloads], [2, 1, 3]);
});

test('sem raízes confiáveis a assinatura devolvida não é considerada verificada', async () => {
    const pki = await makePki();
    const { f } = servidor(pki);
    const r = await svc.signWithCertillion(args(pki, f, { basePdf: await svc.buildReceitaPdf(ID, DOC), trustRoots: [] }));
    assert.equal(r.verified, false);
});

test('belongsToBase: atualização incremental preserva os bytes originais', () => {
    assert.equal(svc.belongsToBase(Buffer.from('%PDF-abc'), Buffer.from('%PDF-abc\nextra')), true);
    assert.equal(svc.belongsToBase(Buffer.from('%PDF-abc'), Buffer.from('%PDF-xyz\nextra')), false);
    assert.equal(svc.belongsToBase(Buffer.from('%PDF-abc'), Buffer.from('%PDF-abc')), false);
});

test('sessão ativa: assina com o token existente, SEM nova troca de code, e envia certificate_alias', async () => {
    const pki = await makePki({ cpf: '12345678909' });
    const { f, estado } = servidor(pki);
    const r = await svc.signWithCertillionToken({
        client: cli(f), signingToken: 'ST-SESSAO', authorizedCpf: '12345678909', certificateAlias: 'a1', basePdf: await svc.buildReceitaPdf(ID, DOC),
        expectedCpf: '12345678909', trustRoots: [pki.root], docId: ID, hash: DOC.hash,
    });
    assert.equal(r.verified, true, r.reason);
    assert.equal(f.calls.some((c) => c.path.endsWith('/oauth/token')), false);
    const sign = f.calls.find((c) => c.path.endsWith('/oauth/signature'));
    assert.equal(sign.init.headers.Authorization, 'Bearer ST-SESSAO');
    assert.equal(JSON.parse(sign.init.body).certificate_alias, 'a1');
    assert.deepEqual([estado.uploads, estado.assinaturas, estado.downloads], [1, 1, 1]);
});

test('sessão ativa de outro CPF é recusada antes de qualquer cobrança', async () => {
    const pki = await makePki();
    const { f, estado } = servidor(pki);
    const r = await svc.signWithCertillionToken({ client: cli(f), signingToken: 'ST', authorizedCpf: '11144477735', basePdf: await svc.buildReceitaPdf(ID, DOC), expectedCpf: '12345678909', trustRoots: [pki.root], docId: ID, hash: DOC.hash });
    assert.equal(r.verified, false);
    assert.deepEqual([estado.uploads, estado.assinaturas], [0, 0]);
});

test('ambiente: só "production" (exato) tira o aviso de chave de teste; na dúvida é teste (R1)', () => {
    const { ambienteDe, AVISO_CHAVE_TESTE } = require('./certillion');
    assert.equal(ambienteDe('production'), 'production');
    assert.equal(ambienteDe(' Production '), 'production');
    for (const v of [undefined, null, '', 'test', 'prod', 'produção', 'staging']) assert.equal(ambienteDe(v), 'test');
    assert.equal(cli(fake(() => resp(200, {}))).ambienteTeste, true);
    assert.equal(new CertillionClient({ clientId: 'a', clientSecret: 'b', ambiente: 'production' }).ambienteTeste, false);
    assert.match(AVISO_CHAVE_TESTE, /90 dias.*100 KB.*200 assinaturas/);
});
