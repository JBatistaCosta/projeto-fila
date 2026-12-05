// functions/envioLinks.js
// Lógica pura (sem Firebase) do envio de documentos ao paciente por link seguro com validade (módulo Prescrição do médico).
// Ver docs/envio-digital-documentos.md. O PDF fica no Storage (só o servidor lê); o link tem um token aleatório de 256 bits
// (guardado só como hash), expira e exige uma senha de 4 caracteres, gerada pelo servidor e enviada junto do link (guardada só como hash com sal).
const crypto = require('crypto');

const BASE_URL = 'https://sistema.regexmed.com.br/d/';
const MAX_PDF_BYTES = 3 * 1024 * 1024;
const VALIDADE_PADRAO_DIAS = 7;
const VALIDADE_MAX_DIAS = 30;
const MAX_TENTATIVAS = 5;
const TIPOS = ['receita', 'atestado', 'exame', 'esquema'];
const ROTULO = { receita: 'receita', atestado: 'documento (atestado/declaração)', exame: 'pedido de exames', esquema: 'esquema do tratamento' };
const RATE_LIMIT_PER_MINUTE = 20;

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const sha256Hex = (s) => crypto.createHash('sha256').update(s).digest('hex');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Token do link: 10 letras/números (~59 bits), sem caracteres parecidos. Chutar um token exigiria bilhões de tentativas e o servidor limita por IP; além disso o PDF só abre com a senha. Links antigos (43 caracteres) continuam valendo. */
const ALFABETO_TOKEN = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const novoToken = () => Array.from({ length: 10 }, () => ALFABETO_TOKEN[crypto.randomInt(ALFABETO_TOKEN.length)]).join('');
const tokenValido = (t) => /^[A-Za-z0-9]{10}$/.test(String(t || '')) || /^[A-Za-z0-9_-]{43}$/.test(String(t || ''));
/** O id do documento no banco é o hash do token: quem lê o banco não consegue montar o link. */
const idDoToken = (token) => sha256Hex('envio:' + token);
const linkDoToken = (token, base = BASE_URL) => base + token;

/** Senha do link: 4 caracteres (letras e números sem os que se confundem: 0/O, 1/I/L), gerada pelo servidor, sem diferenciar maiúsculas. */
const ALFABETO_SENHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const normalizarSenha = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const senhaValida = (c) => /^[A-Z0-9]{4}$/.test(normalizarSenha(c));
const novaSenha = () => Array.from({ length: 4 }, () => ALFABETO_SENHA[crypto.randomInt(0, ALFABETO_SENHA.length)]).join('');

function hashCodigo(codigo, salt = crypto.randomBytes(16).toString('hex')) {
    const hash = crypto.scryptSync(normalizarSenha(codigo), salt, 32).toString('hex');
    return { salt, hash };
}
function conferirCodigo(codigo, { salt, hash }) {
    if (!salt || !hash || !senhaValida(codigo)) return false;
    const a = Buffer.from(crypto.scryptSync(normalizarSenha(codigo), salt, 32));
    const b = Buffer.from(hash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const diasValidos = (d) => { const n = Math.floor(Number(d)); return n >= 1 && n <= VALIDADE_MAX_DIAS ? n : VALIDADE_PADRAO_DIAS; };
const expiraEm = (dias, agora = Date.now()) => agora + diasValidos(dias) * 86400000;

/** Confere o pedido de criação de link. Devolve a lista de problemas (vazia = ok). */
function validarCriacao(data = {}) {
    const p = [];
    if (!TIPOS.includes(data.tipo)) p.push('Tipo de documento inválido.');
    if (typeof data.pdfBase64 !== 'string' || !data.pdfBase64) p.push('PDF ausente.');
    else {
        const buf = Buffer.from(data.pdfBase64, 'base64');
        if (buf.length > MAX_PDF_BYTES) p.push('PDF grande demais (máximo 3 MB).');
        else if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') p.push('O arquivo não é um PDF.');
    }
    if (data.email && !/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]{2,}$/.test(String(data.email).trim())) p.push('E-mail inválido.');
    return p;
}

/**
 * Resumo estruturado do documento (lista de medicamentos/exames em texto) que a página do link mostra além do PDF.
 * Aceita só texto simples e com limites; devolve `null` se não houver nada aproveitável. É conteúdo clínico: só é entregue com a senha
 * certa e é apagado junto com o PDF (vencimento ou cancelamento).
 */
const RESUMO_MAX_ITENS = 120;
function validarResumo(r) {
    if (!r || typeof r !== 'object') return null;
    const t = (v, n) => clean(v).slice(0, n);
    const itens = (Array.isArray(r.itens) ? r.itens : []).slice(0, RESUMO_MAX_ITENS)
        .map((i) => ({ t: t(i?.t, 200), d: t(i?.d, 400), q: t(i?.q, 60) })).filter((i) => i.t);
    const notas = (Array.isArray(r.notas) ? r.notas : []).slice(0, 10)
        .map((n) => ({ r: t(n?.r, 60), v: t(n?.v, 400) })).filter((n) => n.v);
    if (!itens.length && !notas.length) return null;
    return { titulo: t(r.titulo, 80), itens, notas };
}

/** Estado do link para quem abre: 'ok' | 'expirado' | 'revogado' | 'bloqueado'. */
function situacao(doc, agora = Date.now()) {
    if (!doc) return 'inexistente';
    if (doc.revogado) return 'revogado';
    if ((doc.tentativasErradas || 0) >= MAX_TENTATIVAS) return 'bloqueado';
    if (agora >= doc.expiraEm_ms) return 'expirado';
    return 'ok';
}

const dataBR = (ms) => new Date(ms).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

/** E-mail ao paciente: o link e a senha de 4 caracteres. Sem PDF anexo, sem medicamento, sem diagnóstico. */
function montarEmail({ tipo, pacienteNome, medicoNome, link, senha, expiraEm_ms }) {
    const nome = clean(pacienteNome).split(' ')[0];
    const doc = ROTULO[tipo] || ROTULO.receita;
    const assunto = `Seu documento de saúde está disponível (${doc})`;
    const medico = clean(medicoNome);
    const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#17202a;max-width:520px">
<p>Olá${nome ? ', ' + esc(nome) : ''}!</p>
<p>${medico ? esc(medico) + ' enviou' : 'Foi enviado'} para você: <b>${esc(doc)}</b>.</p>
<p><a href="${esc(link)}" style="display:inline-block;background:#2563eb;color:#fff;padding:11px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Abrir documento</a></p>
<p>Senha para abrir: <b style="font-size:20px;letter-spacing:.15em">${esc(senha)}</b></p>
<p style="color:#5d6b79;font-size:13px">O link vale até ${dataBR(expiraEm_ms)}. Documento com dados de saúde: não encaminhe este e-mail. Se não esperava por ele, ignore esta mensagem.</p></div>`;
    const texto = `Olá${nome ? ', ' + nome : ''}! ${medico ? medico + ' enviou' : 'Foi enviado'} para você: ${doc}. Abra em ${link} (válido até ${dataBR(expiraEm_ms)}). Senha para abrir: ${senha}.`;
    return { assunto, html, texto };
}

/** Resposta pública mínima para a página do link (sem nome completo do paciente). */
function vistaPublica(doc, agora = Date.now()) {
    return { situacao: situacao(doc, agora), tipo: doc?.tipo || null, rotulo: ROTULO[doc?.tipo] || null, expiraEm_ms: doc?.expiraEm_ms || null };
}

module.exports = {
    BASE_URL, MAX_PDF_BYTES, VALIDADE_PADRAO_DIAS, VALIDADE_MAX_DIAS, MAX_TENTATIVAS, TIPOS, RATE_LIMIT_PER_MINUTE,
    novoToken, tokenValido, idDoToken, linkDoToken, ALFABETO_SENHA, normalizarSenha, senhaValida, novaSenha, hashCodigo, conferirCodigo,
    diasValidos, expiraEm, validarCriacao, validarResumo, situacao, montarEmail, vistaPublica,
};
