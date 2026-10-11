// src/ui/FormulaChips.js
// Editor de fórmula em chips (variáveis, funções, operadores e números) reaproveitável: monta a conta clicando.
// Só mexe no DOM (sem Firebase). A lógica de texto ⇄ fichas está em utils/formulaTokens.js.

import {
    FORMULA_FUNCTIONS, FORMULA_OPERATORS,
    tokenizeFormula, serializeTokens, classifyToken, tokenLabel, numberToken, openParens,
} from '../utils/formulaTokens.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';

const STYLE_ID = 'fc-styles';
const STYLES = `
.fc-wrap{font-size:12px}
.fc-tokens{display:flex;flex-wrap:wrap;align-items:center;gap:3px;min-height:34px;width:100%;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:text}
.fc-tokens:empty::before{content:attr(data-empty);color:#94a3b8;font-size:11px}
.fc-tk{padding:1px 7px;border-radius:6px;border:1px solid #cbd5e1;background:#f1f5f9;color:#334155;font-size:12px;font-weight:700;cursor:pointer;font-family:ui-monospace,monospace}
.fc-tk-var{background:#dbeafe;border-color:#93c5fd;color:#1e3a8a}
.fc-tk-fn{background:#ede9fe;border-color:#c4b5fd;color:#4c1d95}
.fc-tk-num{background:#fef3c7;border-color:#fcd34d;color:#78350f}
.fc-tk-par,.fc-tk-sep{background:#e2e8f0;border-color:#cbd5e1;color:#475569}
.fc-tk-unk{background:#fee2e2;border-color:#fca5a5;color:#991b1b}
.fc-tk[disabled]{opacity:.45;cursor:not-allowed;text-decoration:line-through}
.fc-caret{display:inline-block;width:2px;height:18px;background:#2563eb;animation:fc-blink 1s steps(1) infinite}
@keyframes fc-blink{50%{opacity:0}}
.fc-row{display:flex;flex-wrap:wrap;align-items:center;gap:3px;margin-top:4px}
.fc-rl{width:70px;font-weight:700;color:#64748b}
.fc-btn{padding:3px 8px;border:1px solid #d1d5db;border-radius:6px;background:#fff;color:#374151;font-weight:700;font-size:12px;cursor:pointer}
.fc-in{border:1px solid #d1d5db;border-radius:6px;padding:3px 6px;width:70px;text-align:center;font-size:12px;background:#fff}
.fc-in.bad{border-color:#f87171}
.fc-hint{font-size:10px;color:#64748b}
`;

function ensureStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = STYLES;
    document.head.appendChild(s);
}

/**
 * @param {HTMLElement} host
 * @param {{ vars: Array<{ value: string, label?: string, title?: string, disabled?: boolean }>,
 *           initial?: string, onChange?: (formula: string) => void }} cfg
 *   vars: variáveis oferecidas (as `disabled` aparecem riscadas: o dado não existe para este caso).
 * @returns {{ getFormula: () => string, setFormula: (text: string) => void }}
 */
export function mountFormulaChips(host, { vars = [], initial = '', onChange } = {}) {
    ensureStyles();
    let tokens = tokenizeFormula(initial) ?? [];
    let caret = tokens.length;
    // variáveis desta tela contam como variáveis (a classificação geral só conhece peso, anos, meses e doses_dia)
    const classify = (t) => (vars.some(v => v.value === t) ? 'var' : classifyToken(t));

    const varChip = (v) => `<button type="button" class="fc-tk fc-tk-var" data-fc-add="${esc(v.value)}"${v.disabled ? ' disabled' : ''} title="${esc(v.title || '')}">${esc(v.label || v.value)}</button>`;
    const chip = (value, label, title = '') => `<button type="button" class="fc-tk fc-tk-${classifyToken(value)}" data-fc-add="${esc(value)}"${title ? ` title="${esc(title)}"` : ''}>${esc(label)}</button>`;

    host.innerHTML = `<div class="fc-wrap">
        <div class="fc-tokens" data-fc-tokens data-empty="Clique nos chips abaixo para montar a conta" role="group" aria-label="Fórmula em chips"></div>
        <div class="fc-row"><span class="fc-rl">Variáveis</span>${vars.map(varChip).join('')}</div>
        <div class="fc-row"><span class="fc-rl">Funções</span>${FORMULA_FUNCTIONS.map(f => chip(f.value, f.label + '(', f.title)).join('')}</div>
        <div class="fc-row"><span class="fc-rl">Operadores</span>${FORMULA_OPERATORS.map(o => chip(o.value, o.label, o.title || '')).join('')}</div>
        <div class="fc-row"><span class="fc-rl">Número</span>
            <input type="text" class="fc-in" data-fc-num inputmode="decimal" placeholder="ex.: 2,5" title="Digite o número e tecle Enter (ou clique em +)">
            <button type="button" class="fc-btn" data-fc-act="num" title="Inserir o número">+</button>
            <button type="button" class="fc-btn" data-fc-act="del" title="Apagar a ficha antes do cursor" aria-label="Apagar">⌫</button>
            <button type="button" class="fc-btn" data-fc-act="clear" title="Limpar a fórmula">Limpar</button>
            <span class="fc-hint" data-fc-paren></span></div></div>`;
    const tokensEl = host.querySelector('[data-fc-tokens]');
    const numEl = host.querySelector('[data-fc-num]');

    function render() {
        const cursor = '<span class="fc-caret" aria-hidden="true"></span>';
        tokensEl.innerHTML = tokens.map((t, i) =>
            `${i === caret ? cursor : ''}<button type="button" class="fc-tk fc-tk-${classify(t)}" data-fc-at="${i}" title="Clique para colocar o cursor depois desta ficha">${esc(tokenLabel(t))}</button>`).join('')
            + (caret >= tokens.length ? cursor : '');
        const open = openParens(tokens);
        host.querySelector('[data-fc-paren]').textContent = open > 0 ? `Falta fechar ${open} parêntese${open > 1 ? 's' : ''} )` : open < 0 ? 'Há ) a mais' : '';
    }
    const changed = () => { render(); onChange?.(serializeTokens(tokens)); };
    const insert = (t) => { tokens.splice(caret, 0, t); caret += 1; changed(); };
    const del = () => { if (caret > 0) { tokens.splice(caret - 1, 1); caret -= 1; changed(); } };
    function addNumber() {
        const n = numberToken(numEl.value);
        numEl.classList.toggle('bad', !!numEl.value.trim() && !n);
        if (!n) { numEl.focus(); return; }
        numEl.value = '';
        insert(n);
        numEl.focus();
    }

    host.addEventListener('click', (e) => {
        const add = e.target.closest('[data-fc-add]');
        if (add && !add.disabled) { insert(add.dataset.fcAdd); return; }
        const at = e.target.closest('[data-fc-at]');
        if (at) { caret = Number(at.dataset.fcAt) + 1; render(); return; }
        const act = e.target.closest('[data-fc-act]')?.dataset.fcAct;
        if (act === 'num') addNumber();
        else if (act === 'del') del();
        else if (act === 'clear') { tokens = []; caret = 0; changed(); }
        else if (e.target === tokensEl) { caret = tokens.length; render(); }
    });
    numEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); addNumber(); }
        else if (e.key === 'Backspace' && !numEl.value) { e.preventDefault(); del(); }
    });
    numEl.addEventListener('input', () => numEl.classList.remove('bad'));

    render();
    return {
        getFormula: () => serializeTokens(tokens),
        setFormula(text) { tokens = tokenizeFormula(text) ?? []; caret = tokens.length; changed(); },
    };
}
