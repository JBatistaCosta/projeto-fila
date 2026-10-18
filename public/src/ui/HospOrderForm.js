// src/ui/HospOrderForm.js
// Formulário linear em caixas da prescrição hospitalar (medicamentos e hidratação).
//   Lógica 1: [Medicação][Quantidade][Diluente + volume][Via][Frequência][Velocidade/tempo][Observação]
//   Lógica 2: [Diluente + volume]{[Med 1][Qtd 1], [Med 2][Qtd 2], …}[Via][Frequência][Velocidade/tempo][Observação]
// A Lógica 2 começa ao clicar em "+ medicação". Cálculo e regras ficam em utils/hospOrder.js (testado).

import { escapeHtml as esc } from '../utils/escapeHtml.js';
import {
    QTY_MODES, QTY_UNITS, validateOrder, composeOrderText, orderToItemFields, looksLikeSolution, computeQuantity, maxDoseHint,
} from '../utils/hospOrder.js';

const VIAS = ['EV', 'IM', 'VO', 'SC', 'SL', 'Inalatória', 'Tópica', 'Retal', 'Nasal', 'Ocular', 'Sonda'];
const FREQS = ['Contínua', 'Dose Única', 'SOS', '4/4h', '6/6h', '8/8h', '12/12h', '24/24h'];
const DILUENTS = ['SF 0,9%', 'SG 5%', 'Soro glicofisiológico', 'Água para injetáveis', 'Água bidestilada', 'Água destilada', 'Lidocaína 1% sem vasoconstritor', 'Água potável'];

const emptyComp = () => ({ name: '', qty: { mode: 'total', value: '', unit: 'mg' }, meta: {} });
export const newOrder = () => ({
    kind: 'simple', components: [emptyComp()], med_is_solution: false,
    diluent: { name: '', volume_ml: '' }, via: '', frequency: '', speed: { mode: 'time', value: '', unit: 'min' }, observation: '', max_dose: null,
});

/** Item salvo → ordem editável (itens antigos viram Lógica 1, tentando ler a dose digitada). */
export function orderFromItem(item) {
    if (item?.order) return JSON.parse(JSON.stringify(item.order));
    const o = newOrder();
    o.components[0].name = item?.name || '';
    const m = String(item?.dose || '').match(/^\s*([\d.,]+)\s*([A-Za-zµ]+)?/);
    if (m) { o.components[0].qty.value = m[1]; if (m[2] && QTY_UNITS.includes(m[2])) o.components[0].qty.unit = m[2]; }
    o.diluent.name = item?.diluent || '';
    o.via = item?.via || '';
    o.frequency = item?.frequency || '';
    o.observation = item?.observation || '';
    return o;
}

const setPath = (obj, path, value) => {
    const keys = path.split('.');
    let cur = obj;
    keys.slice(0, -1).forEach((k) => { if (cur[k] == null) cur[k] = {}; cur = cur[k]; });
    cur[keys[keys.length - 1]] = value;
};

const inp = 'w-full text-sm border rounded-lg px-2.5 py-2 bg-white outline-none focus:ring-2 focus:ring-emerald-500/20';
const box = (cls, label, inner) => `<div class="rounded-lg border p-2 ${cls}"><div class="text-[9px] font-black uppercase tracking-wider opacity-70 mb-1">${label}</div>${inner}</div>`;

export class HospOrderForm {
    /**
     * @param {object} o
     * @param {HTMLElement} o.root
     * @param {object} o.order                 ordem inicial
     * @param {boolean} o.isEdit
     * @param {() => {weightKg:string, heightCm:string}} o.getPatient
     * @param {(inputEl:HTMLElement, resultsEl:HTMLElement, onPick:Function) => void} o.attachAutocomplete
     * @param {(result:{order:object, fields:object, meta:object}) => void} o.onSubmit
     * @param {() => void} o.onCancel
     */
    constructor(o) {
        Object.assign(this, o);
        this.order = o.order || newOrder();
    }

    render() {
        const { order } = this;
        const mix = order.components.length > 1;
        const comps = order.components.map((c, i) => this._compHtml(c, i, mix)).join('');
        const solAlone = !mix && order.med_is_solution;
        const dil = box('bg-sky-50 border-sky-200 text-sky-900', solAlone ? 'Diluente (opcional)' : 'Diluente *', `
            <div class="grid grid-cols-3 gap-2">
                <input class="${inp} col-span-2 border-sky-200" list="hosp-dil-list" data-k="diluent.name" value="${esc(order.diluent.name)}" placeholder="SF 0,9%, água p/ injetáveis…">
                <input class="${inp} border-sky-200" data-k="diluent.volume_ml" value="${esc(order.diluent.volume_ml)}" inputmode="decimal" placeholder="mL">
            </div>`);
        const sp = order.speed || {};
        const speedUnits = sp.mode === 'rate' ? ['mL/h', 'gotas/min', 'mL/min'] : ['min', 'h'];
        const max = order.max_dose || { value: '', unit: 'mg', per: 'dose' };
        this.root.innerHTML = `
        <div class="mt-3 bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
            <datalist id="hosp-dil-list">${DILUENTS.map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
            <datalist id="hosp-freq-list">${FREQS.map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
            ${mix ? dil : ''}
            <div class="${mix ? 'rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 space-y-2' : 'space-y-2'}">${mix ? '<div class="text-[9px] font-black uppercase tracking-wider text-emerald-700">Medicações na mistura</div>' : ''}${comps}
                <button type="button" data-act="add" class="text-[11px] font-bold text-emerald-700 hover:underline">+ medicação (mistura)</button>
            </div>
            ${mix ? '' : dil}
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                ${box('bg-teal-50 border-teal-200 text-teal-900', 'Via *', `<select class="${inp} border-teal-200" data-k="via"><option value="">—</option>${VIAS.map((v) => `<option ${order.via === v ? 'selected' : ''}>${v}</option>`).join('')}</select>`)}
                ${box('bg-amber-50 border-amber-200 text-amber-900', 'Frequência *', `<input class="${inp} border-amber-200" list="hosp-freq-list" data-k="frequency" value="${esc(order.frequency)}" placeholder="8/8h">`)}
                ${box('bg-violet-50 border-violet-200 text-violet-900', 'Velocidade / tempo', `<div class="grid grid-cols-3 gap-1">
                    <select class="${inp} border-violet-200 px-1" data-k="speed.mode" data-rerender="1"><option value="time" ${sp.mode !== 'rate' ? 'selected' : ''}>em</option><option value="rate" ${sp.mode === 'rate' ? 'selected' : ''}>a</option></select>
                    <input class="${inp} border-violet-200 px-1" data-k="speed.value" value="${esc(sp.value)}" inputmode="decimal">
                    <select class="${inp} border-violet-200 px-1" data-k="speed.unit">${speedUnits.map((u) => `<option ${sp.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></div>`)}
                ${box('bg-slate-100 border-slate-300 text-slate-700', 'Observação', `<input class="${inp} border-slate-300" data-k="observation" value="${esc(order.observation)}">`)}
            </div>
            ${mix ? '' : `<details class="text-[11px] text-slate-500"><summary class="cursor-pointer font-bold">Dose máxima (opcional)</summary>
                <div class="grid grid-cols-4 gap-2 mt-1">
                    <input class="${inp} border-slate-300" data-k="max_dose.value" value="${esc(max.value)}" inputmode="decimal" placeholder="valor">
                    <select class="${inp} border-slate-300" data-k="max_dose.unit">${QTY_UNITS.map((u) => `<option ${max.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select>
                    <select class="${inp} border-slate-300" data-k="max_dose.per"><option value="dose" ${max.per !== 'dia' ? 'selected' : ''}>por dose</option><option value="dia" ${max.per === 'dia' ? 'selected' : ''}>por dia</option></select>
                </div></details>`}
            <div id="hosp-order-msgs" class="text-[11px] space-y-0.5"></div>
            <div id="hosp-order-preview" class="text-xs font-semibold text-slate-700 bg-white border border-dashed border-slate-300 rounded-lg px-3 py-2 min-h-[2rem]"></div>
            <div class="flex gap-2 pt-1">
                <button type="button" data-act="cancel" class="flex-1 py-2.5 border border-slate-200 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100 transition">Cancelar</button>
                <button type="button" data-act="submit" class="flex-1 py-2.5 bg-emerald-500 text-white rounded-lg text-xs font-bold hover:bg-emerald-600 transition">✓ ${this.isEdit ? 'Atualizar' : 'Confirmar'}</button>
            </div>
        </div>`;
        this._bind();
        this._refresh(false);
    }

    _compHtml(c, i, mix) {
        const q = c.qty;
        const units = q.mode === 'ml_kg' ? ['mL'] : QTY_UNITS;
        const sol = !mix && i === 0
            ? `<label class="flex items-center gap-1 text-[10px] text-slate-500 mt-1"><input type="checkbox" data-k="med_is_solution" data-rerender="1" ${this.order.med_is_solution ? 'checked' : ''}> a solução é a própria medicação</label>` : '';
        return `
        <div class="grid grid-cols-12 gap-2 items-start" data-comp="${i}">
            <div class="col-span-12 sm:col-span-6 rounded-lg border p-2 bg-blue-50 border-blue-200 text-blue-900 relative">
                <div class="text-[9px] font-black uppercase tracking-wider opacity-70 mb-1">Medicação *</div>
                <input class="${inp} border-blue-200" data-k="components.${i}.name" data-name-input="${i}" value="${esc(c.name)}" autocomplete="off" placeholder="Digite o ativo ou a marca">
                <div data-results="${i}" class="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-64 overflow-y-auto hidden text-slate-700"></div>
                ${sol}
            </div>
            <div class="col-span-10 sm:col-span-5 rounded-lg border p-2 bg-indigo-50 border-indigo-200 text-indigo-900">
                <div class="text-[9px] font-black uppercase tracking-wider opacity-70 mb-1">Quantidade *</div>
                <div class="grid grid-cols-5 gap-1">
                    <select class="${inp} border-indigo-200 px-1 col-span-2" data-k="components.${i}.qty.mode" data-rerender="1">${Object.entries(QTY_MODES).map(([k, m]) => `<option value="${k}" ${q.mode === k ? 'selected' : ''}>${m.label}</option>`).join('')}</select>
                    <input class="${inp} border-indigo-200 px-1" data-k="components.${i}.qty.value" value="${esc(q.value)}" inputmode="decimal">
                    <select class="${inp} border-indigo-200 px-1 col-span-2" data-k="components.${i}.qty.unit">${units.map((u) => `<option ${q.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select>
                </div>
                <div class="text-[10px] mt-1 opacity-80" data-calc="${i}"></div>
            </div>
            <div class="col-span-2 sm:col-span-1 flex justify-end">
                ${mix ? `<button type="button" data-act="del" data-i="${i}" class="text-red-400 hover:text-red-600 text-lg leading-none" title="Tirar da mistura">&times;</button>` : ''}
            </div>
        </div>`;
    }

    _bind() {
        const root = this.root;
        root.querySelectorAll('[data-k]').forEach((el) => {
            const handler = () => {
                setPath(this.order, el.dataset.k, el.type === 'checkbox' ? el.checked : el.value);
                if (el.dataset.k.endsWith('qty.mode') && el.value === 'ml_kg') setPath(this.order, el.dataset.k.replace('mode', 'unit'), 'mL');
                if (el.dataset.k.startsWith('max_dose.') && !this.order.max_dose.per) this.order.max_dose.per = 'dose';
                if (el.dataset.k === 'speed.mode') this.order.speed.unit = el.value === 'rate' ? 'mL/h' : 'min';
                if (el.dataset.rerender) this.render(); else this._refresh(true);
            };
            el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input', handler);
        });
        root.querySelector('[data-act="add"]').onclick = () => { this.order.components.push(emptyComp()); this.order.kind = 'mix'; this.render(); };
        root.querySelectorAll('[data-act="del"]').forEach((b) => {
            b.onclick = () => {
                this.order.components.splice(Number(b.dataset.i), 1);
                this.order.kind = this.order.components.length > 1 ? 'mix' : 'simple';
                this.render();
            };
        });
        root.querySelector('[data-act="cancel"]').onclick = () => this.onCancel();
        root.querySelector('[data-act="submit"]').onclick = () => this._submit();
        root.querySelectorAll('[data-name-input]').forEach((input) => {
            const i = Number(input.dataset.nameInput);
            const results = root.querySelector(`[data-results="${i}"]`);
            this.attachAutocomplete(input, results, (pick) => {
                const c = this.order.components[i];
                c.name = pick.name;
                c.meta = { special: pick.special, highAlert: pick.highAlert, lista: pick.lista, justification: pick.justification || null };
                if (this.order.components.length === 1) this.order.med_is_solution = looksLikeSolution(pick.name) || this.order.med_is_solution;
                input.value = pick.name;
                this._refresh(true);
            });
        });
        setTimeout(() => root.querySelector('[data-name-input]')?.focus(), 50);
    }

    _patient() {
        const p = this.getPatient() || {};
        return { weightKg: p.weightKg, heightCm: p.heightCm, ageYears: p.ageYears ?? null };
    }

    _refresh() {
        const order = this.order;
        order.kind = order.components.length > 1 ? 'mix' : 'simple';
        const patient = this._patient();
        order.components.forEach((c, i) => {
            const el = this.root.querySelector(`[data-calc="${i}"]`);
            if (!el) return;
            const r = computeQuantity(c.qty, patient);
            const calc = r.ok ? (r.basis ? `= ${r.text} (${r.basis})` : '') : (c.qty.value ? r.error : '');
            const hint = maxDoseHint(c.name, order.via, patient.ageYears);
            el.textContent = [calc, hint].filter(Boolean).join(' · ');
        });
        const { errors, warnings } = validateOrder(order, patient);
        const msgs = this.root.querySelector('#hosp-order-msgs');
        const showErrors = this._triedSubmit ? errors : [];
        msgs.innerHTML = [...showErrors.map((m) => `<div class="text-red-600 font-semibold">⛔ ${esc(m)}</div>`), ...warnings.map((m) => `<div class="text-amber-700 font-semibold">⚠️ ${esc(m)}</div>`)].join('');
        this.root.querySelector('#hosp-order-preview').textContent = composeOrderText(order, patient) || 'A frase da prescrição aparece aqui.';
    }

    _submit() {
        this._triedSubmit = true;
        const patient = this._patient();
        const { errors } = validateOrder(this.order, patient);
        this._refresh();
        if (errors.length) return;
        const metas = this.order.components.map((c) => c.meta || {});
        this.onSubmit({
            order: this.order,
            fields: orderToItemFields(this.order, patient),
            meta: {
                special: metas.some((m) => m.special),
                highAlert: metas.some((m) => m.highAlert),
                lista: metas.map((m) => m.lista).find(Boolean) || null,
                justification: metas.map((m) => m.justification).find(Boolean) || null,
            },
        });
    }
}
