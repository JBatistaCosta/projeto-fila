// Botão do olho: mostra/esconde os dados pessoais sensíveis (CPF, endereço, nome da mãe, nascimento) nas listas e sugestões de paciente.
// Olho aberto = dados à mostra; olho cortado = escondidos.
const ABERTO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
const FECHADO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

/** HTML do botão. `revelado` = estado atual dos dados. */
export function botaoOlho(revelado, extra = '') {
    return `<button type="button" data-olho class="btn" ${extra} aria-pressed="${revelado ? 'true' : 'false'}" title="${revelado ? 'Esconder dados pessoais' : 'Mostrar dados pessoais (CPF, endereço, mãe, nascimento)'}" style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px">${revelado ? ABERTO : FECHADO}<span style="font-size:12px">${revelado ? 'Dados à mostra' : 'Dados escondidos'}</span></button>`;
}
