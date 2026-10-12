'use strict';
// Verificação de PDF assinado (PAdES/CMS). `verificada=true` só sai daqui: integridade do conteúdo,
// assinatura criptográfica, validade do certificado e cadeia até uma AC-Raiz confiável.
const crypto = require('node:crypto');
const pkijs = require('pkijs');
const asn1js = require('asn1js');
const { extractSignature } = require('./pades');

pkijs.setEngine('node', new pkijs.CryptoEngine({ name: 'node', crypto: crypto.webcrypto, subtle: crypto.webcrypto.subtle }));

const OID_ICP_PF = '2.16.76.1.3.1'; // dados do titular PF: nascimento(8) + CPF(11) + ...
const OID_ICP_CRM_PREFIX = '2.16.76.1.4.2'; // registro profissional (conselho), quando existir
const OID_CN = '2.5.4.3';

function toArrayBuffer(buf) {
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

function pemToDer(pem) {
    const b64 = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
    return Buffer.from(b64, 'base64');
}

function certFromDer(der) {
    const asn = asn1js.fromBER(toArrayBuffer(Buffer.from(der)));
    if (asn.offset === -1) throw new Error('Certificado inválido.');
    return new pkijs.Certificate({ schema: asn.result });
}

function subjectCn(cert) {
    const tv = cert.subject.typesAndValues.find((t) => t.type === OID_CN);
    return tv ? String(tv.value.valueBlock.value) : '';
}

function issuerCn(cert) {
    const tv = cert.issuer.typesAndValues.find((t) => t.type === OID_CN);
    return tv ? String(tv.value.valueBlock.value) : '';
}

/** Lê os campos ICP-Brasil do SAN (otherName 2.16.76.1.3.1) e, se faltar, tenta "…:CPF" no CN. */
function icpFields(cert) {
    let cpf = null;
    let crm = null;
    const san = (cert.extensions || []).find((e) => e.extnID === '2.5.29.17');
    const names = san && san.parsedValue ? san.parsedValue.altNames || [] : [];
    for (const n of names) {
        if (n.type !== 0 || !n.value) continue; // otherName
        const oid = n.value.typeId;
        const inner = n.value.value;
        let text = '';
        try { text = String(inner.valueBlock.value[0] ? inner.valueBlock.value[0].valueBlock.value : inner.valueBlock.value); } catch (e) { text = ''; }
        if (oid === OID_ICP_PF && /^\d{19,}/.test(text)) cpf = text.slice(8, 19);
        if (oid.startsWith(OID_ICP_CRM_PREFIX) && text) crm = text.trim();
    }
    if (!cpf) {
        const m = subjectCn(cert).match(/:(\d{11})\b/);
        if (m) cpf = m[1];
    }
    return { cpf, crm };
}

function maskCpf(cpf) {
    return cpf && cpf.length === 11 ? `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**` : null;
}

/** Garante que o CMS assinou exatamente `signedBytes` e valida a cadeia. */
async function verifyCms({ cms, signedBytes, trustRoots, now }) {
    const out = { ok: false, reason: null };
    let signed;
    try {
        const asn = asn1js.fromBER(toArrayBuffer(Buffer.from(cms)));
        if (asn.offset === -1) throw new Error('CMS ilegível');
        const ci = new pkijs.ContentInfo({ schema: asn.result });
        signed = new pkijs.SignedData({ schema: ci.content });
    } catch (e) {
        return { ...out, reason: 'Assinatura ilegível.' };
    }
    const certs = (signed.certificates || []).filter((c) => c instanceof pkijs.Certificate);
    if (!certs.length) return { ...out, reason: 'Assinatura sem certificado.' };
    let res;
    try {
        res = await signed.verify({
            signer: 0,
            data: toArrayBuffer(Buffer.from(signedBytes)),
            trustedCerts: trustRoots,
            checkChain: true,
            checkDate: now,
            extendedMode: true,
        });
    } catch (e) {
        // no modo estendido a biblioteca rejeita com os detalhes do que falhou
        if (e && (e.signatureVerified === false || /digest/i.test(String(e.message)))) return { ...out, reason: 'Assinatura não confere com o conteúdo (arquivo alterado).' };
        if (e && e.signerCertificateVerified === false) {
            return { ...out, reason: 'Certificado fora da cadeia confiável ICP-Brasil ou fora da validade.' };
        }
        return { ...out, reason: 'Falha ao verificar a assinatura.' };
    }
    const signerCert = res.signerCertificate || certs[0];
    const base = { signerCert, certs, signatureOk: !!res.signatureVerified, chainOk: !!res.signerCertificateVerified };
    if (!res.signatureVerified) return { ...out, ...base, reason: 'Assinatura não confere com o conteúdo (arquivo alterado).' };
    if (!res.signerCertificateVerified) {
        return { ...out, ...base, reason: 'Certificado fora da cadeia confiável ICP-Brasil ou fora da validade.' };
    }
    return { ...out, ...base, ok: true };
}

/**
 * Verifica um PDF assinado.
 * @param {Buffer} pdf
 * @param {{trustRoots: pkijs.Certificate[], now?: Date, expectedCpf?: string, marker?: string}} opts
 * @returns {Promise<{verified:boolean, reason?:string, info?:object}>}
 */
async function verifySignedPdf(pdf, opts) {
    const { trustRoots = [], now = new Date(), expectedCpf, marker } = opts || {};
    const sig = extractSignature(pdf);
    if (!sig) return { verified: false, reason: 'O PDF não possui assinatura digital.' };
    if (sig.invalid) return { verified: false, reason: sig.invalid };
    if (!sig.coversWholeFile) return { verified: false, reason: 'Há conteúdo depois da assinatura (arquivo alterado).' };
    if (marker && !Buffer.from(pdf).toString('latin1').includes(marker)) {
        return { verified: false, reason: 'O PDF não corresponde a este documento.' };
    }
    const r = await verifyCms({ cms: sig.cms, signedBytes: sig.signedBytes, trustRoots, now });
    if (!r.ok) return { verified: false, reason: r.reason };
    const { cpf, crm } = icpFields(r.signerCert);
    if (expectedCpf) {
        if (!cpf) return { verified: false, reason: 'O certificado não traz o CPF do titular.' };
        if (cpf !== String(expectedCpf).replace(/\D/g, '')) {
            return { verified: false, reason: 'O certificado não pertence ao médico emitente.' };
        }
    }
    const c = r.signerCert;
    return {
        verified: true,
        info: {
            signatario: subjectCn(c).replace(/:\d{11}$/, ''),
            cpfMascarado: maskCpf(cpf),
            crm: crm || null,
            serial: c.serialNumber.valueBlock.valueHexView
                ? Buffer.from(c.serialNumber.valueBlock.valueHexView).toString('hex') : '',
            emissor: issuerCn(c),
            validadeAte: c.notAfter.value.toISOString(),
            hashPdf: crypto.createHash('sha256').update(pdf).digest('hex'),
        },
    };
}

module.exports = { verifySignedPdf, verifyCms, icpFields, certFromDer, pemToDer, maskCpf, toArrayBuffer, OID_ICP_PF };
