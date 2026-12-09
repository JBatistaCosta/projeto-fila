'use strict';
// Lembrete de consulta da clínica particular (etapa 4c). Lógica pura; o envio é em functions/index.js.
// Conteúdo mínimo (LGPD): clínica, primeiro nome, dia, hora e profissional. Nunca o tipo de exame/procedimento, motivo ou dado clínico.
// A cópia do cliente (WhatsApp) é public/src/utils/clinicaLembrete.js; o teste confere que os textos são iguais.

const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const INTERVALO_MIN_MS = 10 * 60 * 1000;   // não reenviar o mesmo lembrete em menos de 10 min (evita clique repetido)

const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const dataBR = (dia) => dia.split('-').reverse().join('/');
const primeiroNome = (n) => { const p = String(n || '').trim().split(/\s+/)[0] || ''; return p ? p.charAt(0).toLocaleUpperCase('pt-BR') + p.slice(1).toLocaleLowerCase('pt-BR') : ''; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());

/** "m***@dominio.com" para mostrar na confirmação sem expor o e-mail inteiro. */
function mascararEmail(e) {
    const [u, d] = String(e || '').trim().split('@');
    return u && d ? `${u.charAt(0)}***@${d}` : '';
}

/** Texto do lembrete: { assunto, texto, html }. `dia` = 'AAAA-MM-DD'. */
function montarLembrete({ clinicaNome, pacienteNome, dia, inicioMin, profissionalNome = '', telefoneClinica = '' }) {
    const quando = `${SEMANA[new Date(dia + 'T12:00:00Z').getUTCDay()]}, ${dataBR(dia)}, às ${hhmm(inicioMin)}`;
    const nome = primeiroNome(pacienteNome);
    const clinica = String(clinicaNome || 'a clínica').trim();
    const linhas = [
        `Olá${nome ? ', ' + nome : ''}!`,
        `Lembrete: você tem um atendimento em ${clinica} ${quando}${profissionalNome ? ', com ' + profissionalNome : ''}.`,
        `Se não puder comparecer, avise com antecedência${telefoneClinica ? ' pelo telefone ' + telefoneClinica : ''}.`,
    ];
    return {
        assunto: `Lembrete de atendimento: ${dataBR(dia)} às ${hhmm(inicioMin)}`,
        texto: linhas.join('\n'),
        html: linhas.map((l) => `<p>${esc(l)}</p>`).join(''),
    };
}

/** Pode enviar agora? `lembretes` = [{ em: ms }] já enviados. Devolve '' se sim, ou o motivo. */
function motivoNaoEnviar({ situacao, semHorario, lembretes = [], agoraMs = Date.now() }) {
    if (semHorario) return 'Encaixe não tem hora marcada.';
    if (!['agendado', 'confirmado'].includes(situacao)) return 'Só dá para lembrar horários agendados ou confirmados.';
    const ultimo = Math.max(0, ...lembretes.map((l) => Number(l.emMs) || 0));
    if (agoraMs - ultimo < INTERVALO_MIN_MS) return 'Um lembrete foi enviado há poucos minutos. Aguarde antes de enviar outro.';
    return '';
}

module.exports = { montarLembrete, motivoNaoEnviar, mascararEmail, emailValido, primeiroNome, INTERVALO_MIN_MS };
