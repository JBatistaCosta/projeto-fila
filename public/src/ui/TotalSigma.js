// src/ui/TotalSigma.js
// Botão Σ do campo "Total": calcula o total automaticamente (utils/totalCalc.js), mostra a conta e, se o médico quiser,
// abre o editor de fórmula em chips ("Ajustar fórmula") para mudar a conta. Só mexe no DOM (sem Firebase).
//
// Markup esperado (ver PrescriptionView.js): #btn-total-sigma, #total-sigma-panel, #input-med-qty, #input-med-unit.

import { computeTotal } from '../utils/totalCalc.js';
import { mountFormulaChips } from './FormulaChips.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';

const STYLE_ID = 'ts-styles';
const STYLES = `
.ts-box{padding:8px;border:1px solid #bfdbfe;border-radius:8px;background:#eff6ff;font-size:12px}
.ts-box[hidden]{display:none}
.ts-mem{color:#1e3a8a;line-height:1.4}
.ts-mem.err{color:#b45309}
.ts-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.ts-btn{padding:3px 10px;border:1px solid #93c5fd;border-radius:6px;background:#fff;color:#1d4ed8;font-weight:700;font-size:12px;cursor:pointer}
.ts-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}
.ts-btn[hidden]{display:none}
.ts-editor{margin-top:8px;padding-top:8px;border-top:1px dashed #93c5fd}
.ts-editor[hidden]{display:none}
.ts-prev{margin:6px 0;color:#334155}
.ts-prev .bad{color:#b91c1c}
`;

function ensureStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = STYLES;
    document.head.appendChild(s);
}

const VAR_INFO = [
    { value: 'dose',              title: 'Quantidade da dose (número)' },
    { value: 'doses_total',       title: 'Número de doses no período da posologia' },
    { value: 'dias',              title: 'Dias de tratamento' },
    { value: 'doses_dia',         title: 'Doses por dia (só "de X em X horas" ou "X vezes ao dia")' },
    { value: 'volume_embalagem',  title: 'Volume ou peso de cada embalagem (mL ou g), do catálogo' },
    { value: 'peso',              title: 'Peso do paciente (kg)' },
];

const fmt = (n) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2, useGrouping: false }).format(n);

/**
 * @param {HTMLElement} root
 * @param {{
 *   getInput: () => { problems?: string[], posology?: object, doseValue?: number, display?: object|null },
 *   evaluate: (formula: string, vars: object) => string,
 *   getPeso?: () => number,
 * }} cfg
 *   getInput: dados atuais da posologia e do medicamento; evaluate: calcula a fórmula (FormulaEngine) e devolve o texto
 *   do resultado ("2", "0,7") ou "Erro"/"[Erro]".
 */
export function bindTotalSigma(root, { getInput, evaluate, getPeso = () => 0 } = {}) {
    const btn = root.querySelector('#btn-total-sigma');
    const panel = root.querySelector('#total-sigma-panel');
    const qtyEl = () => root.querySelector('#input-med-qty');
    const unitEl = () => root.querySelector('#input-med-unit');
    if (!btn || !panel) return { hide() {}, setReadOnly() {} };

    ensureStyles();
    panel.innerHTML = `<div class="ts-box" data-ts-box hidden>
        <div class="ts-mem" data-ts-mem aria-live="polite"></div>
        <div class="ts-actions">
            <button type="button" class="ts-btn" data-ts-act="adjust">Ajustar fórmula</button>
            <button type="button" class="ts-btn" data-ts-act="undo" hidden>Desfazer</button>
            <button type="button" class="ts-btn" data-ts-act="close">Fechar</button>
        </div>
        <div class="ts-editor" data-ts-editor hidden>
            <div data-ts-chips></div>
            <div class="ts-prev" data-ts-prev aria-live="polite"></div>
            <button type="button" class="ts-btn primary" data-ts-act="apply">Aplicar fórmula</button>
        </div></div>`;
    const box = panel.querySelector('[data-ts-box]');
    const memEl = panel.querySelector('[data-ts-mem]');
    const undoBtn = panel.querySelector('[data-ts-act="undo"]');
    const editorEl = panel.querySelector('[data-ts-editor]');
    const prevEl = panel.querySelector('[data-ts-prev]');

    let state = null;      // { res, prev: { qty, unit } | null }
    let chips = null;
    let readOnly = false;

    const setQty = (text) => { const el = qtyEl(); if (el) { el.value = text; el.dispatchEvent(new Event('input', { bubbles: true })); } };
    const setUnit = (v) => { const el = unitEl(); if (el) el.value = v; };
    const message = (html, err = false) => { memEl.className = 'ts-mem' + (err ? ' err' : ''); memEl.innerHTML = html; box.hidden = false; panel.hidden = false; };
    const qtyText = (n) => String(n).replace('.', ',');

    function hide() { box.hidden = true; panel.hidden = true; editorEl.hidden = true; state = null; chips = null; }

    function calculate() {
        const inp = getInput() || {};
        editorEl.hidden = true;
        chips = null;
        if (inp.problems?.length) { state = null; undoBtn.hidden = true; message(esc(inp.problems[0]), true); return; }

        const res = computeTotal(inp);
        const prev = { qty: qtyEl()?.value ?? '', unit: unitEl()?.value ?? '' };
        state = { res, prev: null };
        if (!res.ok) { undoBtn.hidden = true; message(esc(res.message), true); return; }

        state.prev = prev;
        setQty(qtyText(res.qty));
        setUnit(res.unit);
        undoBtn.hidden = false;
        message(`<b>Σ</b> ${esc(res.memory)}`);
    }

    function varsObject() {
        const v = state?.res?.vars || {};
        return { dose: v.dose || 0, doses_total: v.doses_total || 0, dias: v.dias || 0, doses_dia: v.doses_dia || 0, volume_embalagem: v.volume_embalagem || 0, peso: getPeso() || 0 };
    }

    function previewFormula(f) {
        if (!f.trim()) { prevEl.textContent = ''; return null; }
        const vars = varsObject();
        const used = VAR_INFO.map(x => x.value).filter(name => new RegExp(`\\b${name}\\b`).test(f));
        const missing = used.filter(name => !(vars[name] > 0));
        if (missing.length) {
            prevEl.innerHTML = `<span class="bad">A fórmula usa ${esc(missing.join(', '))}, que não está disponível agora.</span>`;
            return null;
        }
        const out = String(evaluate(f, vars));
        if (/erro/i.test(out)) { prevEl.innerHTML = '<span class="bad">A fórmula tem um erro (confira parênteses e vírgulas).</span>'; return null; }
        prevEl.innerHTML = `Resultado: <b>${esc(out)}</b>`;
        return out;
    }

    function openEditor() {
        if (!state) { calculate(); if (!state) return; }
        const vars = varsObject();
        const unit = state.res.unit || unitEl()?.value || '';
        const initial = vars.volume_embalagem > 0 && /^(frasco|bisnaga|embalagem|mL|g)$/.test(unit)
            ? 'teto(dose * doses_total / volume_embalagem)'
            : 'teto(dose * doses_total)';
        editorEl.hidden = false;
        chips = mountFormulaChips(panel.querySelector('[data-ts-chips]'), {
            vars: VAR_INFO.map(x => ({ value: x.value, label: x.value, disabled: !(vars[x.value] > 0), title: `${x.title}${vars[x.value] > 0 ? ` — agora: ${fmt(vars[x.value])}` : ' — indisponível agora'}` })),
            initial,
            onChange: previewFormula,
        });
        previewFormula(initial);
    }

    function applyFormula() {
        if (!chips) return;
        const f = chips.getFormula();
        const out = previewFormula(f);
        if (out === null) return;
        state.prev = state.prev || { qty: qtyEl()?.value ?? '', unit: unitEl()?.value ?? '' };
        setQty(out);
        if (state.res.unit) setUnit(state.res.unit);
        undoBtn.hidden = false;
        message(`<b>Σ</b> Fórmula <code>${esc(f)}</code> = <b>${esc(out)}</b>`);
        editorEl.hidden = true;
        chips = null;
    }

    function undo() {
        if (!state?.prev) return;
        setQty(state.prev.qty);
        setUnit(state.prev.unit);
        state.prev = null;
        undoBtn.hidden = true;
        message('Total anterior restaurado.');
    }

    btn.addEventListener('click', () => { if (!readOnly && !btn.disabled) calculate(); });
    panel.addEventListener('click', (e) => {
        if (readOnly) return;
        const act = e.target.closest('[data-ts-act]')?.dataset.tsAct;
        if (act === 'adjust') openEditor();
        else if (act === 'apply') applyFormula();
        else if (act === 'undo') undo();
        else if (act === 'close') hide();
    });

    return { hide, setReadOnly(on) { readOnly = !!on; btn.disabled = readOnly; if (readOnly) hide(); } };
}
