// Busca de alergia por substância ao lado do campo de alergias (texto livre continua valendo).
// Clicar numa sugestão soma o nome ao campo e avisa o resto da tela (evento `input`).
import { loadActiveCatalog } from '../services/medicationSearchService.js';
import { buscarAlergias, adicionarAlergia } from '../utils/alergias.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';

export function ligarBuscaAlergia(campo) {
    if (!campo || campo.dataset.alergiaBusca) return;
    campo.dataset.alergiaBusca = '1';
    const caixa = document.createElement('div');
    caixa.style.cssText = 'position:relative;margin-top:2px';
    caixa.innerHTML = '<input type="text" autocomplete="off" placeholder="🔎 Buscar substância (ex.: dipirona, penicilina)" style="width:100%;font-size:12px;border:1px dashed #cbd5e1;border-radius:6px;padding:3px 6px">'
        + '<div hidden style="position:absolute;left:0;right:0;top:100%;z-index:60;background:#fff;border:1px solid #cbd5e1;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.15);max-height:220px;overflow:auto"></div>';
    campo.insertAdjacentElement('afterend', caixa);
    const busca = caixa.querySelector('input');
    const lista = caixa.querySelector('div');
    const fechar = () => { lista.hidden = true; lista.innerHTML = ''; };
    busca.addEventListener('input', async () => {
        const achados = buscarAlergias(busca.value, await loadActiveCatalog());
        if (!achados.length) return fechar();
        lista.innerHTML = achados.map((a) => `<div data-nome="${esc(a.nome)}" style="padding:6px 10px;cursor:pointer;font-size:13px;border-bottom:1px solid #f1f5f9">${esc(a.nome)}${a.tipo === 'comum' ? ' <span style="font-size:11px;color:#64748b">(classe/grupo)</span>' : ''}</div>`).join('');
        lista.hidden = false;
        lista.querySelectorAll('[data-nome]').forEach((it) => it.addEventListener('mousedown', (ev) => {
            ev.preventDefault();
            campo.value = adicionarAlergia(campo.value, it.dataset.nome);
            campo.dispatchEvent(new Event('input', { bubbles: true }));
            campo.dispatchEvent(new Event('change', { bubbles: true }));
            busca.value = '';
            fechar();
        }));
    });
    busca.addEventListener('blur', () => setTimeout(fechar, 150));
    busca.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fechar(); });
}
