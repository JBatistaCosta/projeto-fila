'use strict';
// Sessão de certificado ATIVO do médico (token de assinatura do provedor, escopo signature_session).
// O token fica CIFRADO (tokenCifrado, AES-GCM; chave no Secret Manager). Guardada só no servidor (coleção fechada ao cliente), um documento por médico; nada de certificado nem senha.
// A duração REAL é a que o provedor devolve (expires_in), limitada a 24 h por nós (R6/R15 do kit Certillion).

const MAX_SESSION_SECONDS = 24 * 3600;
const REQUESTED_LIFETIME_SECONDS = 12 * 3600; // pedido ao provedor; ele pode reduzir (ex.: SerproID 15 min)

/** Instante de expiração a partir do expires_in do provedor (em segundos), com teto de 24 h. */
function computeExpiry(expiresIn, now = new Date()) {
    const s = Number(expiresIn);
    const secs = Number.isFinite(s) && s > 0 ? Math.min(Math.floor(s), MAX_SESSION_SECONDS) : 0;
    return new Date(now.getTime() + secs * 1000);
}

const toDate = (v) => (v && typeof v.toDate === 'function' ? v.toDate() : (v instanceof Date ? v : (v ? new Date(v) : null)));

/** Há sessão utilizável agora? (token presente, não expirado, mesma unidade e CPF) */
function isActive(session, now = new Date(), { institutionId, cpf } = {}) {
    if (!session || typeof session.tokenCifrado !== 'string' || !session.tokenCifrado) return false;
    const exp = toDate(session.expiraEm);
    if (!exp || Number.isNaN(exp.getTime()) || exp.getTime() <= now.getTime()) return false;
    if (institutionId && session.institutionId !== institutionId) return false;
    if (cpf && String(session.cpf) !== String(cpf).replace(/\D/g, '')) return false;
    return true;
}

const maskCpf = (cpf) => (String(cpf || '').length === 11 ? `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**` : null);

/** Visão para a tela: NUNCA inclui o token. */
function publicView(session, now = new Date()) {
    if (!isActive(session, now)) return { ativo: false };
    const exp = toDate(session.expiraEm);
    return {
        ativo: true,
        provedor: String(session.psc || ''),
        certificado: session.aliasLabel ? String(session.aliasLabel) : null,
        cpfMascarado: maskCpf(session.cpf),
        expiraEm: exp.toISOString(),
        segundosRestantes: Math.max(0, Math.round((exp.getTime() - now.getTime()) / 1000)),
    };
}

/** Provedores (e certificados dentro deles) em que o CPF tem certificado, prontos para a tela escolher. */
function summarizeAccounts(pscs) {
    return (pscs || []).filter((p) => p && p.status === 'S' && p.psc).map((p) => ({
        psc: String(p.psc),
        certificados: (p.slots || []).filter((s) => s && s.slot_alias).map((s) => ({ alias: String(s.slot_alias), rotulo: String(s.label || s.slot_alias) })),
    }));
}

module.exports = { MAX_SESSION_SECONDS, REQUESTED_LIFETIME_SECONDS, computeExpiry, isActive, publicView, summarizeAccounts, maskCpf };
