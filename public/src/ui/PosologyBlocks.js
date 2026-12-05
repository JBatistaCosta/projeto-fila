// src/ui/PosologyBlocks.js
// "Caixa de blocos" da posologia estruturada: cada parte da frase é um bloco colorido que se arrasta e se reordena
// (Dose, Via, A cada, Durante, Condição, Momento, Observação). O Σ do bloco Dose calcula a dose por fórmula.
// O texto da posologia e o Total continuam sendo gerados sozinhos (mesma regra do painel antigo).
// Só mexe no DOM (sem Firebase), para poder ser testado no navegador.

import {
    DOSE_UNITS, ROUTES, MAX_ROUTE_TEXT, CONDITIONS, TIMINGS, WEEKDAYS,
    FREQUENCY_CHIPS, SPACED_FREQUENCY_CHIPS, TIMES_CHIPS, TIMES_PERIODS, DURATION_CHIPS, DOSE_CHIPS,
    normalizePosology, normalizeOrder, validatePosology, composePosology, suggestTotal,
    parseFrequencyInput, parseDurationInput, parseWeekdays, frequencyText, durationText,
} from '../utils/posology.js';
import {
    FORMULA_TEMPLATES, buildFormula, validateTemplateParams, explainTemplate, dosesPerDay,
} from '../utils/doseFormulas.js';
import {
    FORMULA_VARS, FORMULA_FUNCTIONS, FORMULA_OPERATORS,
    tokenizeFormula, serializeTokens, classifyToken, tokenLabel, numberToken, openParens,
} from '../utils/formulaTokens.js';
import { composeTotalString } from '../utils/prescUnits.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';

// ── Tipos de bloco ──────────────────────────────────────────────────────────
const TYPES = {
    dose:      { label: 'Dose',      single: true },
    route:     { label: 'Via',       single: true },
    frequency: { label: 'A cada',    single: true },
    duration:  { label: 'Durante',   single: true },
    condition: { label: 'Condição',  single: true },
    timing:    { label: 'Momento',   single: true },
    note:      { label: 'Observação', single: false },
};
const PALETTE = ['dose', 'route', 'frequency', 'duration', 'condition', 'timing', 'note'];
const typeOf = (key) => (key.startsWith('note:') ? 'note' : key);

// ── Estilos (tokens próprios; não dependem de classes do Tailwind compilado) ──
const STYLE_ID = 'pb-styles';
const STYLES = `
.pb-wrap{--pb-dose-bg:#dbeafe;--pb-dose-bd:#93c5fd;--pb-dose-fg:#1e3a8a;
--pb-route-bg:#ccfbf1;--pb-route-bd:#5eead4;--pb-route-fg:#115e59;
--pb-frequency-bg:#fef3c7;--pb-frequency-bd:#fcd34d;--pb-frequency-fg:#78350f;
--pb-duration-bg:#ede9fe;--pb-duration-bd:#c4b5fd;--pb-duration-fg:#4c1d95;
--pb-condition-bg:#fce7f3;--pb-condition-bd:#f9a8d4;--pb-condition-fg:#831843;
--pb-timing-bg:#ffedd5;--pb-timing-bd:#fdba74;--pb-timing-fg:#7c2d12;
--pb-note-bg:#f1f5f9;--pb-note-bd:#cbd5e1;--pb-note-fg:#334155;font-size:12px}
.pb-t-dose{--bg:var(--pb-dose-bg);--bd:var(--pb-dose-bd);--fg:var(--pb-dose-fg)}
.pb-t-route{--bg:var(--pb-route-bg);--bd:var(--pb-route-bd);--fg:var(--pb-route-fg)}
.pb-t-frequency{--bg:var(--pb-frequency-bg);--bd:var(--pb-frequency-bd);--fg:var(--pb-frequency-fg)}
.pb-t-duration{--bg:var(--pb-duration-bg);--bd:var(--pb-duration-bd);--fg:var(--pb-duration-fg)}
.pb-t-condition{--bg:var(--pb-condition-bg);--bd:var(--pb-condition-bd);--fg:var(--pb-condition-fg)}
.pb-t-timing{--bg:var(--pb-timing-bg);--bd:var(--pb-timing-bd);--fg:var(--pb-timing-fg)}
.pb-t-note{--bg:var(--pb-note-bg);--bd:var(--pb-note-bd);--fg:var(--pb-note-fg)}
.pb-palette{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin-bottom:10px}
.pb-palette-hint{color:#64748b;font-size:11px;margin-right:2px}
.pb-pal,.pb-block{background:var(--bg);border:1px solid var(--bd);color:var(--fg)}
.pb-pal{padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;cursor:pointer}
.pb-pal:hover{filter:brightness(.97);box-shadow:0 1px 2px rgba(0,0,0,.12)}
.pb-box{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-height:46px;padding:8px;border:1px dashed #cbd5e1;border-radius:8px;background:#fff}
.pb-box:empty::before{content:attr(data-empty);color:#94a3b8;font-size:12px}
.pb-box.pb-drop-end{box-shadow:inset -3px 0 0 #2563eb}
.pb-block{position:relative;display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:8px;cursor:grab;user-select:none;font-size:12px}
.pb-block:focus-visible,.pb-block.pb-open{outline:2px solid var(--fg);outline-offset:1px}
.pb-tag{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;opacity:.7}
.pb-val{font-weight:700}
.pb-sep{opacity:.4}
.pb-empty{border-style:dashed}
.pb-empty .pb-val{opacity:.55;font-weight:500}
.pb-invalid{border-color:#f87171;box-shadow:0 0 0 1px #f87171}
.pb-dragging{opacity:.4}
.pb-block.pb-drop-before{box-shadow:-3px 0 0 0 #2563eb}
.pb-dose-circles{display:none;position:absolute;left:0;bottom:100%;padding-bottom:3px;gap:4px;z-index:20}
.pb-block:hover .pb-dose-circles,.pb-block:focus-within .pb-dose-circles{display:flex}
.pb-circle{width:26px;height:26px;border-radius:50%;border:1px solid var(--bd);background:#fff;color:var(--fg);font-weight:700;font-size:12px;line-height:1;cursor:pointer;box-shadow:0 1px 3px rgba(0,0,0,.18)}
.pb-circle:hover{background:var(--bg)}
.pb-circle.pb-sigma{background:#fef9c3;border-color:#facc15;color:#713f12;font-size:14px}
.pb-menu{margin-top:6px;padding:8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc}
.pb-menu[hidden]{display:none}
.pb-mh{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px}
.pb-mh-title{font-weight:700;color:#334155}
.pb-mh-tools{display:flex;gap:4px}
.pb-row{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin-bottom:6px}
.pb-rl{width:58px;font-weight:700;color:#64748b}
.pb-chip{padding:3px 8px;border:1px solid #d1d5db;border-radius:6px;background:#fff;color:#374151;font-weight:700;font-size:12px;cursor:pointer}
.pb-chip.on{background:#2563eb;border-color:#2563eb;color:#fff}
.pb-chip:hover:not(.on){background:#eff6ff}
.pb-chip.pb-sugg{border-style:dashed;border-color:#16a34a;box-shadow:0 0 0 1px #bbf7d0}
.pb-chip.pb-sugg::before{content:'★ ';color:#16a34a}
.pb-chip.pb-sugg.on::before{color:#bbf7d0}
.pb-pal.pb-has-sugg::after{content:' ★';color:#16a34a}
.pb-sugg-hint{display:flex;flex-wrap:wrap;align-items:center;gap:6px;width:100%;margin:2px 0 6px;padding:4px 8px;border:1px dashed #86efac;border-radius:6px;background:#f0fdf4;color:#166534;font-size:11px}
.pb-in{border:1px solid #d1d5db;border-radius:6px;padding:3px 6px;width:70px;text-align:center;font-size:12px;background:#fff}
.pb-in.wide{width:100%;text-align:left}
.pb-in.bad{border-color:#f87171}
.pb-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;width:100%}
.pb-out{padding:6px 8px;border-radius:6px;background:#fff;border:1px solid #e2e8f0;margin-bottom:6px;font-size:11px;color:#334155}
.pb-out code{font-family:ui-monospace,monospace;color:#1d4ed8}
.pb-out .pb-warn{color:#b45309}
.pb-out .pb-err{color:#b91c1c}
.pb-hint{font-size:10px;color:#64748b}
.pb-tokens{display:flex;flex-wrap:wrap;align-items:center;gap:3px;min-height:34px;width:100%;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:text}
.pb-tokens:empty::before{content:attr(data-empty);color:#94a3b8;font-size:11px}
.pb-tk{padding:1px 7px;border-radius:6px;border:1px solid #cbd5e1;background:#f1f5f9;color:#334155;font-size:12px;font-weight:700;cursor:pointer;font-family:ui-monospace,monospace}
.pb-tk-var{background:#dbeafe;border-color:#93c5fd;color:#1e3a8a}
.pb-tk-fn{background:#ede9fe;border-color:#c4b5fd;color:#4c1d95}
.pb-tk-num{background:#fef3c7;border-color:#fcd34d;color:#78350f}
.pb-tk-par,.pb-tk-sep{background:#e2e8f0;border-color:#cbd5e1;color:#475569}
.pb-tk-unk{background:#fee2e2;border-color:#fca5a5;color:#991b1b}
.pb-caret{display:inline-block;width:2px;height:18px;background:#2563eb;animation:pb-blink 1s steps(1) infinite}
@keyframes pb-blink{50%{opacity:0}}
.pb-pal-row{display:flex;flex-wrap:wrap;align-items:center;gap:3px;margin-bottom:4px;width:100%}
.pb-pal-row .pb-rl{width:70px}
.pb-readonly{opacity:.6}
.pb-readonly *{pointer-events:none}
@media (max-width:640px){.pb-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
`;

function ensureStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = STYLES;
    document.head.appendChild(s);
}

const hasFormula = (s) => String(s ?? '').includes('${');
const fmt = (n) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2, useGrouping: false }).format(n);

/** "${min(10*peso, 500)}" → "min(10*peso, 500)"; null se o texto não for uma única fórmula. */
function innerFormula(qty) {
    const m = String(qty ?? '').trim().match(/^\$\{([^{}]*)\}$/);
    return m ? m[1].trim() : null;
}

const emptyData = () => ({
    dose: { qty: '', unit: '', meta: null },
    route: '',
    frequency: { kind: '', value: '' },
    duration: { unit: '', value: '' },
    condition: '',
    timing: '',
    notes: [],
    noteModes: [],      // paralelo a notes: 'inline' (na posição do bloco) | 'sentence' (frase separada no fim)
});

/**
 * Liga a caixa de blocos. Procura `#pb-host` dentro de `root`; o texto e o total ficam na tela da receita:
 *   #input-med-usage (texto), #input-med-qty e #input-med-unit (total)
 *
 * @param {HTMLElement} root
 * @param {{
 *   getContext?: () => { peso?: number, anos?: number, meses?: number, hasAge?: boolean },
 *   previewFormula?: (formula: string, extra: object) => { text: string, problems: string[] },
 *   onHelp?: () => void,
 * }} [options]
 *   getContext: dados do paciente para a prévia do Σ; previewFormula: avalia uma fórmula livre (usa o FormulaEngine).
 */
export function bindPosologyBlocks(root, options = {}) {
    const host = root.querySelector('#pb-host');
    const usageEl = () => root.querySelector('#input-med-usage');
    const qtyEl = () => root.querySelector('#input-med-qty');
    const unitEl = () => root.querySelector('#input-med-unit');

    // Último texto/total que a caixa escreveu: só continua atualizando enquanto o campo ainda for esse valor
    let lastText = '';
    let lastTotal = '';

    let data = emptyData();
    let blocks = [];            // chaves na ordem da frase: 'dose', 'route', ..., 'note:0'
    let openKey = null;         // bloco com o menu aberto
    let view = 'main';          // 'main' | 'sigma'
    let sigma = { template: 'mgkg_dose', params: {} };
    let readOnly = false;
    let suggestions = null;     // { routes: string[], unit: string, label: string } sugerido pelo medicamento escolhido
    let dragging = null;        // { from: 'palette'|'block', value }

    if (!host) {
        const none = () => null;
        return { read: none, fill: none, clear: none, setReadOnly: none, setSuggestions: none, resetAuto: none, regenerate: async () => ({ ok: false, message: '' }) };
    }

    ensureStyles();
    host.innerHTML = `
        <div class="pb-wrap">
            <div class="pb-palette" data-pb-palette></div>
            <div class="pb-box" data-pb-box role="list" aria-label="Posologia em blocos" data-empty="Toque num bloco acima ou arraste-o até aqui"></div>
            <div class="pb-menu" data-pb-menu hidden></div>
        </div>`;
    const wrap = host.querySelector('.pb-wrap');
    const paletteEl = host.querySelector('[data-pb-palette]');
    const boxEl = host.querySelector('[data-pb-box]');
    const menuEl = host.querySelector('[data-pb-menu]');

    paletteEl.innerHTML = `<span class="pb-palette-hint">Blocos:</span>` + PALETTE.map(t =>
        `<button type="button" class="pb-pal pb-t-${t}" draggable="true" data-pb-add="${t}" title="Clique ou arraste para a caixa">+ ${esc(TYPES[t].label)}</button>`).join('');

    // ── modelo ⇄ estado ─────────────────────────────────────────────────────
    function read() {
        const has = (k) => blocks.includes(k);
        const notes = [];
        const noteModes = [];
        const noteKey = {};
        blocks.forEach((k) => {
            if (!k.startsWith('note:')) return;
            const i = Number(k.slice(5));
            const text = (data.notes[i] || '').trim();
            if (text) { noteKey[k] = `note:${notes.length}`; notes.push(text); noteModes.push(data.noteModes[i] || 'sentence'); }
        });
        const order = blocks.map(k => (k.startsWith('note:') ? noteKey[k] : k)).filter(Boolean);
        return normalizePosology({
            dose: has('dose') ? { qty: data.dose.qty, unit: data.dose.unit, formula_meta: data.dose.meta } : null,
            route: has('route') ? data.route : '',
            frequency: has('frequency') ? data.frequency : null,
            duration: has('duration') ? data.duration : null,
            condition: has('condition') ? data.condition : '',
            timing: has('timing') ? data.timing : '',
            notes,
            note_modes: noteModes,
            order,
        });
    }

    function fill(p, { syncedText = '' } = {}) {
        data = emptyData();
        blocks = [];
        if (p) {
            data.dose = { qty: p.dose?.qty ?? '', unit: p.dose?.unit ?? '', meta: p.dose?.formula_meta ?? null };
            data.route = p.route ?? '';
            data.frequency = { kind: p.frequency?.kind ?? '', value: p.frequency?.value ?? '' };
            data.duration = { unit: p.duration?.unit ?? '', value: p.duration?.value ?? '' };
            data.condition = p.condition ?? '';
            data.timing = p.timing ?? '';
            data.notes = [...(p.notes || [])];
            data.noteModes = data.notes.map((_, i) => (p.note_modes?.[i] === 'inline' ? 'inline' : 'sentence'));
            blocks = normalizeOrder(p.order, p);
        }
        openKey = null;
        view = 'main';
        resetPeriod();
        render();
        const box = root.querySelector('#posology-structured');
        if (box && p && 'open' in box) box.open = true;
        // Item que veio em sincronia: continua acompanhando o texto
        lastText = syncedText || '';
        lastTotal = '';
    }

    const clear = () => fill(null);

    function setReadOnly(on) {
        readOnly = !!on;
        wrap.classList.toggle('pb-readonly', readOnly);
        if (readOnly) { openKey = null; renderMenu(); }
        boxEl.querySelectorAll('.pb-block').forEach(b => { b.draggable = !readOnly; });
    }

    // ── blocos: adicionar, mover, remover ───────────────────────────────────
    const pinDose = () => {
        const i = blocks.indexOf('dose');
        if (i > 0) { blocks.splice(i, 1); blocks.unshift('dose'); }
    };
    const minIndex = (key) => (key !== 'dose' && blocks.includes('dose') ? 1 : 0);

    function addBlock(type, index = blocks.length) {
        if (TYPES[type].single && blocks.includes(type)) { openMenu(type); return; }
        let key = type;
        if (type === 'note') { key = `note:${data.notes.length}`; data.notes.push(''); data.noteModes.push('inline'); }
        const at = type === 'dose' ? 0 : Math.max(minIndex(key), Math.min(index, blocks.length));
        blocks.splice(at, 0, key);
        pinDose();
        openKey = key;
        view = 'main';
        changed();
        focusBlock(key);
    }

    function moveBlock(key, toIndex) {
        const from = blocks.indexOf(key);
        if (from < 0 || key === 'dose') return;
        let to = Math.max(minIndex(key), Math.min(toIndex, blocks.length));
        blocks.splice(from, 1);
        if (from < to) to -= 1;
        blocks.splice(Math.max(minIndex(key), to), 0, key);
        changed();
        focusBlock(key);
    }

    function shiftBlock(key, delta) {
        const from = blocks.indexOf(key);
        if (from < 0 || key === 'dose') return;
        const to = from + delta;
        if (to < minIndex(key) || to >= blocks.length) return;
        [blocks[from], blocks[to]] = [blocks[to], blocks[from]];
        changed();
        focusBlock(key);
    }

    function removeBlock(key) {
        const i = blocks.indexOf(key);
        if (i < 0) return;
        blocks.splice(i, 1);
        const t = typeOf(key);
        if (t === 'dose') data.dose = { qty: '', unit: '', meta: null };
        if (t === 'route') data.route = '';
        if (t === 'frequency') data.frequency = { kind: '', value: '' };
        if (t === 'duration') data.duration = { unit: '', value: '' };
        if (t === 'condition') data.condition = '';
        if (t === 'timing') data.timing = '';
        if (t === 'note') {
            const n = Number(key.slice(5));
            data.notes.splice(n, 1);
            data.noteModes.splice(n, 1);
            blocks = blocks.map(k => (k.startsWith('note:') && Number(k.slice(5)) > n ? `note:${Number(k.slice(5)) - 1}` : k));
        }
        const neighbour = blocks[Math.min(i, blocks.length - 1)] || null;
        if (openKey === key) openKey = null;
        changed();
        if (neighbour) focusBlock(neighbour);
    }

    function focusBlock(key) {
        boxEl.querySelector(`[data-pb-key="${CSS.escape(key)}"]`)?.focus();
    }

    // ── resumo de cada bloco ────────────────────────────────────────────────
    function patientCtx() {
        const c = options.getContext?.() || {};
        return { peso: Number(c.peso) || 0, sc: Number(c.sc) || 0, anos: c.anos, meses: c.meses, hasAge: !!c.hasAge, doses_dia: dosesPerDay(data.frequency) };
    }

    function doseSigmaText() {
        const d = data.dose;
        const ctx = patientCtx();
        if (d.meta?.template && d.meta.template !== 'livre') {
            const r = explainTemplate(d.meta.template, d.meta.params, ctx);
            if (r.value !== null) return fmt(r.value);
        } else if (options.previewFormula && ctx.peso > 0) {
            const r = options.previewFormula(d.qty, { doses_dia: ctx.doses_dia });
            if (!r.problems.length) return r.text;
        }
        return '';
    }

    function freqSummary(f) {
        const n = Number(String(f.value).replace(',', '.'));
        if (f.kind === 'interval' && n) return `a cada ${n} horas`;
        return frequencyText(f);
    }

    function durSummary(d) {
        const t = durationText(d);
        return t.startsWith('por ') ? 'durante ' + t.slice(4) : t;
    }

    function blockValueHtml(key) {
        const t = typeOf(key);
        if (t === 'dose') {
            const d = data.dose;
            if (!d.qty && !d.unit) return '';
            const q = hasFormula(d.qty) ? `Σ ${esc(doseSigmaText())}`.trim() : esc(d.qty || '…');
            return `<span data-pb-part="qty">${q}</span><span class="pb-sep">|</span><span data-pb-part="unit">${esc(d.unit || '…')}</span>`;
        }
        if (t === 'route') return data.route ? esc(ROUTES.find(r => r.value === data.route)?.label || data.route) : '';
        if (t === 'frequency') return data.frequency.kind ? esc(freqSummary(data.frequency)) : '';
        if (t === 'duration') return data.duration.unit ? esc(durSummary(data.duration)) : '';
        if (t === 'condition') return data.condition ? esc(CONDITIONS.find(c => c.value === data.condition)?.label || data.condition) : '';
        if (t === 'timing') return data.timing ? esc(TIMINGS.find(c => c.value === data.timing)?.label || data.timing) : '';
        if (t === 'note') {
            const text = data.notes[Number(key.slice(5))] || '';
            return esc(text.length > 28 ? text.slice(0, 27) + '…' : text);
        }
        return '';
    }

    /** Mensagem de erro do bloco (vazio = ok ou ainda não preenchido). */
    function blockError(key) {
        const t = typeOf(key);
        const part = {
            dose: () => ({ dose: { qty: data.dose.qty, unit: data.dose.unit } }),
            frequency: () => ({ frequency: data.frequency }),
            duration: () => ({ duration: data.duration }),
            condition: () => ({ condition: data.condition }),
            timing: () => ({ timing: data.timing }),
            note: () => ({ notes: [data.notes[Number(key.slice(5))] || ''] }),
        }[t];
        if (!part) return '';
        if (t === 'dose' && !data.dose.qty && !data.dose.unit) return '';
        if (t === 'frequency' && !data.frequency.kind) return '';
        if (t === 'duration' && !data.duration.unit) return '';
        return validatePosology(part())[0] || '';
    }

    /** Observação em "frase separada" lembra no rótulo que sai no fim do texto, qualquer que seja a posição. */
    function tagLabel(key, t) {
        if (t === 'note' && (data.noteModes[Number(key.slice(5))] || 'sentence') === 'sentence') return 'Obs. fim';
        return TYPES[t].label;
    }

    function blockHtml(key) {
        const t = typeOf(key);
        const value = blockValueHtml(key);
        const err = blockError(key);
        const cls = ['pb-block', `pb-t-${t}`, value ? '' : 'pb-empty', err ? 'pb-invalid' : '', openKey === key ? 'pb-open' : ''].filter(Boolean).join(' ');
        const circles = t === 'dose'
            ? `<span class="pb-dose-circles" data-pb-circles>${DOSE_CHIPS.map(c => `<button type="button" class="pb-circle" data-pb-act="dose-quick" data-v="${esc(c.value)}" title="Dose ${esc(c.label)}">${esc(c.label)}</button>`).join('')}<button type="button" class="pb-circle pb-sigma" data-pb-act="sigma" title="Calcular a dose por fórmula (peso, idade)">Σ</button></span>`
            : '';
        const label = TYPES[t].label + (value ? ': ' + value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : ' (vazio)');
        return `<div class="${cls}" data-pb-key="${esc(key)}" draggable="${readOnly ? 'false' : 'true'}" tabindex="0" role="listitem" aria-label="${esc(label)}" title="${esc(err || 'Clique para editar; arraste para mudar a ordem; setas ← → movem; Delete remove')}">`
            + `<span class="pb-tag">${esc(tagLabel(key, t))}</span><span class="pb-val">${value || '…'}</span>${circles}</div>`;
    }

    function renderBlocks() {
        const focused = document.activeElement?.closest?.('[data-pb-key]')?.dataset.pbKey;
        boxEl.innerHTML = blocks.map(blockHtml).join('');
        if (focused && root.contains(document.activeElement) === false) focusBlock(focused);
    }

    // ── menus ───────────────────────────────────────────────────────────────
    const chip = (act, label, attrs = {}, title = '') =>
        `<button type="button" class="pb-chip" data-pb-act="${act}" ${Object.entries(attrs).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}${title ? ` title="${esc(title)}"` : ''}>${esc(label)}</button>`;
    const grid = (items) => `<div class="pb-grid">${items.join('')}</div>`;

    function customFreqText() {
        const { kind, value } = data.frequency;
        if (kind === 'interval' && !FREQUENCY_CHIPS.includes(Number(value))) return value;
        return '';   // "N vezes" e "a cada N dias" têm caixas próprias (customTimesText / customDaysText)
    }

    /** Quantidade personalizada de "N vezes" (fora de 1× a 5×), quando a frequência atual é desse tipo. */
    function customTimesText() {
        const { kind, value } = data.frequency;
        return ['daily', 'weekly', 'monthly'].includes(kind) && !TIMES_CHIPS.includes(Number(value)) ? value : '';
    }

    /** "A cada N dias" personalizado (fora de 2 e 3). */
    function customDaysText() {
        const { kind, value } = data.frequency;
        return kind === 'days' && ![2, 3].includes(Number(value)) ? value : '';
    }

    // período escolhido nos botões "N vezes ao dia / por semana / ao mês" (acompanha a frequência atual quando ela é desse tipo)
    let timesPeriod = 'daily';
    let periodChosen = false;   // o médico clicou num período sem ter "N vezes" ainda: só então ele aparece marcado
    const resetPeriod = () => { timesPeriod = 'daily'; periodChosen = false; };
    function currentPeriod() {
        if (['daily', 'weekly', 'monthly'].includes(data.frequency.kind)) timesPeriod = data.frequency.kind;
        return timesPeriod;
    }

    function customDurText() {
        const { unit, value } = data.duration;
        if (!unit || unit === 'continuo') return '';
        if (unit === 'dias' && DURATION_CHIPS.includes(Number(value))) return '';
        return `${value}${unit === 'semanas' ? 's' : unit === 'meses' ? 'm' : ''}`;
    }

    /** Linha "★ Sugerido para <forma>" com botão para confirmar (só aparece quando o medicamento escolhido sugere algo). */
    function suggestHint(kind) {
        if (!suggestions) return '';
        const values = kind === 'route' ? suggestions.routes : suggestions.unit ? [suggestions.unit] : [];
        if (!values.length) return '';
        const current = kind === 'route' ? data.route : data.dose.unit;
        const labelOf = (v) => (kind === 'route' ? ROUTES.find(r => r.value === v)?.label : v) || v;
        const buttons = values.length === 1 && current !== values[0]
            ? chip(kind === 'route' ? 'route' : 'unit', `Usar ${labelOf(values[0])}`, { v: values[0], sugg: '1' }, 'Confirma a sugestão')
            : '';
        const text = values.length > 1
            ? `★ Vias possíveis para ${esc(suggestions.label)}: ${values.map(v => esc(labelOf(v))).join(', ')}. Escolha a sua indicação.`
            : `★ Sugerido para ${esc(suggestions.label)}: <b>${esc(labelOf(values[0]))}</b>${current === values[0] ? ' (já escolhido)' : ' — confirme abaixo.'}`;
        return `<div class="pb-sugg-hint" data-pb-sugg-hint="${kind}">${text}${buttons}</div>`;
    }

    function menuBody(key) {
        const t = typeOf(key);
        if (t === 'dose') {
            return `<div class="pb-row"><span class="pb-rl">Dose</span>
                    ${DOSE_CHIPS.map(c => chip('qty', c.label, { v: c.value })).join('')}
                    <input type="text" class="pb-in" data-pb-input="qty" value="${esc(data.dose.qty)}" placeholder="outra" title="Quantidade (aceita fórmula, ex.: \${teto(peso)})">
                    <button type="button" class="pb-circle pb-sigma" data-pb-act="sigma" title="Calcular a dose por fórmula" style="width:26px;height:26px;border-radius:50%;border:1px solid #facc15;background:#fef9c3;color:#713f12;font-weight:700">Σ</button>
                </div>
                ${suggestHint('unit')}
                <div class="pb-row"><span class="pb-rl">Unidade</span>${grid(DOSE_UNITS.map(u => chip('unit', u.value, { v: u.value })))}</div>`;
        }
        if (t === 'route') {
            const customRoute = ROUTES.some(r => r.value === data.route) ? '' : data.route;
            return `${suggestHint('route')}<div class="pb-row"><span class="pb-rl">Via</span>${grid(ROUTES.map(r => chip('route', r.label, { v: r.value })))}</div>
                <div class="pb-row"><span class="pb-rl">Outra</span><input type="text" class="pb-in wide" data-pb-input="route" maxlength="${MAX_ROUTE_TEXT}" value="${esc(customRoute)}" placeholder="Escreva a via como deve sair no texto. Ex.: por gastrostomia"></div>`;
        }
        if (t === 'frequency') {
            return `<div class="pb-row"><span class="pb-rl">A cada</span>
                    ${FREQUENCY_CHIPS.map(h => chip('freq', h + 'h', { k: 'interval', v: h }, `De ${h} em ${h} horas`)).join('')}
                    <input type="text" class="pb-in" data-pb-input="freq" value="${esc(customFreqText())}" placeholder="outro" title="Horas (5), vezes ao dia (3x), a cada N dias (3d), vezes por semana (2x/sem), vezes ao mês (2x/mes) ou dias da semana (seg qua sex)">
                    ${chip('freq', 'Se necessário', { k: 'prn', v: '' })}${chip('freq', 'Dose única', { k: 'once', v: '' })}
                </div>
                <div class="pb-row"><span class="pb-rl">Vezes</span>
                    ${TIMES_CHIPS.map(n => chip('times', n + '×', { v: n }, n === 1 ? '1 vez' : `${n} vezes`)).join('')}
                    <input type="text" class="pb-in" style="width:52px" data-pb-input="times" inputmode="numeric" value="${esc(customTimesText())}" placeholder="outro" title="Outra quantidade de vezes (até 24 ao dia, 7 por semana, 31 ao mês)">
                    <span class="pb-hint" style="margin:0 2px">por</span>
                    ${TIMES_PERIODS.map(p => chip('tperiod', p.label, { v: p.value })).join('')}
                </div>
                <div class="pb-row"><span class="pb-rl">Ou</span>${SPACED_FREQUENCY_CHIPS.filter(c => c.kind === 'days').map(c => chip('freq', c.label, { k: c.kind, v: c.value })).join('')}
                    <span class="pb-hint" style="margin:0 2px">a cada</span>
                    <input type="text" class="pb-in" style="width:52px" data-pb-input="days" inputmode="numeric" value="${esc(customDaysText())}" placeholder="N" title="A cada quantos dias (2 a 60; 1 equivale a 1 vez ao dia)">
                    <span class="pb-hint">dias</span></div>
                <div class="pb-row"><span class="pb-rl">Dias</span>${WEEKDAYS.map(w => chip('wday', w.short, { v: w.n }, w.plural)).join('')}<span class="pb-hint">marque os dias da semana</span></div>`;
        }
        if (t === 'duration') {
            return `<div class="pb-row"><span class="pb-rl">Durante</span>
                    ${DURATION_CHIPS.map(d => chip('dur', d + ' dias', { k: 'dias', v: d })).join('')}
                    <input type="text" class="pb-in" data-pb-input="dur" value="${esc(customDurText())}" placeholder="outro" title="Dias (ex.: 21); 2s = semanas; 1m = meses">
                    ${chip('dur', 'Uso contínuo', { k: 'continuo', v: '' })}
                </div>`;
        }
        if (t === 'condition') {
            const custom = CONDITIONS.some(c => c.value === data.condition) ? '' : data.condition;
            return `<div class="pb-row"><span class="pb-rl">Se</span>${CONDITIONS.map(c => chip('cond', c.label, { v: c.value })).join('')}</div>
                <div class="pb-row"><span class="pb-rl">Outra</span><input type="text" class="pb-in wide" data-pb-input="cond" maxlength="80" value="${esc(custom)}" placeholder="Ex.: se crise de enxaqueca"></div>`;
        }
        if (t === 'timing') {
            const custom = TIMINGS.some(c => c.value === data.timing) ? '' : data.timing;
            return `<div class="pb-row"><span class="pb-rl">Quando</span>${TIMINGS.map(c => chip('timing', c.label, { v: c.value })).join('')}</div>
                <div class="pb-row"><span class="pb-rl">Outro</span><input type="text" class="pb-in wide" data-pb-input="timing" maxlength="80" value="${esc(custom)}" placeholder="Ex.: com bastante água"></div>`;
        }
        if (t === 'note') {
            const idx = Number(key.slice(5));
            return `<div class="pb-row"><span class="pb-rl">Texto</span><input type="text" class="pb-in wide" data-pb-input="note" maxlength="200" value="${esc(data.notes[idx] || '')}" placeholder="Ex.: não ingerir com leite  ou  + 10 mL de AD"></div>
                <div class="pb-row"><span class="pb-rl">Entra</span>
                    ${chip('nmode', 'Na posição do bloco', { v: 'inline' }, 'O texto aparece na frase exatamente onde o bloco está; se começar com + - / ( cola na parte anterior, senão entra depois de uma vírgula')}
                    ${chip('nmode', 'Frase separada no fim', { v: 'sentence' }, 'Vira uma frase própria depois da frase principal, não importa a posição do bloco')}</div>
                <div class="pb-hint">Arraste o bloco para mudar onde a observação aparece no texto. Dica: começar com + cola na parte anterior (ex.: "12,8 mL + 10 mL de AD").</div>`;
        }
        return '';
    }

    const tkChip = (value, label, title = '') =>
        `<button type="button" class="pb-tk pb-tk-${classifyToken(value)}" data-pb-act="tk-add" data-v="${esc(value)}"${title ? ` title="${esc(title)}"` : ''}>${esc(label)}</button>`;

    function tokenBuilderHtml() {
        if (!sigma.tokens) {
            // texto que não vira fichas: edição direta do texto
            return `<label class="pb-row" style="margin-bottom:4px"><span class="pb-rl">Fórmula</span>
                <input type="text" class="pb-in wide" data-pb-input="sp:formula" value="${esc(sigma.params.formula ?? '')}" placeholder="Ex.: se(anos<12, 5, 10)"></label>
                <div class="pb-hint">Esta fórmula tem partes que não viram chips; edite o texto.
                <button type="button" class="pb-chip" data-pb-act="tk-reset">Montar de novo com chips</button></div>`;
        }
        return `<div class="pb-pal-row"><span class="pb-rl">Fórmula</span>
                <div class="pb-tokens" data-pb-tokens data-pb-act="tk-end" data-empty="Clique nos chips abaixo para montar a conta" role="group" aria-label="Fórmula em chips"></div></div>
            <div class="pb-pal-row"><span class="pb-rl">Variáveis</span>${FORMULA_VARS.map(v => tkChip(v.value, v.label, v.title)).join('')}</div>
            <div class="pb-pal-row"><span class="pb-rl">Funções</span>${FORMULA_FUNCTIONS.map(f => tkChip(f.value, f.label + '(', f.title)).join('')}</div>
            <div class="pb-pal-row"><span class="pb-rl">Operadores</span>${FORMULA_OPERATORS.map(o => tkChip(o.value, o.label, o.title || '')).join('')}</div>
            <div class="pb-pal-row"><span class="pb-rl">Número</span>
                <input type="text" class="pb-in" data-pb-input="tk-num" inputmode="decimal" placeholder="ex.: 2,5" title="Digite o número e tecle Enter (ou clique em +)">
                <button type="button" class="pb-chip" data-pb-act="tk-num" title="Inserir o número">+</button>
                <button type="button" class="pb-chip" data-pb-act="tk-del" title="Apagar a ficha antes do cursor" aria-label="Apagar">⌫</button>
                <button type="button" class="pb-chip" data-pb-act="tk-clear" title="Limpar a fórmula">Limpar</button>
                <span class="pb-hint" data-pb-paren></span></div>`;
    }

    function sigmaBody() {
        const tpl = FORMULA_TEMPLATES.find(x => x.value === sigma.template) || FORMULA_TEMPLATES[0];
        const fields = sigma.template === 'livre' ? tokenBuilderHtml() : tpl.params.map(p => `<label class="pb-row" style="margin-bottom:4px"><span class="pb-rl" style="width:auto;min-width:150px">${esc(p.label)}${p.required ? '' : ' (opcional)'}</span>
            <input type="text" class="${p.text ? 'pb-in wide' : 'pb-in'}" data-pb-input="sp:${p.key}" value="${esc(sigma.params[p.key] ?? '')}" ${p.text ? 'placeholder="Ex.: se(anos<12, 5, 10)"' : 'inputmode="decimal"'}></label>`).join('');
        return `<div class="pb-row"><span class="pb-rl">Modelo</span>${FORMULA_TEMPLATES.map(x => chip('tpl', x.label, { v: x.value })).join('')}</div>
            ${fields}
            <div class="pb-out" data-pb-sigma-out aria-live="polite"></div>
            <div class="pb-row">
                <button type="button" class="pb-chip on" data-pb-act="sigma-apply">Aplicar fórmula</button>
                <button type="button" class="pb-chip" data-pb-act="sigma-back">Voltar</button>
                ${hasFormula(data.dose.qty) ? '<button type="button" class="pb-chip" data-pb-act="sigma-off">Remover fórmula</button>' : ''}
                <button type="button" class="pb-chip" data-pb-act="help">? Fórmulas</button>
            </div>
            <div class="pb-hint">O Σ só faz a conta com os números que você digitar e com o peso/idade do paciente; não recomenda dose. Confira sempre a dose máxima.</div>`;
    }

    function renderMenu() {
        if (!openKey || !blocks.includes(openKey)) { openKey = null; menuEl.hidden = true; menuEl.innerHTML = ''; return; }
        const t = typeOf(openKey);
        const i = blocks.indexOf(openKey);
        const canLeft = openKey !== 'dose' && i > minIndex(openKey);
        const canRight = openKey !== 'dose' && i < blocks.length - 1;
        menuEl.hidden = false;
        menuEl.innerHTML = `<div class="pb-mh"><span class="pb-mh-title">${esc(TYPES[t].label)}${view === 'sigma' ? ' · Σ fórmula' : ''}</span>
            <span class="pb-mh-tools">
                <button type="button" class="pb-chip" data-pb-act="left" ${canLeft ? '' : 'disabled style="opacity:.4"'} title="Mover para a esquerda" aria-label="Mover para a esquerda">◀</button>
                <button type="button" class="pb-chip" data-pb-act="right" ${canRight ? '' : 'disabled style="opacity:.4"'} title="Mover para a direita" aria-label="Mover para a direita">▶</button>
                <button type="button" class="pb-chip" data-pb-act="remove" title="Remover bloco" aria-label="Remover bloco">🗑</button>
                <button type="button" class="pb-chip" data-pb-act="close" title="Fechar" aria-label="Fechar menu">✕</button>
            </span></div>${view === 'sigma' && t === 'dose' ? sigmaBody() : menuBody(openKey)}`;
        syncMenu();
        if (view === 'sigma') { renderTokens(); updateSigmaOut(); }
    }

    function chipOn(el) {
        const { pbAct: a, k = '', v = '' } = el.dataset;
        switch (a) {
            case 'qty': return (data.dose.qty || '').trim() === v;
            case 'unit': return data.dose.unit === v;
            case 'route': return data.route === v;
            case 'freq': return !!data.frequency.kind && data.frequency.kind === k && (data.frequency.value || '') === v;
            case 'times': return data.frequency.kind === currentPeriod() && (data.frequency.value || '') === v;
            case 'tperiod': return ['daily', 'weekly', 'monthly'].includes(data.frequency.kind) ? data.frequency.kind === v : (periodChosen && currentPeriod() === v);
            case 'wday': return data.frequency.kind === 'weekdays' && (parseWeekdays(data.frequency.value) || []).includes(Number(v));
            case 'dur': return !!data.duration.unit && data.duration.unit === k && (data.duration.value || '') === v;
            case 'cond': return data.condition === v;
            case 'timing': return data.timing === v;
            case 'nmode': return (data.noteModes[Number(openKey?.slice(5))] || 'sentence') === v;
            case 'tpl': return sigma.template === v;
            default: return false;
        }
    }

    /** Destaca os botões coerentes com os valores guardados (sem refazer o menu, para não perder o foco ao digitar). */
    function syncMenu() {
        menuEl.querySelectorAll('.pb-chip[data-pb-act]').forEach((el) => {
            if (['qty', 'unit', 'route', 'freq', 'times', 'tperiod', 'wday', 'dur', 'cond', 'timing', 'nmode', 'tpl'].includes(el.dataset.pbAct)) {
                const on = chipOn(el);
                el.classList.toggle('on', on);
                el.setAttribute('aria-pressed', on ? 'true' : 'false');
                const a = el.dataset.pbAct;
                const sugg = !!suggestions && !el.dataset.sugg && ((a === 'route' && suggestions.routes.includes(el.dataset.v)) || (a === 'unit' && el.dataset.v === suggestions.unit));
                el.classList.toggle('pb-sugg', sugg);
                if (sugg) el.title = '★ Sugerido pelo medicamento escolhido';
            }
        });
    }

    /** Destaca na paleta os blocos que têm sugestão ainda não preenchida. */
    function syncPalette() {
        paletteEl.querySelector('[data-pb-add="route"]')?.classList.toggle('pb-has-sugg', !!suggestions?.routes?.length && !data.route);
        paletteEl.querySelector('[data-pb-add="dose"]')?.classList.toggle('pb-has-sugg', !!suggestions?.unit && !data.dose.unit);
    }

    /**
     * Sugestão de via/unidade vinda do medicamento escolhido ({ routes, unit, label }) ou null para limpar.
     * Só marca com ★ e oferece "Usar"; não preenche nada sozinha.
     */
    function setSuggestions(s) {
        suggestions = s && (s.routes?.length || s.unit) ? { routes: s.routes || [], unit: s.unit || '', label: s.label || '' } : null;
        renderMenu();
        syncPalette();
    }

    function openMenu(key, v = 'main') {
        openKey = key;
        view = v;
        if (v === 'sigma') initSigma();
        render();
        const first = menuEl.querySelector('input');
        if (first && v === 'sigma') first.focus();
    }

    // ── Σ (fórmula da dose) ─────────────────────────────────────────────────
    function initSigma() {
        const meta = data.dose.meta;
        if (meta?.template) sigma = { template: meta.template, params: { ...meta.params } };
        else if (hasFormula(data.dose.qty)) sigma = { template: 'livre', params: { formula: innerFormula(data.dose.qty) ?? '' } };
        else sigma = { template: FORMULA_TEMPLATES[0].value, params: {} };
        loadTokens();
    }

    // Fórmula livre em chips: `tokens` é a lista de fichas; `caret` é a posição onde a próxima ficha entra.
    // Se o texto não puder virar fichas (caractere estranho), `tokens` fica null e a tela mostra o texto.
    function loadTokens() {
        if (sigma.template !== 'livre') { sigma.tokens = null; return; }
        sigma.tokens = tokenizeFormula(sigma.params.formula ?? '');
        sigma.caret = sigma.tokens ? sigma.tokens.length : 0;
    }

    function tokensChanged() {
        sigma.params.formula = serializeTokens(sigma.tokens);
        renderTokens();
        updateSigmaOut();
    }

    function insertToken(t) {
        if (!sigma.tokens) return;
        sigma.tokens.splice(sigma.caret, 0, t);
        sigma.caret += 1;
        tokensChanged();
    }

    function deleteToken() {
        if (!sigma.tokens || sigma.caret <= 0) return;
        sigma.tokens.splice(sigma.caret - 1, 1);
        sigma.caret -= 1;
        tokensChanged();
    }

    function addTypedNumber() {
        const inp = menuEl.querySelector('[data-pb-input="tk-num"]');
        if (!inp) return;
        const n = numberToken(inp.value);
        inp.classList.toggle('bad', !!inp.value.trim() && !n);
        if (!n) { inp.focus(); return; }
        inp.value = '';
        insertToken(n);
        inp.focus();
    }

    function renderTokens() {
        const el = menuEl.querySelector('[data-pb-tokens]');
        if (!el || !sigma.tokens) return;
        const caret = '<span class="pb-caret" aria-hidden="true"></span>';
        el.innerHTML = sigma.tokens.map((t, i) =>
            `${i === sigma.caret ? caret : ''}<button type="button" class="pb-tk pb-tk-${classifyToken(t)}" data-pb-act="tk-at" data-i="${i}" title="Clique para colocar o cursor depois desta ficha">${esc(tokenLabel(t))}</button>`).join('')
            + (sigma.caret >= sigma.tokens.length ? caret : '');
        const open = openParens(sigma.tokens);
        const hint = menuEl.querySelector('[data-pb-paren]');
        if (hint) hint.textContent = open > 0 ? `Falta fechar ${open} parêntese${open > 1 ? 's' : ''} )` : open < 0 ? 'Há ) a mais' : '';
    }

    function sigmaFormula() {
        return buildFormula(sigma.template, sigma.params);
    }

    function updateSigmaOut() {
        const out = menuEl.querySelector('[data-pb-sigma-out]');
        if (!out) return;
        const errors = validateTemplateParams(sigma.template, sigma.params);
        const formula = sigmaFormula();
        const ctx = patientCtx();
        const lines = [];
        if (errors.length) {
            lines.push(`<span class="pb-warn">${esc(errors[0])}</span>`);
        } else {
            lines.push(`Fórmula: <code>${esc(formula)}</code>`);
            if (sigma.template === 'livre') {
                if (ctx.peso > 0 && options.previewFormula) {
                    const r = options.previewFormula(formula, { doses_dia: ctx.doses_dia });
                    lines.push(r.problems.length ? `<span class="pb-err">${esc(r.problems[0])}</span>` : `Resultado com ${fmt(ctx.peso)} kg: <b>${esc(r.text)}</b>`);
                } else if (!(ctx.peso > 0)) {
                    lines.push('<span class="pb-warn">Informe o peso do paciente para ver o resultado.</span>');
                }
            } else {
                const r = explainTemplate(sigma.template, sigma.params, ctx);
                if (r.missing.includes('peso')) lines.push('<span class="pb-warn">Informe o peso do paciente para ver o cálculo.</span>');
                else if (r.missing.includes('doses_dia')) lines.push('<span class="pb-warn">Escolha a frequência "a cada X horas" ou "X vezes ao dia" para dividir a dose diária.</span>');
                else if (r.memory) lines.push(`Cálculo: <b>${esc(r.memory)}</b>`);
            }
        }
        out.innerHTML = lines.join('<br>');
    }

    function applySigma() {
        const errors = validateTemplateParams(sigma.template, sigma.params);
        const formula = sigmaFormula();
        if (errors.length || !formula) { updateSigmaOut(); return; }
        data.dose.qty = formula;
        data.dose.meta = { template: sigma.template, params: { ...sigma.params } };
        const tpl = FORMULA_TEMPLATES.find(x => x.value === sigma.template);
        if (!data.dose.unit && tpl?.unit && DOSE_UNITS.some(u => u.value === tpl.unit)) data.dose.unit = tpl.unit;
        view = 'main';
        changed();
    }

    // ── geração automática do texto e do total ──────────────────────────────
    function setValue(el, value) {
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function autoGenerate() {
        const p = read();
        if (!p || validatePosology(p).length > 0) return;
        const text = composePosology(p);
        if (!text) return;

        const usage = usageEl();
        if (usage) {
            const current = usage.value.trim();
            if (!current || current === lastText) { setValue(usage, text); lastText = text; }
        }

        const sugg = suggestTotal(p);
        const qty = qtyEl(), unit = unitEl();
        if (sugg && qty && unit) {
            const composed = composeTotalString(sugg.qty, sugg.unit);
            const currentTotal = composeTotalString(qty.value.trim(), unit.value.trim());
            if ((!qty.value.trim() && !unit.value.trim()) || currentTotal === lastTotal) {
                setValue(qty, sugg.qty);
                unit.value = sugg.unit;
                lastTotal = composed;
            }
        }
    }

    function render() { renderBlocks(); renderMenu(); }

    function changed({ menu = true } = {}) {
        syncPalette();
        renderBlocks();
        if (menu) renderMenu(); else { syncMenu(); if (view === 'sigma') updateSigmaOut(); }
        autoGenerate();
    }

    /** Botão "Refazer texto": substitui o texto atual (pede confirmação se for diferente). */
    async function regenerate(confirmFn) {
        const p = read();
        if (!p) return { ok: false, message: 'Preencha ao menos a dose (quantidade e unidade).' };
        const errors = validatePosology(p);
        if (errors.length) return { ok: false, message: errors[0] };
        const text = composePosology(p);
        if (!text) return { ok: false, message: 'Preencha a dose (quantidade e unidade) para gerar o texto.' };

        const usage = usageEl();
        const current = (usage?.value || '').trim();
        if (current && current !== text && typeof confirmFn === 'function' && !(await confirmFn())) return { ok: false, message: '' };
        if (usage) { setValue(usage, text); lastText = text; }
        autoGenerate();
        return { ok: true, message: '' };
    }

    // ── cliques ─────────────────────────────────────────────────────────────
    function onAction(btn) {
        const a = btn.dataset.pbAct;
        const { k = '', v = '' } = btn.dataset;
        const on = chipOn(btn);
        switch (a) {
            case 'dose-quick':
                data.dose.qty = (data.dose.qty || '').trim() === v ? '' : v;
                data.dose.meta = null;
                break;
            case 'sigma': openMenu('dose', 'sigma'); return;
            case 'sigma-apply': applySigma(); return;
            case 'sigma-back': view = 'main'; renderMenu(); return;
            case 'sigma-off': data.dose.qty = ''; data.dose.meta = null; view = 'main'; break;
            case 'tpl': {
                // ao passar um modelo pronto para "Fórmula livre", a conta do modelo vira chips para ajustar
                const prev = sigma.template !== 'livre' && v === 'livre' ? sigmaFormula() : null;
                sigma = { template: v, params: sigma.template === v ? sigma.params : (prev ? { formula: innerFormula(prev) ?? '' } : {}) };
                loadTokens();
                renderMenu();
                return;
            }
            case 'tk-add': insertToken(v); return;
            case 'tk-del': deleteToken(); return;
            case 'tk-clear': if (sigma.tokens) { sigma.tokens = []; sigma.caret = 0; tokensChanged(); } return;
            case 'tk-at': sigma.caret = Number(btn.dataset.i) + 1; renderTokens(); return;
            case 'tk-end': if (sigma.tokens) { sigma.caret = sigma.tokens.length; renderTokens(); } return;
            case 'tk-num': addTypedNumber(); return;
            case 'tk-reset': sigma.params.formula = ''; loadTokens(); renderMenu(); return;
            case 'help': options.onHelp?.(); return;
            case 'qty': data.dose.qty = on ? '' : v; data.dose.meta = null; break;
            case 'unit': data.dose.unit = on ? '' : v; break;
            case 'route': data.route = on ? '' : v; break;
            case 'freq': resetPeriod(); data.frequency = on ? { kind: '', value: '' } : { kind: k, value: v }; break;
            case 'times': data.frequency = on ? { kind: '', value: '' } : { kind: currentPeriod(), value: v }; break;
            case 'tperiod': {
                timesPeriod = v;
                periodChosen = true;
                // se já há "N vezes", troca só o período (respeitando o limite: 7 por semana)
                if (['daily', 'weekly', 'monthly'].includes(data.frequency.kind)) {
                    const n = Math.min(Number(data.frequency.value) || 1, v === 'weekly' ? 7 : 31);
                    data.frequency = { kind: v, value: String(n) };
                }
                break;
            }
            case 'wday': {
                resetPeriod();
                const cur = data.frequency.kind === 'weekdays' ? (parseWeekdays(data.frequency.value) || []) : [];
                const day = Number(v);
                const next = cur.includes(day) ? cur.filter(d => d !== day) : [...cur, day].sort((x, y) => x - y);
                data.frequency = next.length ? { kind: 'weekdays', value: next.join(',') } : { kind: '', value: '' };
                break;
            }
            case 'dur': data.duration = on ? { unit: '', value: '' } : { unit: k, value: v }; break;
            case 'cond': data.condition = on ? '' : v; break;
            case 'timing': data.timing = on ? '' : v; break;
            case 'nmode': data.noteModes[Number(openKey.slice(5))] = v; break;
            case 'left': shiftBlock(openKey, -1); return;
            case 'right': shiftBlock(openKey, 1); return;
            case 'remove': removeBlock(openKey); return;
            case 'close': { const k2 = openKey; openKey = null; view = 'main'; render(); if (k2) focusBlock(k2); return; }
            default: return;
        }
        changed();
    }

    host.addEventListener('click', (e) => {
        if (readOnly) return;
        const act = e.target.closest('[data-pb-act]');
        if (act && host.contains(act)) { onAction(act); return; }
        const add = e.target.closest('[data-pb-add]');
        if (add) { addBlock(add.dataset.pbAdd); return; }
        const block = e.target.closest('[data-pb-key]');
        if (block) {
            const key = block.dataset.pbKey;
            if (openKey === key && view === 'main') { openKey = null; render(); focusBlock(key); }
            else openMenu(key);
        }
    });

    // clique fora da caixa fecha o menu
    root.addEventListener('click', (e) => {
        // (o caminho do evento é lido na hora do clique: o alvo pode já ter sido removido por um novo desenho)
        if (!openKey || e.composedPath().includes(host)) return;
        openKey = null; view = 'main'; render();
    });

    // ── digitação nas caixas "outro" ────────────────────────────────────────
    host.addEventListener('input', (e) => {
        const inp = e.target.closest('[data-pb-input]');
        if (!inp || readOnly) return;
        const kind = inp.dataset.pbInput;
        const text = inp.value;
        if (kind === 'tk-num') { inp.classList.remove('bad'); return; }
        if (kind === 'qty') {
            data.dose.qty = text;
            data.dose.meta = null;
        } else if (kind === 'route') {
            data.route = text.trim();
        } else if (kind === 'freq') {
            const parsed = parseFrequencyInput(text);
            resetPeriod();
            data.frequency = parsed ? { kind: parsed.kind, value: parsed.value } : { kind: '', value: '' };
            inp.classList.toggle('bad', !!text.trim() && !parsed);
        } else if (kind === 'times') {
            const n = /^\d{1,2}$/.test(text.trim()) ? Number(text.trim()) : 0;
            const period = currentPeriod();
            const max = { daily: 24, weekly: 7, monthly: 31 }[period];
            const ok = n >= 1 && n <= max;
            data.frequency = ok ? { kind: period, value: String(n) } : { kind: '', value: '' };
            inp.classList.toggle('bad', !!text.trim() && !ok);
        } else if (kind === 'days') {
            const n = /^\d{1,2}$/.test(text.trim()) ? Number(text.trim()) : 0;
            resetPeriod();
            const ok = n >= 1 && n <= 60;
            data.frequency = !ok ? { kind: '', value: '' } : n === 1 ? { kind: 'daily', value: '1' } : { kind: 'days', value: String(n) };
            inp.classList.toggle('bad', !!text.trim() && !ok);
        } else if (kind === 'dur') {
            const parsed = parseDurationInput(text);
            data.duration = parsed ? { unit: parsed.unit, value: parsed.value } : { unit: '', value: '' };
            inp.classList.toggle('bad', !!text.trim() && !parsed);
        } else if (kind === 'cond') {
            data.condition = text.trim();
        } else if (kind === 'timing') {
            data.timing = text.trim();
        } else if (kind === 'note') {
            data.notes[Number(openKey.slice(5))] = text;
        } else if (kind.startsWith('sp:')) {
            sigma.params[kind.slice(3)] = text;
            updateSigmaOut();
            return;
        }
        changed({ menu: false });
    });

    // ── teclado ─────────────────────────────────────────────────────────────
    host.addEventListener('keydown', (e) => {
        if (readOnly) return;
        const block = e.target.closest?.('[data-pb-key]');
        if (e.target.dataset?.pbInput === 'tk-num') {
            if (e.key === 'Enter') { e.preventDefault(); addTypedNumber(); return; }
            if (e.key === 'Backspace' && !e.target.value) { e.preventDefault(); deleteToken(); return; }
        }
        if (e.key === 'Escape' && openKey) {
            const k = openKey; openKey = null; view = 'main'; render(); focusBlock(k);
            e.stopPropagation();
            return;
        }
        if (!block || e.target !== block) return;
        const key = block.dataset.pbKey;
        if (e.key === 'ArrowLeft') { e.preventDefault(); shiftBlock(key, -1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); shiftBlock(key, 1); }
        else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeBlock(key); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMenu(key); focusBlock(key); }
    });

    // ── arrastar e soltar (paleta → caixa e reordenar) ──────────────────────
    function dropIndex(x, y) {
        const els = [...boxEl.querySelectorAll('[data-pb-key]')];
        for (let i = 0; i < els.length; i++) {
            const r = els[i].getBoundingClientRect();
            if (y < r.top || (y < r.bottom && x < r.left + r.width / 2)) return i;
        }
        return els.length;
    }

    function clearDropMarks() {
        boxEl.classList.remove('pb-drop-end');
        boxEl.querySelectorAll('.pb-drop-before').forEach(el => el.classList.remove('pb-drop-before'));
    }

    host.addEventListener('dragstart', (e) => {
        if (readOnly) { e.preventDefault(); return; }
        const pal = e.target.closest?.('[data-pb-add]');
        const block = e.target.closest?.('[data-pb-key]');
        if (pal) dragging = { from: 'palette', value: pal.dataset.pbAdd };
        else if (block) { dragging = { from: 'block', value: block.dataset.pbKey }; block.classList.add('pb-dragging'); }
        else return;
        e.dataTransfer.effectAllowed = 'copyMove';
        e.dataTransfer.setData('text/plain', `${dragging.from}:${dragging.value}`);
    });

    boxEl.addEventListener('dragover', (e) => {
        if (!dragging || readOnly) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = dragging.from === 'palette' ? 'copy' : 'move';
        clearDropMarks();
        const i = dropIndex(e.clientX, e.clientY);
        const els = boxEl.querySelectorAll('[data-pb-key]');
        if (i < els.length) els[i].classList.add('pb-drop-before'); else boxEl.classList.add('pb-drop-end');
    });

    boxEl.addEventListener('dragleave', (e) => { if (!boxEl.contains(e.relatedTarget)) clearDropMarks(); });

    boxEl.addEventListener('drop', (e) => {
        if (readOnly) return;
        e.preventDefault();
        const payload = dragging ?? (() => {
            const [from, ...rest] = String(e.dataTransfer.getData('text/plain')).split(':');
            return from === 'palette' || from === 'block' ? { from, value: rest.join(':') } : null;
        })();
        const index = dropIndex(e.clientX, e.clientY);
        clearDropMarks();
        dragging = null;
        if (!payload) return;
        if (payload.from === 'palette' && TYPES[payload.value]) addBlock(payload.value, index);
        else if (payload.from === 'block') moveBlock(payload.value, index);
    });

    host.addEventListener('dragend', () => {
        dragging = null;
        clearDropMarks();
        boxEl.querySelectorAll('.pb-dragging').forEach(el => el.classList.remove('pb-dragging'));
    });

    render();

    return { read, fill, clear, regenerate, setReadOnly, setSuggestions, resetAuto() { lastText = ''; lastTotal = ''; } };
}
