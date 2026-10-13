// src/services/a1Signer.js
// Assinatura com certificado A1 (.pfx/.p12) NO NAVEGADOR. A chave privada e a senha nunca saem daqui: só o CMS
// (assinatura) é enviado ao servidor, que embute no PDF e verifica (cadeia ICP-Brasil, CPF, integridade).
// Nada é gravado em localStorage/sessionStorage/IndexedDB. Recebe o `forge` (node-forge) por parâmetro.

export class A1Error extends Error {
    constructor(message, code) { super(message); this.name = 'A1Error'; this.code = code; }
}

const OID_ICP_PF = '2.16.76.1.3.1';

const bytesToBinary = (u8) => {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return s;
};

/** Lê o CPF (11 dígitos) do certificado: otherName 2.16.76.1.3.1 (ICP-Brasil) ou "NOME:CPF" no CN. */
export function cpfFromCert(forge, cert) {
    try {
        const ext = cert.getExtension('subjectAltName');
        for (const n of (ext && ext.altNames) || []) {
            if (n.type !== 0 || !n.value) continue;
            const asn = forge.asn1.fromDer(n.value);
            const oid = forge.asn1.derToOid(asn.value[0].value);
            if (oid !== OID_ICP_PF) continue;
            let text = asn.value[1].value[0].value;
            if (typeof text !== 'string') continue;
            if (/^\d{19,}/.test(text)) return text.slice(8, 19);
        }
    } catch { /* tenta pelo CN */ }
    const cn = cert.subject.getField('CN');
    const m = cn && String(cn.value).match(/:(\d{11})\b/);
    return m ? m[1] : null;
}

/**
 * Abre o PKCS#12. Devolve { key, cert, chain, cpf, nome, validoAte }. Erros em português (A1Error).
 * @param {object} forge
 * @param {ArrayBuffer|Uint8Array} p12Bytes
 * @param {string} password
 */
export function loadP12(forge, p12Bytes, password, now = new Date()) {
    let p12;
    try {
        const u8 = p12Bytes instanceof Uint8Array ? p12Bytes : new Uint8Array(p12Bytes);
        const asn = forge.asn1.fromDer(forge.util.createBuffer(bytesToBinary(u8)));
        p12 = forge.pkcs12.pkcs12FromAsn1(asn, false, String(password ?? ''));
    } catch (e) {
        if (/mac|password|invalid/i.test(String(e && e.message))) throw new A1Error('Senha incorreta ou arquivo de certificado inválido.', 'senha');
        throw new A1Error('Não foi possível ler o arquivo. Use o certificado A1 em formato .pfx ou .p12.', 'arquivo');
    }
    const keyBags = (p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] || [])
        .concat(p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] || []);
    const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || [];
    const key = keyBags[0] && keyBags[0].key;
    if (!key) throw new A1Error('O arquivo não contém a chave privada do certificado.', 'sem-chave');
    const certs = certBags.map((b) => b.cert).filter(Boolean);
    const pub = forge.pki.publicKeyToPem(forge.pki.setRsaPublicKey(key.n, key.e));
    const cert = certs.find((c) => forge.pki.publicKeyToPem(c.publicKey) === pub);
    if (!cert) throw new A1Error('Nenhum certificado do arquivo corresponde à chave privada.', 'sem-certificado');
    if (now < cert.validity.notBefore || now > cert.validity.notAfter) throw new A1Error('Este certificado está fora da validade.', 'vencido');
    const cn = cert.subject.getField('CN');
    return {
        key, cert, chain: certs, cpf: cpfFromCert(forge, cert), nome: cn ? String(cn.value).replace(/:\d{11}$/, '') : '',
        validoAte: cert.validity.notAfter.toISOString(),
    };
}

/** Localiza /ByteRange e /Contents < ... > no PDF preparado pelo servidor e devolve os bytes que serão assinados. */
export function coveredBytes(pdf) {
    const s = bytesToBinary(pdf);
    const m = s.match(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/);
    if (!m) throw new A1Error('PDF sem espaço de assinatura.', 'pdf');
    const [a, b, c, d] = m.slice(1, 5).map(Number);
    if (a !== 0 || b <= 0 || c <= b || c + d !== pdf.length) throw new A1Error('PDF preparado inválido.', 'pdf');
    const out = new Uint8Array(b + d);
    out.set(pdf.subarray(0, b), 0);
    out.set(pdf.subarray(c, c + d), b);
    return out;
}

/** CMS destacado (CAdES-BES: SHA-256 + atributos assinados) sobre os bytes cobertos. Devolve DER em Uint8Array. */
export function signCms(forge, covered, p12, now = new Date()) {
    const p7 = forge.pkcs7.createSignedData();
    p7.content = forge.util.createBuffer(bytesToBinary(covered));
    const seen = new Set();
    for (const c of [p12.cert, ...p12.chain]) {
        const id = forge.pki.getPublicKeyFingerprint(c.publicKey, { encoding: 'hex' }) + c.serialNumber;
        if (!seen.has(id)) { seen.add(id); p7.addCertificate(c); }
    }
    p7.addSigner({
        key: p12.key, certificate: p12.cert, digestAlgorithm: forge.pki.oids.sha256,
        authenticatedAttributes: [
            { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
            { type: forge.pki.oids.messageDigest },
            { type: forge.pki.oids.signingTime, value: now },
        ],
    });
    p7.sign({ detached: true });
    const der = forge.asn1.toDer(p7.toAsn1()).getBytes();
    const out = new Uint8Array(der.length);
    for (let i = 0; i < der.length; i++) out[i] = der.charCodeAt(i);
    return out;
}

/** Fluxo completo: abre o .pfx, assina o PDF preparado e devolve { cmsBase64, cpf, nome }; descarta a chave ao terminar. */
export function signPreparedPdf(forge, pdfBytes, p12Bytes, password, { expectedCpf, now = new Date() } = {}) {
    const p12 = loadP12(forge, p12Bytes, password, now);
    try {
        if (expectedCpf) {
            const want = String(expectedCpf).replace(/\D/g, '');
            if (!p12.cpf) throw new A1Error('Este certificado não traz o CPF do titular.', 'sem-cpf');
            if (p12.cpf !== want) throw new A1Error('Este certificado não pertence ao médico (CPF diferente do cadastrado em "Dados do profissional").', 'cpf');
        }
        const cms = signCms(forge, coveredBytes(pdfBytes), p12, now);
        let bin = '';
        for (let i = 0; i < cms.length; i += 0x8000) bin += String.fromCharCode.apply(null, cms.subarray(i, i + 0x8000));
        return { cmsBase64: btoa(bin), cpf: p12.cpf, nome: p12.nome };
    } finally {
        p12.key = null; p12.chain = null; p12.cert = null; // a chave não fica retida
    }
}
