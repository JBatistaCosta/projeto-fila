// src/services/receitaEmissionService.js
// Emissão dos documentos de uma prescrição no servidor (Cloud Function `emitirDocumentosReceita`) e QR para a impressão.
// As funções puras (payload, junção dos códigos) são testáveis sem Firebase; o resto é carregado só quando usado.
// Sem conexão ou com erro, devolve { ok:false } e a impressão sai "sem verificação eletrônica".

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Monta o pedido de emissão a partir dos documentos agrupados (tela "Documentos desta prescrição"). */
export function buildEmissionPayload({ institutionId, prescricaoId, documents, patient = {}, emitente = {} }) {
    return {
        institutionId,
        prescricaoId,
        documentos: documents.map(d => ({
            ref: d.id || d.key,
            grupo: d.key,
            itens: (d.items || []).filter(i => !i.isObs).map(i => ({ name: clean(i.name), total: clean(i.total) })),
        })),
        paciente: {
            id: patient.id || '',
            nome: clean(patient.name),
            cpf: patient.cpf || '',
            passaporte: clean(patient.passaporte),
            passaportePais: clean(patient.passaportePais),
            justificativaSemCpf: clean(patient.justificativaSemCpf),
        },
        emitente: { nome: clean(emitente.nome), conselho: clean(emitente.conselho), numero: clean(emitente.numero), uf: clean(emitente.uf) },
    };
}

/** Acrescenta `verification` a cada documento (pela ordem do envio; `codes` = resposta do servidor ou null). */
export function attachCodes(documents, codes, qrs = []) {
    return documents.map((d, i) => {
        const c = Array.isArray(codes) ? codes.find(x => x.ref === (d.id || d.key)) : null;
        if (!c) return { ...d, verification: null };
        return { ...d, verification: { url: c.url, codigoCurto: c.codigoCurto, hash8: c.hash8, validoAte: c.validoAte, numero: c.numero, assinatura: c.assinatura || { digital: false }, qr: qrs[i] || '' } };
    });
}

/** Chama a função do servidor. Nunca lança: `{ ok:true, documentos }` ou `{ ok:false, offline, error }`. */
export async function emitirDocumentos(payload, { timeoutMs = 8000 } = {}) {
    try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, offline: true };
        const [{ functions }, { httpsCallable }] = await Promise.all([
            import('../config/firebase.js'),
            import('https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js'),
        ]);
        const fn = httpsCallable(functions, 'emitirDocumentosReceita', { timeout: timeoutMs });
        const res = await fn(payload);
        const documentos = res?.data?.documentos;
        if (!Array.isArray(documentos)) return { ok: false, error: 'resposta inválida' };
        return { ok: true, documentos };
    } catch (error) {
        return { ok: false, offline: false, error: error?.message || String(error) };
    }
}

/** QR (data URL PNG) da URL de verificação, com a biblioteca `qrcode` já carregada no app; '' se indisponível. */
export async function qrDataUrl(url, size = 160) {
    try {
        if (typeof window === 'undefined' || !window.QRCode?.toDataURL) return '';
        return await window.QRCode.toDataURL(url, { width: size, margin: 1, errorCorrectionLevel: 'M' });
    } catch { return ''; }
}
