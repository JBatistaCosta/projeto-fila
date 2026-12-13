// src/ui/AbasClinicaView.js
// Abas da página da clínica (organizam os cartões por assunto). Funções puras (string) para testar sem navegador.
import { escapeHtml as esc } from '../utils/escapeHtml.js';

export const ABAS = [
    { id: 'atendimento', rotulo: 'Atendimento', icone: '🩺', soProfissional: true },
    { id: 'agenda', rotulo: 'Agenda', icone: '📅' },
    { id: 'caixa', rotulo: 'Caixa', icone: '💰', soFinanceiro: true },
    { id: 'pacientes', rotulo: 'Pacientes', icone: '🧑‍⚕️' },
    { id: 'equipe', rotulo: 'Equipe', icone: '👥' },
    { id: 'salas', rotulo: 'Salas', icone: '🚪' },
    { id: 'horarios', rotulo: 'Horários', icone: '🕒' },
    { id: 'relatorios', rotulo: 'Relatórios', icone: '📊', soAdmin: true },
    { id: 'acessos', rotulo: 'Acessos', icone: '🔒', soAdmin: true },
];

/** Abas que a pessoa pode ver (Acessos = log, só administrador). */
export const abasVisiveis = ({ souAdmin = false, souProfissional = false, souFinanceiro = false } = {}) => ABAS.filter((a) => (!a.soAdmin || souAdmin) && (!a.soProfissional || souProfissional) && (!a.soFinanceiro || souFinanceiro));

/** Aba válida: a pedida se existir e for permitida; senão a Agenda. */
export const abaValida = (id, opcoes) => (abasVisiveis(opcoes).some((a) => a.id === id) ? id : 'agenda');

/** Barra de abas. `contagens` = { agenda: 3 } mostra um selo (ex.: pessoas na fila). */
export function htmlAbas({ ativa = 'agenda', souAdmin = false, souProfissional = false, souFinanceiro = false, contagens = {} } = {}) {
    return `<div class="ab-lista" role="tablist" aria-label="Seções da clínica">${abasVisiveis({ souAdmin, souProfissional, souFinanceiro }).map((a) => `<button type="button" class="ab" role="tab" id="ab-${a.id}" data-aba="${a.id}" aria-selected="${a.id === ativa}" tabindex="${a.id === ativa ? 0 : -1}"><span aria-hidden="true">${a.icone}</span> ${esc(a.rotulo)}${contagens[a.id] ? ` <span class="ab-n" aria-label="${contagens[a.id]} na fila">${contagens[a.id]}</span>` : ''}</button>`).join('')}</div>`;
}
