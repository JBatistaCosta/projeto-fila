'use strict';
// Orquestração da assinatura de uma receita (sem Firebase: dependências injetadas, testável).
const crypto = require('node:crypto');
const pades = require('./pades');
const { verifySignedPdf } = require('./verify');

const MAX_PDF_BYTES = 5 * 1024 * 1024;
const onlyDigits = (v) => String(v || '').replace(/\D/g, '');

/** Linhas do PDF a partir do registro `receita_documentos/{id}` (só o que já é público no resumo). */
function receitaLines(docId, d, url) {
    const r = d.resumo || {};
    const em = r.emitente || {};
    const lines = [
        { text: String(d.grupoRotulo || d.grupo || 'Receita'), size: 16, bold: true, gap: 6 },
        { text: `Emitente: ${em.nome || ''} - ${em.conselho || ''} ${em.numero || ''}/${em.uf || ''}`, bold: true },
        { text: `Unidade: ${r.unidade || ''}` },
        { text: `Paciente (iniciais): ${r.pacienteIniciais || ''}`, gap: 8 },
        { text: 'Itens prescritos', bold: true, gap: 2 },
    ];
    for (const it of r.itens || []) lines.push({ text: `- ${it.nome}${it.quantidade ? ` (${it.quantidade})` : ''}` });
    lines.push({ text: '', gap: 8 });
    lines.push({ text: `Código: ${d.codigoCurto || ''}   Documento nº ${d.numero || ''}` });
    lines.push({ text: `Resumo (hash): ${d.hash || ''}`, size: 8 });
    if (url) lines.push({ text: `Verificação: ${url}`, size: 9 });
    return lines;
}

/** PDF base (sem assinatura), determinístico para o mesmo registro. */
async function buildReceitaPdf(docId, d, url) {
    return pades.buildBasePdf({
        title: 'Receita', marker: pades.docMarker(docId, d.hash), lines: receitaLines(docId, d, url),
    });
}

/** Resultado gravável de uma verificação aprovada (campo `assinatura` do documento). */
function signatureRecord(verification, { pdfPath, assinadoEm }) {
    const i = verification.info;
    return {
        tipo: 'icp-brasil', verificada: true, nivel: 'qualificada',
        signatario: i.signatario, cpfMascarado: i.cpfMascarado, crm: i.crm, serial: i.serial, emissor: i.emissor,
        hashPdf: i.hashPdf, pdfPath, assinadoEm,
    };
}

/**
 * Via "enviar PDF assinado": confere tamanho, vínculo com o documento, assinatura, cadeia e CPF.
 */
async function checkUploadedPdf({ pdf, docId, hash, expectedCpf, trustRoots, now }) {
    if (!pdf || !pdf.length) return { verified: false, reason: 'Arquivo vazio.' };
    if (pdf.length > MAX_PDF_BYTES) return { verified: false, reason: 'Arquivo maior que 5 MB.' };
    if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') return { verified: false, reason: 'O arquivo não é um PDF.' };
    return verifySignedPdf(pdf, { trustRoots, now, expectedCpf: onlyDigits(expectedCpf) || undefined, marker: pades.docMarker(docId, hash) });
}

/**
 * Via provedor em nuvem (IntegraICP): confere o CPF do certificado, prepara o PDF, pede ao provedor a
 * assinatura do SHA-256 do que será coberto, embute e VERIFICA com o mesmo verificador.
 */
async function signWithCloud({ basePdf, client, credentialId, verifier, expectedCpf, trustRoots, now, docId, hash, policy = 'CMS' }) {
    const cred = await client.credential({ credentialId, verifier });
    if (expectedCpf && cred.cpf && onlyDigits(cred.cpf) !== onlyDigits(expectedCpf)) {
        return { verified: false, reason: 'O certificado escolhido não pertence ao médico emitente.' };
    }
    const withPh = await pades.addSignaturePlaceholder(basePdf);
    const { pdf, digest } = pades.prepareForSigning(withPh);
    const sig = await client.sign({
        credentialId, verifier, digestBase64: digest.toString('base64'), contentId: String(docId), description: 'Receita médica', policy,
    });
    let signed;
    try { signed = pades.embedCms(pdf, sig.signedContent); } catch (e) { return { verified: false, reason: e.message }; }
    const v = await checkUploadedPdf({ pdf: signed, docId, hash, expectedCpf, trustRoots, now });
    return { ...v, pdf: signed };
}

/** O PDF assinado devolvido pelo provedor é o nosso? (atualização incremental preserva os bytes originais; senão, vale a marca interna) */
function belongsToBase(base, signed) {
    const b = Buffer.from(base); const sg = Buffer.from(signed);
    return sg.length > b.length && sg.subarray(0, b.length).equals(b);
}

async function comRetentativa(fn, vezes = 2) {
    let ultimo;
    for (let i = 0; i <= vezes; i++) {
        try { return await fn(); } catch (e) { ultimo = e; if (e && e.http && e.http < 500 && e.http !== 429) throw e; }
    }
    throw ultimo;
}

/**
 * Via Certillion (agregador): troca o code, CONFERE o CPF de quem autorizou ANTES de qualquer cobrança, envia o PDF,
 * assina (PAdES AD_RB, 1 chamada: R2) e baixa; depois VERIFICA com o mesmo verificador (cadeia ICP-Brasil, CPF, integridade).
 * Retentativa só em upload e download (nunca na assinatura, que é cobrada).
 */
async function signWithCertillion({ client, code, verifier, psc, redirectUri, basePdf, expectedCpf, trustRoots, now, docId, hash }) {
    const tk = await client.token({ code, verifier, psc, redirectUri });
    return signWithCertillionToken({ client, signingToken: tk.accessToken, authorizedCpf: tk.cpf, basePdf, expectedCpf, trustRoots, now, docId, hash });
}

/**
 * Mesmo fluxo a partir de um token de assinatura JÁ obtido (sessão de certificado ativo): não pede nova autorização ao médico.
 * `authorizedCpf` (quando conhecido) é conferido antes de qualquer cobrança; `certificateAlias` escolhe o certificado do provedor.
 */
async function signWithCertillionToken({ client, signingToken, authorizedCpf, basePdf, expectedCpf, trustRoots, now, docId, hash, certificateAlias }) {
    if (expectedCpf && authorizedCpf && onlyDigits(authorizedCpf) !== onlyDigits(expectedCpf)) {
        return { verified: false, reason: 'O certificado escolhido não pertence ao médico emitente.' };
    }
    const clientToken = await client.clientToken();
    const documentHash = await comRetentativa(() => client.upload(basePdf, clientToken, `receita-${docId}.pdf`));
    const sig = await client.sign({ documentHash, signingToken, certificateAlias });
    const signed = await comRetentativa(() => client.download(sig.transaction, clientToken));
    const marker = belongsToBase(basePdf, signed) ? undefined : pades.docMarker(docId, hash);
    const v = await verifySignedPdf(signed, { trustRoots, now, expectedCpf: onlyDigits(expectedCpf) || undefined, marker });
    if (!Buffer.from(signed).subarray(0, 5).equals(Buffer.from('%PDF-'))) return { verified: false, reason: 'O serviço de assinatura não devolveu um PDF.' };
    return { ...v, pdf: Buffer.from(signed) };
}

module.exports = { belongsToBase, signWithCertillion, signWithCertillionToken, MAX_PDF_BYTES, receitaLines, buildReceitaPdf, signatureRecord, checkUploadedPdf, signWithCloud, onlyDigits };
