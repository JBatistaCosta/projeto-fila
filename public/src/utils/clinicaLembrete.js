// src/utils/clinicaLembrete.js
// Lembrete de atendimento da clínica (etapa 4c): texto para o WhatsApp (wa.me) e ajudantes da tela.
// O texto espelha functions/clinicaLembrete.js (teste de paridade). Conteúdo mínimo, sem dado clínico.
import { hhmm } from './clinicaAgenda.js';

const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const primeiroNome = (n) => { const p = String(n || '').trim().split(/\s+/)[0] || ''; return p ? p.charAt(0).toLocaleUpperCase('pt-BR') + p.slice(1).toLocaleLowerCase('pt-BR') : ''; };

export function textoLembrete({ clinicaNome, pacienteNome, dia, inicioMin, profissionalNome = '', telefoneClinica = '' }) {
    const quando = `${SEMANA[new Date(dia + 'T12:00:00Z').getUTCDay()]}, ${dia.split('-').reverse().join('/')}, às ${hhmm(inicioMin)}`;
    const nome = primeiroNome(pacienteNome);
    const clinica = String(clinicaNome || 'a clínica').trim();
    return [
        `Olá${nome ? ', ' + nome : ''}!`,
        `Lembrete: você tem um atendimento em ${clinica} ${quando}${profissionalNome ? ', com ' + profissionalNome : ''}.`,
        `Se não puder comparecer, avise com antecedência${telefoneClinica ? ' pelo telefone ' + telefoneClinica : ''}.`,
    ].join('\n');
}

export const mascararEmail = (e) => { const [u, d] = String(e || '').trim().split('@'); return u && d ? `${u.charAt(0)}***@${d}` : ''; };
export const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());

/** Telefone do paciente → número para o wa.me (só dígitos, com 55). Vazio se não parecer um celular/fixo brasileiro. */
export function numeroWhatsapp(telefone) {
    const d = String(telefone || '').replace(/\D/g, '').replace(/^0+/, '');
    const nac = d.startsWith('55') && d.length >= 12 ? d.slice(2) : d;
    return nac.length === 10 || nac.length === 11 ? '55' + nac : '';
}
export const linkWhatsapp = (telefone, texto) => { const n = numeroWhatsapp(telefone); return n ? `https://wa.me/${n}?text=${encodeURIComponent(texto)}` : ''; };
/** Telefone com final visível, para a confirmação: "(85) *****-1234". */
export function mascararTelefone(telefone) { const n = numeroWhatsapp(telefone).slice(2); return n ? `(${n.slice(0, 2)}) *****-${n.slice(-4)}` : ''; }

/** Último lembrete: "e-mail em 10/12 às 14:05" (para a lista da agenda). */
export function textoUltimoLembrete(lembretes = []) {
    const u = [...lembretes].filter((l) => l && l.emMs).sort((a, b) => b.emMs - a.emMs)[0];
    if (!u) return '';
    const d = new Date(u.emMs), dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${u.canal === 'whatsapp' ? 'WhatsApp' : 'E-mail'} em ${dd}/${mm} às ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
