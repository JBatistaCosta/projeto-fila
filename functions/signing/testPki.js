'use strict';
// Apoio só para TESTES e desenvolvimento: gera AC-Raiz e certificados de teste, e assina com CMS.
// Nada disto é ICP-Brasil: certificados de teste nunca viram "verificada" em produção
// (a produção só confia nas raízes empacotadas em signing/icp-roots/).
const crypto = require('node:crypto');
const pkijs = require('pkijs');
const asn1js = require('asn1js');
const { toArrayBuffer } = require('./verify');

const subtle = crypto.webcrypto.subtle;
const ALG = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };

function name(cn) {
    return [new pkijs.AttributeTypeAndValue({ type: '2.5.4.3', value: new asn1js.Utf8String({ value: cn }) })];
}

function otherNameCpf(cpf, birth = '01011980') {
    const text = `${birth}${cpf}00000000000000000000000000000000`.slice(0, 19 + 20);
    return new pkijs.GeneralName({
        type: 0,
        value: new asn1js.Sequence({
            value: [
                new asn1js.ObjectIdentifier({ value: '2.16.76.1.3.1' }),
                new asn1js.Constructed({ idBlock: { tagClass: 3, tagNumber: 0 }, value: [new asn1js.OctetString({ valueHex: Buffer.from(text, 'latin1') })] }),
            ],
        }),
    });
}

async function makeCert({ cn, issuer, issuerKey, isCa, cpf, notBefore, notAfter }) {
    const keys = await subtle.generateKey(ALG, true, ['sign', 'verify']);
    const cert = new pkijs.Certificate();
    cert.version = 2;
    cert.serialNumber = new asn1js.Integer({ value: Math.floor(Math.random() * 1e9) + 1 });
    cert.subject.typesAndValues = name(cn);
    cert.issuer.typesAndValues = issuer ? issuer.subject.typesAndValues : name(cn);
    cert.notBefore.value = notBefore || new Date(Date.now() - 86400e3);
    cert.notAfter.value = notAfter || new Date(Date.now() + 365 * 86400e3);
    const ext = [new pkijs.Extension({
        extnID: '2.5.29.19', critical: true,
        extnValue: new pkijs.BasicConstraints({ cA: !!isCa }).toSchema().toBER(false),
    })];
    if (cpf) {
        ext.push(new pkijs.Extension({
            extnID: '2.5.29.17', critical: false,
            extnValue: new pkijs.GeneralNames({ names: [otherNameCpf(cpf)] }).toSchema().toBER(false),
        }));
    }
    cert.extensions = ext;
    await cert.subjectPublicKeyInfo.importKey(keys.publicKey);
    await cert.sign(issuerKey || keys.privateKey, 'SHA-256');
    return { cert, privateKey: keys.privateKey };
}

/** AC-Raiz de teste + certificado de médico (opcionalmente com CPF no padrão ICP-Brasil). */
async function makePki({ cpf = '12345678909', cn = 'MEDICO TESTE', expired = false } = {}) {
    const root = await makeCert({ cn: 'AC Raiz de Teste', isCa: true });
    const day = 86400e3;
    const leaf = await makeCert({
        cn: cpf ? `${cn}:${cpf}` : cn, issuer: root.cert, issuerKey: root.privateKey, cpf,
        notBefore: expired ? new Date(Date.now() - 400 * day) : undefined,
        notAfter: expired ? new Date(Date.now() - 30 * day) : undefined,
    });
    return { root: root.cert, leaf: leaf.cert, leafKey: leaf.privateKey };
}

/** CMS destacado (detached) sobre `data`, como um assinador externo faria. */
async function signDetached({ data, digest, leaf, root, leafKey }) {
    // `digest` = o provedor só recebe o SHA-256 (não o conteúdo)
    const signed = new pkijs.SignedData({
        version: 1,
        encapContentInfo: new pkijs.EncapsulatedContentInfo({ eContentType: '1.2.840.113549.1.7.1' }),
        signerInfos: [new pkijs.SignerInfo({
            version: 1,
            sid: new pkijs.IssuerAndSerialNumber({ issuer: leaf.issuer, serialNumber: leaf.serialNumber }),
            signedAttrs: new pkijs.SignedAndUnsignedAttributes({
                type: 0,
                attributes: [
                    new pkijs.Attribute({ type: '1.2.840.113549.1.9.3', values: [new asn1js.ObjectIdentifier({ value: '1.2.840.113549.1.7.1' })] }),
                    new pkijs.Attribute({ type: '1.2.840.113549.1.9.5', values: [new asn1js.UTCTime({ valueDate: new Date() })] }),
                    new pkijs.Attribute({ type: '1.2.840.113549.1.9.4', values: [new asn1js.OctetString({ valueHex: toArrayBuffer(digest ? Buffer.from(digest) : crypto.createHash('sha256').update(Buffer.from(data)).digest()) })] }),
                ],
            }),
        })],
        certificates: root ? [leaf, root] : [leaf],
    });
    await signed.sign(leafKey, 0, 'SHA-256', toArrayBuffer(Buffer.from(data || '')));
    const ci = new pkijs.ContentInfo({ contentType: '1.2.840.113549.1.7.2', content: signed.toSchema(true) });
    return Buffer.from(ci.toSchema().toBER(false));
}

module.exports = { makePki, signDetached };
