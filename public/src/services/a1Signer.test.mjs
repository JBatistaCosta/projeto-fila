import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import { loadP12, signPreparedPdf, coveredBytes, cpfFromCert, A1Error } from './a1Signer.js';

const require = createRequire(import.meta.url);
const forge = require('../../../functions/node_modules/node-forge');
const pades = require('../../../functions/signing/pades.js');
const { verifySignedPdf, certFromDer } = require('../../../functions/signing/verify.js');

const CPF = '12345678909';
function keypair() {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    return { priv: forge.pki.privateKeyFromPem(privateKey.export({ type: 'pkcs8', format: 'pem' })), pub: forge.pki.publicKeyFromPem(publicKey.export({ type: 'spki', format: 'pem' })) };
}
function mkCert({ cn, kp, issuer, issuerKey, ca, expired }) {
    const c = forge.pki.createCertificate();
    c.publicKey = kp.pub; c.serialNumber = '0' + crypto.randomBytes(6).toString('hex');
    const day = 86400e3;
    c.validity.notBefore = new Date(Date.now() - (expired ? 400 : 1) * day);
    c.validity.notAfter = new Date(Date.now() + (expired ? -30 : 365) * day);
    const attrs = [{ name: 'commonName', value: cn }];
    c.setSubject(attrs); c.setIssuer(issuer ? issuer.subject.attributes : attrs);
    c.setExtensions([{ name: 'basicConstraints', cA: !!ca }]);
    c.sign(issuerKey || kp.priv, forge.md.sha256.create());
    return c;
}
function pki({ cpf = CPF, expired = false } = {}) {
    const rk = keypair(); const root = mkCert({ cn: 'AC Raiz de Teste', kp: rk, ca: true });
    const lk = keypair(); const leaf = mkCert({ cn: cpf ? `MEDICO TESTE:${cpf}` : 'MEDICO TESTE', kp: lk, issuer: root, issuerKey: rk.priv, expired });
    return { root, leaf, leafKey: lk.priv };
}
function p12Bytes({ leaf, leafKey, root }, senha = 'segredo') {
    const asn = forge.pkcs12.toPkcs12Asn1(leafKey, [leaf, root], senha, { algorithm: '3des' });
    const der = forge.asn1.toDer(asn).getBytes();
    return Uint8Array.from(der, (ch) => ch.charCodeAt(0));
}
async function preparedPdf() {
    const base = await pades.buildBasePdf({ title: 'Receita', marker: 'regexmed-doc:ABC:HASH', lines: [{ text: 'Amoxicilina 500 mg - 21 cápsulas' }] });
    return pades.prepareForSigning(await pades.addSignaturePlaceholder(base)).pdf;
}
const trust = (p) => [certFromDer(Buffer.from(forge.asn1.toDer(forge.pki.certificateToAsn1(p.root)).getBytes(), 'latin1'))];
const cmsToBuffer = (b64) => Buffer.from(b64, 'base64');

test('A1 no navegador → verificador do servidor aprova (ponta a ponta)', async () => {
    const k = pki(); const pdf = await preparedPdf();
    const r = signPreparedPdf(forge, pdf, p12Bytes(k), 'segredo', { expectedCpf: '123.456.789-09' });
    assert.equal(r.cpf, CPF);
    const signed = pades.embedCms(pdf, cmsToBuffer(r.cmsBase64));
    const v = await verifySignedPdf(signed, { trustRoots: trust(k), expectedCpf: CPF, marker: 'regexmed-doc:ABC:HASH' });
    assert.equal(v.verified, true, v.reason);
    assert.equal(v.info.cpfMascarado, '***.456.789-**');
});

test('senha errada, arquivo inválido e sem chave', () => {
    const k = pki();
    assert.throws(() => loadP12(forge, p12Bytes(k), 'errada'), (e) => e instanceof A1Error && e.code === 'senha');
    assert.throws(() => loadP12(forge, Uint8Array.from([1, 2, 3]), 'x'), (e) => e instanceof A1Error && ['arquivo', 'senha'].includes(e.code));
});

test('certificado vencido é recusado antes de assinar', () => {
    const k = pki({ expired: true });
    assert.throws(() => loadP12(forge, p12Bytes(k), 'segredo'), (e) => e.code === 'vencido');
});

test('CPF diferente do médico ou ausente é recusado', async () => {
    const pdf = await preparedPdf();
    assert.throws(() => signPreparedPdf(forge, pdf, p12Bytes(pki()), 'segredo', { expectedCpf: '11144477735' }), (e) => e.code === 'cpf');
    assert.throws(() => signPreparedPdf(forge, pdf, p12Bytes(pki({ cpf: null })), 'segredo', { expectedCpf: CPF }), (e) => e.code === 'sem-cpf');
});

test('PDF alterado depois de assinado reprova no verificador', async () => {
    const k = pki(); const pdf = await preparedPdf();
    const r = signPreparedPdf(forge, pdf, p12Bytes(k), 'segredo');
    const signed = Buffer.from(pades.embedCms(pdf, cmsToBuffer(r.cmsBase64)));
    signed[signed.indexOf(Buffer.from('Receita'))] ^= 1;
    assert.equal((await verifySignedPdf(signed, { trustRoots: trust(k) })).verified, false);
});

test('raiz diferente da cadeia reprova (não é ICP-Brasil)', async () => {
    const k = pki(); const outra = pki(); const pdf = await preparedPdf();
    const r = signPreparedPdf(forge, pdf, p12Bytes(k), 'segredo');
    const signed = pades.embedCms(pdf, cmsToBuffer(r.cmsBase64));
    assert.equal((await verifySignedPdf(signed, { trustRoots: trust(outra) })).verified, false);
});

test('coveredBytes: recusa PDF sem espaço de assinatura; o resultado não traz a chave nem a senha', async () => {
    const base = await pades.buildBasePdf({ title: 't', lines: [{ text: 'x' }] });
    assert.throws(() => coveredBytes(base), (e) => e.code === 'pdf');
    const k = pki(); const pdf = await preparedPdf();
    const r = signPreparedPdf(forge, pdf, p12Bytes(k, 'segredo-super'), 'segredo-super');
    const dump = JSON.stringify(r);
    assert.equal(dump.includes('segredo-super'), false);
    assert.deepEqual(Object.keys(r).sort(), ['cmsBase64', 'cpf', 'nome']);
});

test('cpfFromCert lê o CPF do CN', () => {
    assert.equal(cpfFromCert(forge, pki().leaf), CPF);
});
