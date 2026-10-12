'use strict';
// PAdES (assinatura de PDF) com assinante EXTERNO: o sistema só prepara o PDF, calcula o hash
// do que será assinado e embute o CMS devolvido por quem tem a chave (provedor em nuvem, A1 no
// navegador, token). A chave privada nunca passa por aqui.
const crypto = require('node:crypto');
const { PDFDocument, StandardFonts, PDFName, PDFString } = require('pdf-lib');
const { pdflibAddPlaceholder } = require('@signpdf/placeholder-pdf-lib');

const SIGNATURE_LENGTH = 16384; // bytes reservados para o CMS (cadeia ICP-Brasil costuma caber)
const BYTE_RANGE_PLACEHOLDER = '/ByteRange [ 0 /********** /********** /********** ]';

function sha256(buf) {
    return crypto.createHash('sha256').update(buf).digest();
}

/** Marca gravada no PDF (Assunto) para ligar o arquivo ao documento do sistema. */
function docMarker(docId, hash) {
    return `regexmed-doc:${docId}:${hash}`;
}

/** Acrescenta ao PDF (ainda sem assinatura) o espaço reservado da assinatura. */
async function addSignaturePlaceholder(pdfBytes, { reason = 'Receita médica', name = '', location = 'Brasil' } = {}) {
    const doc = await PDFDocument.load(pdfBytes);
    pdflibAddPlaceholder({
        pdfDoc: doc,
        reason,
        contactInfo: '',
        name: name || 'Assinatura digital',
        location,
        signatureLength: SIGNATURE_LENGTH,
        subFilter: 'ETSI.CAdES.detached',
    });
    return Buffer.from(await doc.save({ useObjectStreams: false }));
}

function locateSignature(buf) {
    const s = buf.toString('latin1');
    const brAt = s.indexOf(BYTE_RANGE_PLACEHOLDER);
    if (brAt < 0) throw new Error('PDF sem espaço de assinatura.');
    const cAt = s.indexOf('/Contents <', brAt);
    if (cAt < 0) throw new Error('PDF sem /Contents da assinatura.');
    const hexStart = cAt + '/Contents <'.length;
    const hexEnd = s.indexOf('>', hexStart);
    return { brAt, hexStart, hexEnd }; // hexEnd aponta para o '>'
}

/**
 * Fixa o /ByteRange e devolve { pdf, digest }: o PDF pronto para receber o CMS e o SHA-256 do
 * conteúdo que o médico/provedor deve assinar.
 */
function prepareForSigning(pdfWithPlaceholder) {
    const buf = Buffer.from(pdfWithPlaceholder);
    const { brAt, hexStart, hexEnd } = locateSignature(buf);
    const a = 0;
    const b = hexStart - 1; // até antes do '<'
    const c = hexEnd + 1; // depois do '>'
    const d = buf.length - c;
    const text = `/ByteRange [ ${a} ${b} ${c} ${d} ]`.padEnd(BYTE_RANGE_PLACEHOLDER.length, ' ');
    if (text.length !== BYTE_RANGE_PLACEHOLDER.length) throw new Error('ByteRange não coube no espaço reservado.');
    buf.write(text, brAt, 'latin1');
    const signed = Buffer.concat([buf.subarray(a, b), buf.subarray(c, c + d)]);
    return { pdf: buf, digest: sha256(signed), capacityBytes: (hexEnd - hexStart) / 2 };
}

/** Coloca o CMS (DER) no espaço reservado. */
function embedCms(preparedPdf, cmsDer) {
    const buf = Buffer.from(preparedPdf);
    const s = buf.toString('latin1');
    const cAt = s.search(/\/Contents </);
    const hexStart = cAt + '/Contents <'.length;
    const hexEnd = s.indexOf('>', hexStart);
    const room = hexEnd - hexStart;
    const hex = Buffer.from(cmsDer).toString('hex');
    if (hex.length > room) throw new Error('Assinatura maior que o espaço reservado no PDF.');
    buf.write(hex.padEnd(room, '0'), hexStart, 'latin1');
    return buf;
}

/** Lê ByteRange e CMS de um PDF assinado (qualquer programa), sem confiar em nada. */
function extractSignature(pdfBytes) {
    const buf = Buffer.from(pdfBytes);
    const s = buf.toString('latin1');
    // última assinatura do arquivo
    const all = [...s.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g)];
    if (!all.length) return null;
    const m = all[all.length - 1];
    const [a, b, c, d] = m.slice(1, 5).map(Number);
    if (a !== 0 || b <= 0 || c <= b || c + d > buf.length) return { invalid: 'ByteRange inválido.' };
    const between = s.slice(b, c);
    const hm = between.match(/<([0-9a-fA-F\s\0]+)>/);
    if (!hm) return { invalid: 'Assinatura (Contents) não encontrada.' };
    const hex = hm[1].replace(/[\s\0]+/g, "");
    let cms = Buffer.from(hex, 'hex');
    // remove o preenchimento de zeros do fim: o DER diz o tamanho real
    cms = trimDer(cms);
    const signedBytes = Buffer.concat([buf.subarray(a, b), buf.subarray(c, c + d)]);
    return { cms, signedBytes, coversWholeFile: c + d === buf.length, byteRange: [a, b, c, d] };
}

function trimDer(buf) {
    if (buf[0] !== 0x30) return buf;
    let len;
    let off;
    if (buf[1] < 0x80) { len = buf[1]; off = 2; } else {
        const n = buf[1] & 0x7f;
        len = 0;
        for (let i = 0; i < n; i++) len = (len * 256) + buf[2 + i];
        off = 2 + n;
    }
    return buf.subarray(0, off + len);
}

/** PDF simples e determinístico (texto) com a marca do documento no Assunto. */
async function buildBasePdf({ title, lines, marker }) {
    const doc = await PDFDocument.create();
    doc.setTitle(title || 'Receita');
    // texto puro no dicionário Info (fácil de conferir nos bytes do arquivo)
    doc.context.lookup(doc.context.trailerInfo.Info).set(PDFName.of('RegexmedDoc'), PDFString.of(marker || ''));
    doc.setProducer('Fila de Atendimento');
    doc.setCreator('Fila de Atendimento');
    const fixed = new Date('2000-01-01T00:00:00Z');
    doc.setCreationDate(fixed);
    doc.setModificationDate(fixed);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    let page = doc.addPage([595, 842]);
    let y = 800;
    for (const ln of lines) {
        const f = ln.bold ? bold : font;
        const size = ln.size || 11;
        const text = String(ln.text ?? '');
        for (const part of wrap(text, f, size, 495)) {
            if (y < 90) { page = doc.addPage([595, 842]); y = 800; }
            page.drawText(part, { x: 50, y, size, font: f });
            y -= size + 5;
        }
        y -= ln.gap || 0;
    }
    return Buffer.from(await doc.save({ useObjectStreams: false }));
}

function wrap(text, font, size, maxWidth) {
    const out = [];
    for (const raw of text.split('\n')) {
        let cur = '';
        for (const w of raw.split(' ')) {
            const t = cur ? `${cur} ${w}` : w;
            if (font.widthOfTextAtSize(safe(t), size) > maxWidth && cur) { out.push(safe(cur)); cur = w; } else cur = t;
        }
        out.push(safe(cur));
    }
    return out;
}

// Helvetica padrão só desenha Latin-1; troca o resto por '?'
function safe(t) {
    return String(t).replace(/[^\x20-\x7E -ÿ]/g, '?');
}

module.exports = {
    SIGNATURE_LENGTH, sha256, docMarker, addSignaturePlaceholder, prepareForSigning, embedCms,
    extractSignature, buildBasePdf,
};
