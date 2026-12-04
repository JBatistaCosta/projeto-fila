// Envio digital de documentos ao paciente (módulo Prescrição do médico): o PDF vai para o servidor, que devolve um LINK seguro
// com validade e código de acesso; o link segue por e-mail (enviado pelo servidor) ou WhatsApp (mensagem pronta com o link,
// sem anexo). Funções puras (testes em envioDigital.test.mjs). Servidor: functions/envioLinks.js.

const txt = (v) => String(v ?? '').trim();
const digitos = (v) => String(v ?? '').replace(/\D/g, '');

export const TIPOS_DOCUMENTO = {
    receita: { rotulo: 'receita', artigo: 'sua receita', arquivo: 'receita' },
    atestado: { rotulo: 'atestado', artigo: 'seu documento (atestado/declaração)', arquivo: 'atestado' },
    exame: { rotulo: 'pedido de exames', artigo: 'seu pedido de exames', arquivo: 'pedido-exames' },
    esquema: { rotulo: 'esquema do tratamento', artigo: 'seu esquema do tratamento', arquivo: 'esquema-tratamento' },
};

/** E-mail em minúsculas e sem espaços; vazio se não parecer um e-mail. */
export function normalizarEmail(v) {
    const e = txt(v).toLowerCase().replace(/\s+/g, '');
    return /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]{2,}$/.test(e) ? e : '';
}

/**
 * Telefone para o WhatsApp: só números, com o código do Brasil (55). Aceita (DD) 9XXXX-XXXX, DD 9XXXX-XXXX,
 * 8 ou 9 dígitos sem DDD não servem (devolve vazio), e números que já começam com 55.
 */
export function telefoneWhatsApp(v) {
    let d = digitos(v);
    if (d.startsWith('0')) d = d.replace(/^0+/, '');
    if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
    if (d.length !== 10 && d.length !== 11) return '';
    const ddd = Number(d.slice(0, 2));
    if (ddd < 11 || ddd > 99) return '';
    if (d.length === 11 && d[2] !== '9') return '';   // celular de 11 dígitos começa com 9
    return '55' + d;
}

export function mensagemPadrao({ tipo = 'receita', paciente = '', medico = '' } = {}) {
    const t = TIPOS_DOCUMENTO[tipo] || TIPOS_DOCUMENTO.receita;
    const nome = txt(paciente).split(/\s+/)[0] || '';
    const quem = txt(medico) ? ` Atenciosamente, ${txt(medico)}.` : '';
    return `Olá${nome ? ', ' + nome : ''}! Segue ${t.artigo} em PDF (arquivo anexo).${quem}`;
}

const dataCurta = (ms) => new Date(ms).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

/** Mensagem do WhatsApp com o LINK e a senha de 4 caracteres (nunca o PDF nem dado clínico). */
export function mensagemLink({ tipo = 'receita', paciente = '', medico = '', link = '', senha = '', expiraEm_ms = 0 } = {}) {
    const t = TIPOS_DOCUMENTO[tipo] || TIPOS_DOCUMENTO.receita;
    const nome = txt(paciente).split(/\s+/)[0] || '';
    const quem = txt(medico) ? ` Atenciosamente, ${txt(medico)}.` : '';
    const ate = expiraEm_ms ? ` (válido até ${dataCurta(expiraEm_ms)})` : '';
    return `Olá${nome ? ', ' + nome : ''}! ${t.artigo[0].toUpperCase() + t.artigo.slice(1)} está disponível neste link seguro${ate}: ${link}\nSenha para abrir: ${txt(senha)}${quem}`;
}

export function assuntoEmail({ tipo = 'receita' } = {}) {
    return `Seu documento: ${(TIPOS_DOCUMENTO[tipo] || TIPOS_DOCUMENTO.receita).rotulo}`;
}

export function linkWhatsApp(telefone, texto) {
    const n = telefoneWhatsApp(telefone);
    return n ? `https://wa.me/${n}?text=${encodeURIComponent(txt(texto))}` : '';
}

export function linkEmail(email, assunto, corpo) {
    const e = normalizarEmail(email);
    return e ? `mailto:${e}?subject=${encodeURIComponent(txt(assunto))}&body=${encodeURIComponent(txt(corpo))}` : '';
}

/** Para o histórico: mostra só o final do telefone ou o começo do e-mail, nunca o contato inteiro. */
export function contatoMascarado(canal, valor) {
    if (canal === 'email') {
        const e = normalizarEmail(valor);
        if (!e) return '';
        const [u, d] = e.split('@');
        return `${u.slice(0, 2)}***@${d}`;
    }
    const d = digitos(valor);
    return d.length >= 4 ? `(**) *****-${d.slice(-4)}` : '';
}

export const CANAIS = ['email', 'whatsapp', 'link'];

/** Registro do histórico de envios: quando, para quem, por qual canal. Nunca guarda o conteúdo do documento. */
export function registroEnvio({ paciente = {}, tipo = 'receita', canal = 'link', contato = '', linkId = '', expiraEm_ms = 0, agora = Date.now() } = {}) {
    return {
        pacienteId: txt(paciente.id),
        pacienteNome: txt(paciente.name),
        tipo: TIPOS_DOCUMENTO[tipo] ? tipo : 'receita',
        canal: CANAIS.includes(canal) ? canal : 'link',
        contato: contatoMascarado(canal, contato),
        linkId: /^[0-9a-f]{64}$/.test(txt(linkId)) ? txt(linkId) : '',
        expiraEm_ms: Number(expiraEm_ms) > 0 ? Number(expiraEm_ms) : 0,
        enviado_em_ms: agora,
    };
}

export const rotuloCanal = (c) => ({ whatsapp: 'WhatsApp (link)', email: 'E-mail (link)', link: 'Link copiado' }[c] || c);

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Nome do arquivo PDF: sem acento nem espaços, com a data (AAAA-MM-DD). */
export function nomeArquivoPdf({ tipo = 'receita', paciente = '', data = new Date() } = {}) {
    const t = (TIPOS_DOCUMENTO[tipo] || TIPOS_DOCUMENTO.receita).arquivo;
    const nome = semAcento(paciente).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
    const dia = data.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    return `${t}${nome ? '-' + nome : ''}-${dia}.pdf`;
}

/** Aviso sobre validade, conforme o tipo (não promete validade jurídica; receita de controle especial é mais restrita). */
export function avisoValidade({ tipo = 'receita', controleEspecial = false } = {}) {
    if (tipo === 'receita' && controleEspecial) {
        return 'Receita de controle especial (Portaria 344/98): a farmácia exige a via original, assinada, ou assinatura digital ICP-Brasil. Este PDF, sozinho, é só uma cópia para o paciente consultar.';
    }
    if (tipo === 'receita') return 'Sem assinatura digital ICP-Brasil, o PDF é uma cópia para o paciente consultar; a farmácia pode exigir a via assinada.';
    if (tipo === 'esquema') return 'O esquema é só um resumo para ajudar o paciente a se organizar; vale sempre a receita.';
    return 'Sem assinatura digital ICP-Brasil, o PDF é uma cópia; quem exigir o documento original pode não aceitar.';
}

/** Situação de um envio na aba "Envios": 'ativo' | 'expirado' | 'revogado' | 'bloqueado' | 'sem-link'.
 *  `st` é a resposta do servidor para o link (se já chegou); sem ela, usa só o que o registro sabe. */
export function situacaoEnvio(reg = {}, st = null, agora = Date.now()) {
    if (!reg.linkId) return 'sem-link';
    if (reg.revogado || st?.situacao === 'revogado') return 'revogado';
    if (st?.situacao === 'bloqueado') return 'bloqueado';
    if (st?.situacao === 'expirado' || (reg.expiraEm_ms > 0 && agora >= reg.expiraEm_ms)) return 'expirado';
    return 'ativo';
}

export const rotuloSituacaoEnvio = (s) => ({ ativo: 'Ativo', expirado: 'Expirado', revogado: 'Cancelado', bloqueado: 'Bloqueado (5 erros de senha)', 'sem-link': 'Sem link' }[s] || s);

/** Filtra a lista de envios por situação ('todos' | 'ativo' | 'expirado' | 'revogado' | 'bloqueado') e por trecho do nome do paciente. */
export function filtrarEnvios(lista = [], { situacao = 'todos', busca = '', status = {}, agora = Date.now() } = {}) {
    const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = norm(busca).trim();
    return lista.filter((e) => (situacao === 'todos' || situacaoEnvio(e, status[e.linkId], agora) === situacao)
        && (!q || norm(e.pacienteNome).includes(q)));
}
