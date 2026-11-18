// Campo de data digitável e colável (dd/mm/aaaa) no lugar do <input type="date"> do navegador, que tem máscara fixa por partes
// e não aceita colar a data inteira. O <input type="date"> ORIGINAL continua na página (escondido, mesmo id, mesmo valor AAAA-MM-DD):
// todo o código que lê/grava `.value` ou escuta `change` segue igual. O campo visível só cuida de digitar, colar, validar e mostrar a idade.
//  - digitar 22091985 vira 22/09/1985; colar 22/09/1985, 22-09-1985, 22091985 ou 1985-09-22 funciona;
//  - data impossível (mês 13, 30/02...) é recusada com aviso e o valor fica vazio;
//  - `nascimento: true` recusa data futura; as demais datas aceitam futuro.
import { interpretarData, mascararData, isoParaTexto } from '../utils/campoData.js';
import { idadeTexto } from '../utils/pacientesMedico.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';

const hojeISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

/** Mensagem do primeiro campo de data com texto inválido dentro de `raiz` (vazio se estão todos certos). Usar antes de salvar/imprimir: data digitada errada não pode virar "sem data" em silêncio. */
export function primeiraDataInvalida(raiz = document) {
    const t = raiz.querySelector('[data-campo-data-texto][aria-invalid="true"]');
    if (!t) return '';
    t.focus();
    return `Data inválida em "${t.value}": corrija ou apague o campo.`;
}

/**
 * @param {HTMLInputElement} input o <input type="date"> existente
 * @param {{nascimento?:boolean, mostrarIdade?:boolean}} [o]
 * @returns {HTMLInputElement|null} o campo de texto visível
 */
export function aprimorarCampoData(input, { nascimento = false, mostrarIdade = false } = {}) {
    if (!input || input.dataset.campoData) return null;
    input.dataset.campoData = '1';
    const nativoSet = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    const nativoGet = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').get;
    let interno = false;

    // wrap = coluna (linha com o campo + mensagem de erro embaixo); linha = campo, idade e botão do calendário lado a lado
    const raiz = document.createElement('span');
    raiz.style.cssText = 'position:relative;display:flex;flex-direction:column;width:100%;min-width:0;flex:1';
    input.parentNode.insertBefore(raiz, input);
    const wrap = document.createElement('span');
    wrap.style.cssText = 'display:flex;align-items:center;gap:4px;width:100%;min-width:0';
    raiz.appendChild(wrap);

    const txt = document.createElement('input');
    txt.type = 'text';
    txt.inputMode = 'numeric';
    txt.autocomplete = 'off';
    txt.placeholder = 'dd/mm/aaaa';
    txt.maxLength = 10;
    txt.className = input.className;
    txt.style.cssText = input.style.cssText;
    txt.style.width = 'auto'; txt.style.minWidth = '0'; txt.style.flex = '1 1 0';   // divide a linha com o botão do calendário sem estourar a coluna
    txt.id = input.id + '-txt';
    txt.dataset.campoDataTexto = input.id;
    txt.setAttribute('aria-label', input.getAttribute('aria-label') || 'Data (dd/mm/aaaa)');
    wrap.appendChild(txt);

    const idade = document.createElement('span');
    idade.style.cssText = 'font-size:11px;color:#475569;white-space:nowrap';
    if (mostrarIdade) wrap.appendChild(idade);

    const cal = document.createElement('button');
    cal.type = 'button';
    cal.title = 'Escolher no calendário';
    cal.setAttribute('aria-label', 'Escolher a data no calendário');
    cal.textContent = '📅';
    cal.style.cssText = 'border:1px solid #cbd5e1;background:#fff;border-radius:6px;padding:4px 6px;cursor:pointer;font-size:13px;line-height:1;flex:none';
    wrap.appendChild(cal);

    // o campo nativo fica escondido mas "existente" (o calendário abre ancorado nele)
    input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true');
    input.style.cssText = 'position:absolute;right:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none;border:0;padding:0;margin:0';
    if (nascimento) input.max = hojeISO();
    wrap.appendChild(input);

    const erro = document.createElement('small');
    erro.style.cssText = 'display:none;color:#b91c1c;font-size:11px;margin-top:2px;font-weight:600';
    erro.setAttribute('role', 'alert');
    raiz.appendChild(erro);

    const mostrarErro = (msg) => {
        txt.style.borderColor = msg ? '#dc2626' : '';
        txt.setAttribute('aria-invalid', msg ? 'true' : 'false');
        erro.textContent = msg || '';
        erro.style.display = msg ? 'block' : 'none';
    };
    const atualizarIdade = () => { idade.textContent = nativoGet.call(input) ? idadeTexto(nativoGet.call(input)) : ''; };
    const gravar = (v) => {
        if (nativoGet.call(input) === v) return;
        interno = true;
        nativoSet.call(input, v);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        interno = false;
    };
    const opc = (final) => ({ nascimento, final });
    const aplicar = (r) => {
        if (r.estado === 'ok') { gravar(r.iso); mostrarErro(''); }
        else if (r.estado === 'erro') { gravar(''); mostrarErro(r.msg); }
        else { gravar(''); mostrarErro(''); }
        atualizarIdade();
    };
    const doValor = () => { txt.value = isoParaTexto(nativoGet.call(input)); mostrarErro(''); atualizarIdade(); };

    txt.addEventListener('input', () => {
        const m = mascararData(txt.value);
        if (m !== txt.value) txt.value = m;
        aplicar(interpretarData(m, opc(false)));
    });
    txt.addEventListener('paste', (ev) => {
        const colado = (ev.clipboardData || window.clipboardData)?.getData('text') ?? '';
        if (!colado.trim()) return;
        ev.preventDefault();
        const r = interpretarData(colado, opc(true));
        txt.value = r.estado === 'ok' ? r.texto : colado.trim().slice(0, 10);
        aplicar(r);
    });
    txt.addEventListener('blur', () => {
        const r = interpretarData(txt.value, opc(true));
        if (r.estado === 'ok') txt.value = r.texto;
        aplicar(r);
    });
    cal.addEventListener('click', () => {
        try { input.showPicker(); } catch { input.focus(); input.click(); }
    });
    // mudança vinda de fora (calendário nativo, código da tela, teste): reflete no campo visível
    const aoMudarDeFora = () => { if (!interno) doValor(); };
    input.addEventListener('input', aoMudarDeFora);
    input.addEventListener('change', aoMudarDeFora);
    // `input.value = '1990-01-02'` feito pelo código da tela também atualiza o campo visível
    Object.defineProperty(input, 'value', {
        configurable: true,
        get() { return nativoGet.call(this); },
        set(v) { nativoSet.call(this, v); if (!interno) doValor(); },
    });
    doValor();
    return txt;
}
