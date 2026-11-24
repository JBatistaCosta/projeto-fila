// Perguntas e avisos com SweetAlert2 (no lugar de confirm()/alert() do navegador). Se o SweetAlert2 não estiver carregado, cai no confirm() simples.
import { RegexUI } from '../utils/helpers.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const corpo = (texto) => `<div style="white-space:pre-line;text-align:left">${esc(texto)}</div>`;

/** Pergunta Sim/Não. `perigo` deixa o botão vermelho (excluir, descartar). Devolve `true` se o médico confirmar. */
export async function perguntar(titulo, texto, { confirmar = 'Confirmar', cancelar = 'Cancelar', perigo = false } = {}) {
    if (!window.Swal) return window.confirm(`${titulo}\n\n${texto}`);
    const f = perigo ? RegexUI.danger : RegexUI.confirm;
    return !!(await f(titulo, undefined, { html: corpo(texto), confirmText: confirmar, cancelText: cancelar }));
}

/** Aviso de erro com um botão. */
export async function avisarErro(titulo, texto) {
    if (!window.Swal) { window.alert(`${titulo}\n\n${texto}`); return; }
    await RegexUI.error(titulo, texto);
}

/** Pede um texto curto (ex.: nome do modelo). Devolve o texto ou `null` se cancelar. */
export async function pedirTexto(titulo, valorInicial = '', { confirmar = 'Salvar', placeholder = '' } = {}) {
    if (!window.Swal) { const v = window.prompt(titulo, valorInicial); return v === null ? null : v; }
    const r = await window.Swal.fire({ ...RegexUI.defaults, title: titulo, input: 'text', inputValue: valorInicial, inputPlaceholder: placeholder, showCancelButton: true, confirmButtonText: confirmar, cancelButtonText: 'Cancelar' });
    return r.isConfirmed ? String(r.value ?? '') : null;
}
