'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const pades = require('./pades');
const { verifySignedPdf } = require('./verify');
const { makePki, signDetached } = require('./testPki');

async function signedPdf(pki, { marker = 'regexmed-doc:ABC:HASH' } = {}) {
    const base = await pades.buildBasePdf({ title: 'Receita', marker, lines: [{ text: 'Amoxicilina 500 mg - 21 cápsulas' }] });
    const withPh = await pades.addSignaturePlaceholder(base);
    const { pdf, digest } = pades.prepareForSigning(withPh);
    assert.equal(digest.length, 32);
    // o assinante externo assina os bytes cobertos pelo ByteRange
    const sig = pades.extractSignature(pdf);
    const cms = await signDetached({ data: sig.signedBytes, leaf: pki.leaf, root: pki.root, leafKey: pki.leafKey });
    return pades.embedCms(pdf, cms);
}

test('PDF assinado por certificado da cadeia confiável é verificado', async () => {
    const pki = await makePki({ cpf: '12345678909' });
    const pdf = await signedPdf(pki);
    const r = await verifySignedPdf(pdf, { trustRoots: [pki.root], expectedCpf: '123.456.789-09', marker: 'regexmed-doc:ABC:HASH' });
    assert.equal(r.verified, true, r.reason);
    assert.equal(r.info.cpfMascarado, '***.456.789-**');
    assert.match(r.info.signatario, /MEDICO TESTE/);
});

test('alterar um byte do PDF reprova', async () => {
    const pki = await makePki();
    const pdf = Buffer.from(await signedPdf(pki));
    const at = pdf.indexOf(Buffer.from('Receita'));
    pdf[at] = pdf[at] ^ 0x01;
    const r = await verifySignedPdf(pdf, { trustRoots: [pki.root] });
    assert.equal(r.verified, false);
    assert.match(r.reason, /não confere/);
});

test('conteúdo acrescentado depois da assinatura reprova', async () => {
    const pki = await makePki();
    const pdf = Buffer.concat([await signedPdf(pki), Buffer.from('\n%%EOF\n')]);
    const r = await verifySignedPdf(pdf, { trustRoots: [pki.root] });
    assert.equal(r.verified, false);
});

test('cadeia fora das raízes confiáveis reprova', async () => {
    const pki = await makePki();
    const other = await makePki();
    const r = await verifySignedPdf(await signedPdf(pki), { trustRoots: [other.root] });
    assert.equal(r.verified, false);
    assert.match(r.reason, /cadeia/);
});

test('sem nenhuma raiz confiável reprova', async () => {
    const pki = await makePki();
    const r = await verifySignedPdf(await signedPdf(pki), { trustRoots: [] });
    assert.equal(r.verified, false);
});

test('certificado vencido reprova', async () => {
    const pki = await makePki({ expired: true });
    const r = await verifySignedPdf(await signedPdf(pki), { trustRoots: [pki.root] });
    assert.equal(r.verified, false);
    assert.match(r.reason, /cadeia|validade/);
});

test('CPF do certificado diferente do médico emitente reprova', async () => {
    const pki = await makePki({ cpf: '12345678909' });
    const r = await verifySignedPdf(await signedPdf(pki), { trustRoots: [pki.root], expectedCpf: '11144477735' });
    assert.equal(r.verified, false);
    assert.match(r.reason, /emitente/);
});

test('certificado sem CPF não passa quando o CPF é exigido', async () => {
    const pki = await makePki({ cpf: null });
    const r = await verifySignedPdf(await signedPdf(pki), { trustRoots: [pki.root], expectedCpf: '12345678909' });
    assert.equal(r.verified, false);
    assert.match(r.reason, /CPF/);
});

test('PDF de outro documento (marca diferente) reprova', async () => {
    const pki = await makePki();
    const r = await verifySignedPdf(await signedPdf(pki, { marker: 'regexmed-doc:OUTRO:X' }), { trustRoots: [pki.root], marker: 'regexmed-doc:ABC:HASH' });
    assert.equal(r.verified, false);
});

test('PDF sem assinatura é recusado', async () => {
    const base = await pades.buildBasePdf({ title: 'x', lines: [{ text: 'oi' }] });
    const r = await verifySignedPdf(base, { trustRoots: [] });
    assert.equal(r.verified, false);
    assert.match(r.reason, /não possui assinatura/);
});

test('o PDF base é determinístico', async () => {
    const a = await pades.buildBasePdf({ title: 't', marker: 'm', lines: [{ text: 'a' }] });
    const b = await pades.buildBasePdf({ title: 't', marker: 'm', lines: [{ text: 'a' }] });
    assert.equal(crypto.createHash('sha256').update(a).digest('hex'), crypto.createHash('sha256').update(b).digest('hex'));
});
