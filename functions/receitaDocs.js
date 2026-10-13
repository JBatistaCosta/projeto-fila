// functions/receitaDocs.js
// Lógica pura (sem Firebase) da emissão de documentos de receita com QR: identificadores, hash do conteúdo,
// validade por tipo e resumo mínimo para a verificação pública. Ver docs/receita-qrcode-validacao.md.
const crypto = require('crypto');

const GRUPOS = ['notifA', 'notifB', 'notifEsp', 'controleEsp', 'antimicrobiano', 'retencao', 'simples'];

// Validade padrão em dias (a instituição pode sobrescrever em `institutions/{id}.receita_validade`).
// Notificações: padrão provisório de 30 dias, a confirmar com a vigilância sanitária.
const DEFAULT_VALIDITY_DAYS = {
    notifA: 30, notifB: 30, notifEsp: 30, controleEsp: 30, antimicrobiano: 10, retencao: 30, simples: 180,
};

// Alfabeto sem caracteres ambíguos (0/O, 1/I/L)
const SHORT_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Identificador aleatório de 128 bits (base64url, 22 caracteres): não dá para adivinhar nem enumerar. */
function makeDocId(bytes = 16) {
    return crypto.randomBytes(bytes).toString('base64url');
}

/** Código curto digitável: 12 caracteres em 3 blocos (K7M4-2QXP-9TZB). */
function makeShortCode() {
    const raw = crypto.randomBytes(12);
    let out = '';
    for (let i = 0; i < 12; i++) out += SHORT_ALPHABET[raw[i] % SHORT_ALPHABET.length];
    return `${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

/** "NATALIA LINHARES AGUIAR" → "N.L.A." (a página pública mostra só as iniciais). */
function patientInitials(name) {
    const all = clean(name).split(' ').filter(Boolean);
    const parts = all.filter(p => p.length > 2 || all.length === 1);
    return parts.map(p => p[0].toUpperCase()).join('.') + (parts.length ? '.' : '');
}

/** Item → só o que a verificação pública pode mostrar: nome e quantidade (nada de CID, CPF, posologia). */
function sanitizeSummary(item) {
    return { nome: clean(item?.name), quantidade: clean(item?.total) };
}

/** Conteúdo canônico do documento (ordem de chaves fixa) para o hash. */
function canonicalContent({ grupo, itens = [], emitente = {}, emitidoEm = '', iniciais = '' } = {}) {
    return JSON.stringify({
        g: grupo,
        i: itens.map(it => [clean(it.nome ?? it.name), clean(it.quantidade ?? it.total)]),
        e: [clean(emitente.nome), clean(emitente.conselho), clean(emitente.numero), clean(emitente.uf)],
        d: clean(emitidoEm),
        p: clean(iniciais),
    });
}

const sha256Hex = (text) => crypto.createHash('sha256').update(String(text)).digest('hex');

function validityDays(grupo, config = {}) {
    const custom = Number(config?.[grupo]);
    if (Number.isFinite(custom) && custom > 0 && custom <= 3650) return Math.floor(custom);
    return DEFAULT_VALIDITY_DAYS[grupo] ?? DEFAULT_VALIDITY_DAYS.simples;
}

function computeValidoAte(emitidoEm, grupo, config) {
    const d = new Date(emitidoEm);
    d.setUTCDate(d.getUTCDate() + validityDays(grupo, config));
    return d;
}

/** Identificação do paciente: CPF, passaporte (estrangeiro) ou justificativa da ausência do documento. */
function normalizeIdentification(p = {}) {
    const cpf = String(p.cpf ?? '').replace(/\D/g, '');
    if (cpf) return { tipo: 'cpf', numero: cpf };
    const pass = clean(p.passaporte);
    if (pass) return { tipo: 'passaporte', numero: pass, pais: clean(p.passaportePais) };
    const just = clean(p.justificativaSemCpf);
    if (just) return { tipo: 'justificativa', texto: just.slice(0, 300) };
    return { tipo: 'nenhuma' };
}

/** Valida o pedido de emissão; devolve a lista de problemas (vazia = ok). */
function validateEmissionRequest(data = {}) {
    const problems = [];
    if (!clean(data.institutionId)) problems.push('institutionId é obrigatório.');
    if (!clean(data.prescricaoId)) problems.push('prescricaoId é obrigatório.');
    const docs = Array.isArray(data.documentos) ? data.documentos : [];
    if (!docs.length) problems.push('Informe ao menos um documento.');
    if (docs.length > 20) problems.push('Documentos demais em uma prescrição.');
    docs.forEach((d, i) => {
        if (!GRUPOS.includes(d?.grupo)) problems.push(`Documento ${i + 1}: grupo inválido.`);
        const itens = Array.isArray(d?.itens) ? d.itens : [];
        if (!itens.length) problems.push(`Documento ${i + 1}: sem itens.`);
        if (itens.length > 50) problems.push(`Documento ${i + 1}: itens demais.`);
    });
    return problems;
}

// ── Verificação pública (Fase 3) ────────────────────────────────────────────────────────────────────
const GRUPO_LABEL = {
    notifA: 'Prescrição para Notificação de Receita A',
    notifB: 'Prescrição para Notificação de Receita B',
    notifEsp: 'Prescrição para Notificação de Receita Especial',
    controleEsp: 'Receita de Controle Especial',
    antimicrobiano: 'Receita de Antimicrobiano',
    retencao: 'Receita com retenção',
    simples: 'Receituário Simples',
};

/** doc_id: 22 caracteres base64url (128 bits). */
const isValidDocId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{22}$/.test(id);

/** Código curto digitado pelo usuário: aceita minúsculas e sem hífen; devolve `XXXX-XXXX-XXXX` ou null. */
function normalizeShortCode(input) {
    const raw = String(input ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (raw.length !== 12) return null;
    for (const ch of raw) if (!SHORT_ALPHABET.includes(ch)) return null;
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

const toDate = (v) => (v && typeof v.toDate === 'function' ? v.toDate() : (v ? new Date(v) : null));

/** Situação exibida: cancelada e substituída prevalecem; válida passa a expirada depois de `validoAte`. */
function effectiveStatus(doc, now = new Date()) {
    const st = doc?.status;
    if (st === 'cancelada' || st === 'substituida') return st;
    const ate = toDate(doc?.validoAte);
    if (ate && now > ate) return 'expirada';
    return 'valida';
}

/**
 * Visão pública do documento: lista FECHADA de campos (nada de CPF, endereço, CID, posologia, ids internos).
 * Campos novos do documento nunca vazam por acidente, porque nada é copiado por espalhamento.
 */
function toPublicView(doc, now = new Date()) {
    const r = doc?.resumo || {};
    const e = r.emitente || {};
    const emitidoEm = toDate(doc?.emitidoEm);
    const validoAte = toDate(doc?.validoAte);
    return {
        found: true,
        situacao: effectiveStatus(doc, now),
        tipo: GRUPO_LABEL[doc?.grupo] || 'Receita',
        numero: Number.isFinite(doc?.numero) ? doc.numero : null,
        emitidoEm: emitidoEm ? emitidoEm.toISOString() : null,
        validoAte: validoAte ? validoAte.toISOString() : null,
        medico: { nome: clean(e.nome), conselho: clean(e.conselho), numero: clean(e.numero), uf: clean(e.uf) },
        unidade: clean(r.unidade),
        pacienteIniciais: clean(r.pacienteIniciais),
        itens: (Array.isArray(r.itens) ? r.itens : []).map(i => ({ nome: clean(i?.nome), quantidade: clean(i?.quantidade) })),
        assinatura: signatureInfo(doc),
        hash: String(doc?.hash || ''),
        hash8: String(doc?.hash || '').slice(0, 8),
    };
}

// ── Assinatura digital do médico ────────────────────────────────────────────────────────────────────
// Hoje nenhuma receita é assinada digitalmente (sem integração ICP-Brasil/SNCR): todo documento nasce "sem assinatura digital".
// Só conta como digital quando houver assinatura ICP-Brasil VERIFICADA (fase futura). Qualquer outra coisa é "não" (falha segura).
const SIGNATURE_NONE = { tipo: 'nenhuma', verificada: false };

function signatureInfo(doc) {
    const a = doc?.assinatura;
    // Só conta como assinada: tipo icp-brasil + verificada (booleano true, gravado só pelo verificador do servidor)
    // + impressão digital do PDF assinado (permite conferir o arquivo).
    if (a && a.tipo === 'icp-brasil' && a.verificada === true && typeof a.hashPdf === 'string' && a.hashPdf) {
        const quando = toDate(a.assinadoEm);
        return {
            digital: true, tipo: 'icp-brasil', nivel: 'qualificada',
            signatario: clean(a.signatario), assinadoEm: quando ? quando.toISOString() : null,
        };
    }
    return { digital: false, tipo: 'nenhuma', signatario: '', assinadoEm: null };
}

/** Endereço público de verificação (domínio do sistema). QRs antigos em `...web.app/v/` continuam funcionando: o Hosting serve a mesma página. */
const VERIFICATION_BASE_URL = 'https://sistema.regexmed.com.br/v/';

/** URL do QR de um documento: `<base>/<doc_id>` com uma única barra; null se o id for inválido. */
function verificationUrl(docId, base = VERIFICATION_BASE_URL) {
    if (!isValidDocId(docId)) return null;
    return `${String(base).replace(/\/+$/, '')}/${docId}`;
}

// ── Ciclo de vida: substituir e cancelar (Fase 4) ──────────────────────────────────────────────────
/**
 * Ao emitir um documento novo, os documentos do MESMO grupo da MESMA prescrição que ainda estão válidos viram "substituída".
 * Documentos de outro grupo (ou que não foram impressos agora) não são tocados.
 * @param {Array<{id:string, status?:string, grupo?:string}>} existentes  documentos já registrados para a prescrição
 * @param {{ id: string, grupo: string }} novo
 * @returns {string[]} ids a marcar como substituídos
 */
function planSupersede(existentes = [], novo = {}) {
    return existentes
        .filter(d => d && d.id !== novo.id && d.grupo === novo.grupo && (d.status === 'valida' || d.status === undefined))
        .map(d => d.id);
}

const CANCEL_REASON_MIN = 5;
const CANCEL_REASON_MAX = 300;

/** Valida o pedido de cancelamento; devolve a lista de problemas. */
function validateCancelRequest(data = {}) {
    const problems = [];
    if (!clean(data.institutionId)) problems.push('institutionId é obrigatório.');
    if (!clean(data.prescricaoId)) problems.push('prescricaoId é obrigatório.');
    const motivo = clean(data.motivo);
    if (motivo.length < CANCEL_REASON_MIN) problems.push(`Informe o motivo do cancelamento (mínimo ${CANCEL_REASON_MIN} caracteres).`);
    if (motivo.length > CANCEL_REASON_MAX) problems.push(`O motivo é longo demais (máximo ${CANCEL_REASON_MAX} caracteres).`);
    return problems;
}

/**
 * Decide o que fazer com cada documento de uma prescrição ao cancelar. Só o médico que emitiu cancela.
 * @returns {{ cancelar: string[], jaCancelados: string[], ignorados: string[], negados: string[] }}
 *   cancelar: válidos do próprio emitente; jaCancelados: já estavam cancelados; ignorados: substituídos (não há o que cancelar);
 *   negados: emitidos por outro médico.
 */
function planCancel(docs = [], uid) {
    const out = { cancelar: [], jaCancelados: [], ignorados: [], negados: [] };
    for (const d of docs) {
        if (!d) continue;
        if (d.emitidoPor !== uid) { out.negados.push(d.id); continue; }
        if (d.status === 'cancelada') out.jaCancelados.push(d.id);
        else if (d.status === 'substituida') out.ignorados.push(d.id);
        else out.cancelar.push(d.id);
    }
    return out;
}

/** Limite de consultas: janela de 1 minuto por IP. */
const RATE_LIMIT_PER_MINUTE = 30;
const minuteBucket = (now = new Date()) => Math.floor(now.getTime() / 60000);
/** Primeiro IP de X-Forwarded-For (atrás do proxy do Google); ajuda a limitar, não impede abuso distribuído. */
function clientIp(req) {
    const xff = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
    return xff || req?.ip || 'desconhecido';
}

// ── Conferir o PDF recebido (página /v) ───────────────────────────────────────────────────────────
/**
 * Compara o SHA-256 de um arquivo recebido com o do PDF assinado e VERIFICADO guardado no documento.
 * Hash igual ⇒ é exatamente o arquivo que o verificador aprovou. Nunca expõe o hash esperado.
 * @returns {{resultado:'confere'|'nao-confere'|'sem-pdf', situacao:string, signatario?:string, assinadoEm?:string|null}}
 */
function checkPdfAgainstDoc(doc, sha256hex, now = new Date()) {
    const situacao = effectiveStatus(doc, now);
    const a = doc?.assinatura;
    const esperado = a && a.tipo === 'icp-brasil' && a.verificada === true && typeof a.hashPdf === 'string' ? a.hashPdf.toLowerCase() : '';
    if (!/^[0-9a-f]{64}$/.test(esperado)) return { resultado: 'sem-pdf', situacao };
    const recebido = String(sha256hex || '').toLowerCase();
    const ok = /^[0-9a-f]{64}$/.test(recebido)
        && require('node:crypto').timingSafeEqual(Buffer.from(esperado, 'hex'), Buffer.from(recebido, 'hex'));
    if (!ok) return { resultado: 'nao-confere', situacao };
    const info = signatureInfo(doc);
    return { resultado: 'confere', situacao, signatario: info.signatario, assinadoEm: info.assinadoEm };
}

module.exports = {
    checkPdfAgainstDoc, GRUPOS, DEFAULT_VALIDITY_DAYS, makeDocId, makeShortCode, patientInitials, sanitizeSummary,
    canonicalContent, sha256Hex, validityDays, computeValidoAte, normalizeIdentification, validateEmissionRequest,
    GRUPO_LABEL, SIGNATURE_NONE, signatureInfo, VERIFICATION_BASE_URL, verificationUrl, isValidDocId, normalizeShortCode, effectiveStatus, toPublicView, RATE_LIMIT_PER_MINUTE, minuteBucket, clientIp,
    planSupersede, validateCancelRequest, planCancel, CANCEL_REASON_MIN, CANCEL_REASON_MAX,
};
