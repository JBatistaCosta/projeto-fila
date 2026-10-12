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

module.exports = {
    GRUPOS, DEFAULT_VALIDITY_DAYS, makeDocId, makeShortCode, patientInitials, sanitizeSummary,
    canonicalContent, sha256Hex, validityDays, computeValidoAte, normalizeIdentification, validateEmissionRequest,
};
