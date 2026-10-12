'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const svc = require('./service');
const pades = require('./pades');
const { makePki, signDetached } = require('./testPki');

const DOC = {
    hash: 'a1b2c3d4e5f6', codigoCurto: 'K7M4-2QXP-9TZB', numero: 7, grupo: 'simples',
    resumo: { itens: [{ nome: 'Amoxicilina 500 mg', quantidade: '21 cápsulas' }], emitente: { nome: 'Dra. Ana', conselho: 'CRM', numero: '123', uf: 'SP' }, unidade: 'UPA Centro', pacienteIniciais: 'M.S.' },
};
const ID = 'ABCDEFGHIJKLMNOPQRSTUV';

// Provedor simulado: recebe só o digest e devolve um CMS (como o IntegraICP deve fazer na política CMS)
function fakeClient(pki, { cpf = '12345678909', tamper = false } = {}) {
    return {
        credential: async () => ({ cpf }),
        sign: async ({ digestBase64 }) => {
            const digest = Buffer.from(digestBase64, 'base64');
            const cms = await signDetached({ digest: tamper ? Buffer.alloc(32, 1) : digest, leaf: pki.leaf, root: pki.root, leafKey: pki.leafKey });
            return { signedContent: cms };
        },
    };
}

test('PDF base: mesmo registro => mesmos bytes; marca do documento presente', async () => {
    const a = await svc.buildReceitaPdf(ID, DOC, 'https://x/v/' + ID);
    const b = await svc.buildReceitaPdf(ID, DOC, 'https://x/v/' + ID);
    assert.ok(a.equals(b));
    assert.ok(a.toString('latin1').includes(pades.docMarker(ID, DOC.hash)));
});

test('nuvem: assina o digest, embute e o verificador aprova', async () => {
    const pki = await makePki({ cpf: '12345678909' });
    const base = await svc.buildReceitaPdf(ID, DOC);
    const r = await svc.signWithCloud({ basePdf: base, client: fakeClient(pki), credentialId: 'k', verifier: 'v', expectedCpf: '123.456.789-09', trustRoots: [pki.root], docId: ID, hash: DOC.hash });
    assert.equal(r.verified, true, r.reason);
    const rec = svc.signatureRecord(r, { pdfPath: 'p', assinadoEm: new Date() });
    assert.equal(rec.verificada, true);
    assert.equal(rec.tipo, 'icp-brasil');
    assert.match(rec.hashPdf, /^[0-9a-f]{64}$/);
});

test('nuvem: CPF do certificado diferente do médico => recusa antes de assinar', async () => {
    const pki = await makePki({ cpf: '12345678909' });
    let signed = false;
    const client = { credential: async () => ({ cpf: '11144477735' }), sign: async () => { signed = true; } };
    const r = await svc.signWithCloud({ basePdf: await svc.buildReceitaPdf(ID, DOC), client, credentialId: 'k', verifier: 'v', expectedCpf: '12345678909', trustRoots: [pki.root], docId: ID, hash: DOC.hash });
    assert.equal(r.verified, false);
    assert.equal(signed, false);
});

test('nuvem: provedor devolve assinatura que não confere => não verificada', async () => {
    const pki = await makePki();
    const r = await svc.signWithCloud({ basePdf: await svc.buildReceitaPdf(ID, DOC), client: fakeClient(pki, { tamper: true }), credentialId: 'k', verifier: 'v', expectedCpf: '12345678909', trustRoots: [pki.root], docId: ID, hash: DOC.hash });
    assert.equal(r.verified, false);
});

test('nuvem: sem raízes ICP-Brasil nada é verificado (falha segura)', async () => {
    const pki = await makePki();
    const r = await svc.signWithCloud({ basePdf: await svc.buildReceitaPdf(ID, DOC), client: fakeClient(pki), credentialId: 'k', verifier: 'v', expectedCpf: '12345678909', trustRoots: [], docId: ID, hash: DOC.hash });
    assert.equal(r.verified, false);
});

test('envio: PDF assinado por outro programa passa; de outro documento não', async () => {
    const pki = await makePki();
    const base = await svc.buildReceitaPdf(ID, DOC);
    const { pdf } = pades.prepareForSigning(await pades.addSignaturePlaceholder(base));
    const s = pades.extractSignature(pdf);
    const cms = await signDetached({ data: s.signedBytes, leaf: pki.leaf, root: pki.root, leafKey: pki.leafKey });
    const signed = pades.embedCms(pdf, cms);
    const ok = await svc.checkUploadedPdf({ pdf: signed, docId: ID, hash: DOC.hash, expectedCpf: '12345678909', trustRoots: [pki.root] });
    assert.equal(ok.verified, true, ok.reason);
    const outro = await svc.checkUploadedPdf({ pdf: signed, docId: 'ZZZZZZZZZZZZZZZZZZZZZZ', hash: DOC.hash, expectedCpf: '12345678909', trustRoots: [pki.root] });
    assert.equal(outro.verified, false);
});

test('envio: recusa arquivo vazio, grande e não-PDF', async () => {
    assert.equal((await svc.checkUploadedPdf({ pdf: Buffer.alloc(0), docId: ID, hash: 'h', trustRoots: [] })).verified, false);
    assert.equal((await svc.checkUploadedPdf({ pdf: Buffer.from('hello world'), docId: ID, hash: 'h', trustRoots: [] })).verified, false);
    assert.match((await svc.checkUploadedPdf({ pdf: Buffer.alloc(svc.MAX_PDF_BYTES + 1), docId: ID, hash: 'h', trustRoots: [] })).reason, /5 MB/);
});
