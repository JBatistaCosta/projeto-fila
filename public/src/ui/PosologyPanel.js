// src/ui/PosologyPanel.js
// Comportamento do painel "Posologia estruturada" da receita: botões de atalho, caixas "outro",
// leitura/preenchimento da estrutura e geração automática do texto da posologia e do total.
// Só mexe no DOM (sem Firebase), para poder ser testado no navegador.

import {
    normalizePosology, validatePosology, composePosology, suggestTotal,
    parseFrequencyInput, parseDurationInput, parseWeekdays,
} from '../utils/posology.js';
import { composeTotalString } from '../utils/prescUnits.js';

const ACTIVE = ['bg-blue-600', 'text-white', 'border-blue-600'];
const IDLE = ['bg-white', 'text-gray-700', 'border-gray-300', 'hover:bg-blue-50'];
const INVALID = 'border-red-400';

/**
 * Liga o painel. IDs usados (todos dentro de `root`, exceto o texto e o total, que ficam na tela da receita):
 *   painel:  #input-pos-dose-qty, #input-pos-dose-unit, #input-pos-route, #input-pos-freq-kind, #input-pos-freq-value,
 *            #input-pos-freq-custom, #input-pos-dur-value, #input-pos-dur-unit, #input-pos-dur-custom, #posology-structured
 *   receita: #input-med-usage (texto), #input-med-qty e #input-med-unit (total)
 *
 * @param {HTMLElement} root  elemento que contém o painel
 */
export function bindPosologyPanel(root) {
    const $ = (id) => root.querySelector('#' + id);
    const usageEl = () => root.querySelector('#input-med-usage');
    const qtyEl = () => root.querySelector('#input-med-qty');
    const unitEl = () => root.querySelector('#input-med-unit');

    // Último texto/total que o painel escreveu: só continua atualizando enquanto o campo ainda for esse valor
    let lastText = '';
    let lastTotal = '';

    const setClasses = (btn, on) => {
        btn.classList.remove(...(on ? IDLE : ACTIVE));
        btn.classList.add(...(on ? ACTIVE : IDLE));
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    };

    // ── leitura e preenchimento ─────────────────────────────────────────────
    function read() {
        return normalizePosology({
            dose:      { qty: $('input-pos-dose-qty')?.value, unit: $('input-pos-dose-unit')?.value },
            route:     $('input-pos-route')?.value,
            frequency: { kind: $('input-pos-freq-kind')?.value, value: $('input-pos-freq-value')?.value },
            duration:  { value: $('input-pos-dur-value')?.value, unit: $('input-pos-dur-unit')?.value },
        });
    }

    // ── matrizes de seleção (unidade e via) ─────────────────────────────────
    // `total`: unidade do campo Total da receita (fora do painel); os demais são do painel
    const PICKERS = { unit: 'input-pos-dose-unit', route: 'input-pos-route', total: 'input-med-unit' };

    function closeMatrices() {
        root.querySelectorAll('[data-pos-matrix]').forEach(m => { m.classList.add('hidden'); m.style.display = ''; });
        root.querySelectorAll('[data-pos-picker]').forEach(t => t.setAttribute('aria-expanded', 'false'));
    }

    function toggleMatrix(kind) {
        const matrix = root.querySelector(`[data-pos-matrix="${kind}"]`);
        const open = matrix?.classList.contains('hidden');
        closeMatrices();
        if (matrix && open) {
            matrix.classList.remove('hidden');
            matrix.style.display = 'grid';
            root.querySelector(`[data-pos-picker="${kind}"]`)?.setAttribute('aria-expanded', 'true');
        }
    }

    /** Atualiza o rótulo do botão e o destaque da opção marcada. */
    function refreshPickers() {
        for (const [kind, hiddenId] of Object.entries(PICKERS)) {
            const value = $(hiddenId)?.value || '';
            const trigger = root.querySelector(`[data-pos-picker="${kind}"]`);
            if (trigger) {
                const opt = value ? [...root.querySelectorAll(`[data-pos-option="${kind}"]`)].find(o => o.dataset.value === value) : null;
                trigger.querySelector('[data-pos-picker-label]').textContent = opt ? opt.textContent : trigger.dataset.placeholder;
                setClasses(trigger, !!value);
            }
            root.querySelectorAll(`[data-pos-option="${kind}"]`).forEach(o => setClasses(o, !!value && o.dataset.value === value));
        }
    }

    /** Deixa botões e caixas "outro" coerentes com os valores guardados. */
    function refreshChips({ syncCustom = false } = {}) {
        refreshPickers();
        const doseQty = ($('input-pos-dose-qty')?.value || '').trim();
        const fKind = $('input-pos-freq-kind')?.value || '';
        const fVal = $('input-pos-freq-value')?.value || '';
        const dUnit = $('input-pos-dur-unit')?.value || '';
        const dVal = $('input-pos-dur-value')?.value || '';

        let freqOnChip = false;
        let durOnChip = false;

        root.querySelectorAll('[data-pos-chip]').forEach(btn => {
            const g = btn.dataset.posChip;
            let on = false;
            if (g === 'dose') on = doseQty === btn.dataset.value;
            if (g === 'freq') on = !!fKind && btn.dataset.kind === fKind && (btn.dataset.value || '') === fVal;
            if (g === 'wday') on = fKind === 'weekdays' && (parseWeekdays(fVal) || []).includes(Number(btn.dataset.day));
            if (g === 'dur') on = !!dUnit && btn.dataset.unit === dUnit && (btn.dataset.value || '') === dVal;
            if (g === 'freq' && on) freqOnChip = true;
            if (g === 'dur' && on) durOnChip = true;
            setClasses(btn, on);
        });

        if (syncCustom) {
            const fc = $('input-pos-freq-custom');
            if (fc) fc.value = !fKind || freqOnChip || ['prn', 'once', 'weekdays'].includes(fKind) ? '' : ({ daily: `${fVal}x`, days: `${fVal}d`, weekly: `${fVal}x/sem` }[fKind] ?? fVal);
            const dc = $('input-pos-dur-custom');
            if (dc) dc.value = !dUnit || durOnChip || dUnit === 'continuo' ? '' : `${dVal}${dUnit === 'semanas' ? 's' : dUnit === 'meses' ? 'm' : ''}`;
            fc?.classList.remove(INVALID);
            dc?.classList.remove(INVALID);
        }
    }

    function fill(p, { syncedText = '' } = {}) {
        const set = (id, v) => { const el = $(id); if (el) el.value = v ?? ''; };
        set('input-pos-dose-qty',   p?.dose?.qty);
        set('input-pos-dose-unit',  p?.dose?.unit);
        set('input-pos-route',      p?.route);
        set('input-pos-freq-kind',  p?.frequency?.kind);
        set('input-pos-freq-value', p?.frequency?.value);
        set('input-pos-dur-value',  p?.duration?.value);
        set('input-pos-dur-unit',   p?.duration?.unit);
        closeMatrices();
        refreshChips({ syncCustom: true });
        const box = $('posology-structured');
        if (box && p) box.open = true;
        // Item que veio em sincronia: continua acompanhando o texto
        lastText = syncedText || '';
        lastTotal = '';
    }

    function clear() { fill(null); }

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

    function changed() {
        refreshChips();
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

    // ── eventos ─────────────────────────────────────────────────────────────
    root.addEventListener('click', (e) => {
        const trigger = e.target.closest('[data-pos-picker]');
        if (trigger && root.contains(trigger)) {
            if (!trigger.disabled) toggleMatrix(trigger.dataset.posPicker);
            return;
        }
        const option = e.target.closest('[data-pos-option]');
        if (option && root.contains(option)) {
            const hidden = $(PICKERS[option.dataset.posOption]);
            if (hidden) hidden.value = hidden.value === option.dataset.value ? '' : option.dataset.value;
            closeMatrices();
            if (option.dataset.posOption === 'total') refreshPickers(); else changed();
            return;
        }
        // clique em qualquer outro lugar do modal fecha a matriz aberta
        if (!e.target.closest('[data-pos-matrix]')) closeMatrices();

        const btn = e.target.closest('[data-pos-chip]');
        if (!btn || !root.contains(btn) || btn.disabled) return;
        const g = btn.dataset.posChip;

        if (g === 'dose') {
            const el = $('input-pos-dose-qty');
            el.value = el.value.trim() === btn.dataset.value ? '' : btn.dataset.value;
        } else if (g === 'freq') {
            const same = $('input-pos-freq-kind').value === btn.dataset.kind && $('input-pos-freq-value').value === (btn.dataset.value || '');
            $('input-pos-freq-kind').value = same ? '' : btn.dataset.kind;
            $('input-pos-freq-value').value = same ? '' : (btn.dataset.value || '');
            const fc = $('input-pos-freq-custom'); if (fc) { fc.value = ''; fc.classList.remove(INVALID); }
        } else if (g === 'wday') {
            // Dias da semana: seleção múltipla; ao marcar o primeiro, substitui qualquer outra frequência
            const kindEl = $('input-pos-freq-kind'), valEl = $('input-pos-freq-value');
            const current = kindEl.value === 'weekdays' ? (parseWeekdays(valEl.value) || []) : [];
            const day = Number(btn.dataset.day);
            const next = current.includes(day) ? current.filter(d => d !== day) : [...current, day].sort((a, b) => a - b);
            kindEl.value = next.length ? 'weekdays' : '';
            valEl.value = next.join(',');
            const fc = $('input-pos-freq-custom'); if (fc) { fc.value = ''; fc.classList.remove(INVALID); }
        } else if (g === 'dur') {
            const same = $('input-pos-dur-unit').value === btn.dataset.unit && $('input-pos-dur-value').value === (btn.dataset.value || '');
            $('input-pos-dur-unit').value = same ? '' : btn.dataset.unit;
            $('input-pos-dur-value').value = same ? '' : (btn.dataset.value || '');
            const dc = $('input-pos-dur-custom'); if (dc) { dc.value = ''; dc.classList.remove(INVALID); }
        }
        changed();
    });

    $('input-pos-freq-custom')?.addEventListener('input', (e) => {
        const text = e.target.value;
        const parsed = parseFrequencyInput(text);
        $('input-pos-freq-kind').value = parsed ? parsed.kind : '';
        $('input-pos-freq-value').value = parsed ? parsed.value : '';
        e.target.classList.toggle(INVALID, !!text.trim() && !parsed);
        changed();
    });

    $('input-pos-dur-custom')?.addEventListener('input', (e) => {
        const text = e.target.value;
        const parsed = parseDurationInput(text);
        $('input-pos-dur-unit').value = parsed ? parsed.unit : '';
        $('input-pos-dur-value').value = parsed ? parsed.value : '';
        e.target.classList.toggle(INVALID, !!text.trim() && !parsed);
        changed();
    });

    $('input-pos-dose-qty')?.addEventListener('input', changed);

    root.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMatrices(); });

    // O modal grava `#input-med-unit.value` direto (sugestão de unidade, editar item, limpar...): o rótulo do botão acompanha
    const totalHidden = $('input-med-unit');
    if (totalHidden && !Object.getOwnPropertyDescriptor(totalHidden, 'value')) {
        const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        Object.defineProperty(totalHidden, 'value', {
            configurable: true,
            get() { return native.get.call(this); },
            set(v) { native.set.call(this, v); refreshPickers(); },
        });
    }

    refreshChips({ syncCustom: true });

    return { read, fill, clear, regenerate, resetAuto() { lastText = ''; lastTotal = ''; } };
}
