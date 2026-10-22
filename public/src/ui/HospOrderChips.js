// src/ui/HospOrderChips.js
// Prescrição hospitalar em chips: um chip por termo, na ordem
//   [Medicamento (concentração e forma)] [Quantidade + diluição/rediluição] [Via] [Padrão de tomada] [Observação]
// Edita a MESMA ordem do formulário em caixas (HospOrderForm), então dá para alternar sem perder nada.
// Cálculo, regras e frase final ficam em utils/hospOrder.js (testado). Mistura (2+ medicações): botão "+ medicação".

import { escapeHtml as esc } from '../utils/escapeHtml.js';
import {
    QTY_MODES, QTY_UNITS, validateOrder, composeOrderText, orderToItemFields, looksLikeSolution, computeQuantity, maxDoseHint,
    num, intervalLabel, timesPerDayLabel, suggestClockTimes, normalizeClock, frequencyWithTimes,
} from '../utils/hospOrder.js';
import { newOrder } from './HospOrderForm.js';

const VIAS = ['EV', 'IM', 'VO', 'SC', 'SL', 'Inalatória', 'Tópica', 'Retal', 'Nasal', 'Ocular', 'Sonda'];
const INTERVALOS = [4, 6, 8, 12, 24];
const VEZES = [1, 2, 3, 4];
const OUTROS = ['Contínua', 'Dose Única', 'SOS'];
const DILUENTS = ['SF 0,9%', 'SG 5%', 'Soro glicofisiológico', 'Água para injetáveis', 'Água bidestilada', 'Água destilada', 'Lidocaína 1% sem vasoconstritor', 'Água potável'];
const REDILUENTES = ['Água para injetáveis', 'Água bidestilada', 'SF 0,9%', 'SG 5%'];

const COR = {
    med: ['#dbeafe', '#93c5fd', '#1e3a8a'], qty: ['#e0e7ff', '#a5b4fc', '#312e81'], dil: ['#e0f2fe', '#7dd3fc', '#075985'],
    via: ['#ccfbf1', '#5eead4', '#115e59'], freq: ['#fef3c7', '#fcd34d', '#78350f'], speed: ['#ede9fe', '#c4b5fd', '#4c1d95'],
    obs: ['#f1f5f9', '#cbd5e1', '#334155'], max: ['#fce7f3', '#f9a8d4', '#831843'],
};
const STYLE_ID = 'hoc-styles';
const STYLES = `
.hoc{margin-top:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:10px;font-size:12px}
.hoc-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.hoc-chip{display:inline-flex;flex-direction:column;align-items:flex-start;gap:1px;padding:5px 11px;border-radius:10px;border:1px solid var(--bd);background:var(--bg);color:var(--fg);cursor:pointer;text-align:left;max-width:100%}
.hoc-chip:hover{filter:brightness(.97)}
.hoc-chip.open{outline:2px solid var(--fg);outline-offset:1px}
.hoc-chip.empty{border-style:dashed}
.hoc-chip.empty .hoc-val{opacity:.55;font-weight:500}
.hoc-chip.bad{border-color:#f87171;box-shadow:0 0 0 1px #f87171}
.hoc-tag{font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;opacity:.7}
.hoc-val{font-weight:700;font-size:12px;word-break:break-word}
.hoc-x{border:0;background:none;color:#ef4444;font-size:16px;line-height:1;cursor:pointer;padding:0 2px}
.hoc-add{border:1px dashed #94a3b8;background:#fff;color:#475569;border-radius:10px;padding:5px 10px;font-weight:700;font-size:11px;cursor:pointer}
.hoc-panel{margin-top:8px;padding:10px;border:1px solid #e2e8f0;border-radius:8px;background:#fff;position:relative}
.hoc-panel h4{margin:0 0 6px;font-size:11px;font-weight:800;color:#334155;text-transform:uppercase;letter-spacing:.04em}
.hoc-line{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin-bottom:6px}
.hoc-lb{min-width:74px;font-weight:700;color:#64748b}
.hoc-opt{padding:3px 9px;border:1px solid #d1d5db;border-radius:6px;background:#fff;color:#374151;font-weight:700;font-size:12px;cursor:pointer}
.hoc-opt.on{background:#2563eb;border-color:#2563eb;color:#fff}
.hoc-opt:hover:not(.on){background:#eff6ff}
.hoc-in{border:1px solid #cbd5e1;border-radius:6px;padding:4px 7px;font-size:12px;background:#fff;min-width:0}
.hoc-in.w{width:100%}
.hoc-in.s{width:78px}
.hoc-calc{font-size:11px;color:#475569;margin-top:2px}
.hoc-sub{margin-top:8px;padding-top:8px;border-top:1px dashed #e2e8f0}
.hoc-results{position:absolute;left:10px;right:10px;z-index:50;margin-top:2px;background:#fff;border:1px solid #e2e8f0;border-radius:8px;box-shadow:0 8px 20px rgba(0,0,0,.15);max-height:260px;overflow-y:auto}
.hoc-results.hidden{display:none}
.hoc-msgs{margin-top:8px;font-size:11px}
.hoc-prev{margin-top:8px;font-size:12px;font-weight:600;color:#334155;background:#fff;border:1px dashed #cbd5e1;border-radius:8px;padding:8px 10px;min-height:2rem}
.hoc-btns{display:flex;gap:8px;margin-top:8px}
.hoc-btns button{flex:1;padding:9px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid #e2e8f0;background:#fff;color:#64748b}
.hoc-btns button.ok{background:#10b981;border-color:#10b981;color:#fff}
`;
function ensureStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = STYLES;
    document.head.appendChild(s);
}

const setPath = (obj, path, value) => {
    const keys = path.split('.');
    let cur = obj;
    keys.slice(0, -1).forEach((k) => { if (cur[k] == null) cur[k] = {}; cur = cur[k]; });
    cur[keys[keys.length - 1]] = value;
};
const emptyComp = () => ({ name: '', qty: { mode: 'total', value: '', unit: 'mg' }, meta: {} });
const style = (k) => `--bg:${COR[k][0]};--bd:${COR[k][1]};--fg:${COR[k][2]}`;

export class HospOrderChips {
    /** Mesmos parâmetros do HospOrderForm (root, order, isEdit, getPatient, attachAutocomplete, onSubmit, onCancel). */
    constructor(o) {
        Object.assign(this, o);
        this.order = o.order || newOrder();
        this.open = null;           // chip aberto: 'med:0', 'qty:0', 'dil', 'via', 'freq', 'speed', 'obs', 'max'
        this._triedSubmit = false;
    }

    get mix() { return this.order.components.length > 1; }

    render() {
        ensureStyles();
        const { order } = this;
        const comps = order.components.map((c, i) => `${this._chip(`med:${i}`, 'med', 'Medicamento')}${this._chip(`qty:${i}`, 'qty', 'Quantidade')}${this.mix ? `<button type="button" class="hoc-x" data-act="del" data-i="${i}" title="Tirar da mistura">&times;</button>` : ''}`).join('');
        this.root.innerHTML = `
        <div class="hoc">
            <div class="hoc-row" data-role="chips">
                ${comps}
                ${this.mix ? this._chip('dil', 'dil', 'Diluente') : ''}
                ${this._chip('via', 'via', 'Via')}
                ${this._chip('freq', 'freq', 'Padrão de tomada')}
                ${this._chip('speed', 'speed', 'Velocidade (opcional)')}
                ${this._chip('obs', 'obs', 'Observação')}
                ${this.mix ? '' : this._chip('max', 'max', 'Dose máxima (opcional)')}
                <button type="button" class="hoc-add" data-act="add">+ medicação (mistura)</button>
            </div>
            <div data-role="panel"></div>
            <div class="hoc-msgs" data-role="msgs"></div>
            <div class="hoc-prev" data-role="preview"></div>
            <div class="hoc-btns">
                <button type="button" data-act="cancel">Cancelar</button>
                <button type="button" class="ok" data-act="submit">✓ ${this.isEdit ? 'Atualizar' : 'Confirmar'}</button>
            </div>
        </div>`;
        this._bindChips();
        this._renderPanel();
        this._refresh();
    }

    _chip(key, kind, tag) {
        return `<button type="button" class="hoc-chip empty" style="${style(kind)}" data-chip="${key}"><span class="hoc-tag">${tag}</span><span class="hoc-val" data-val="${key}"></span></button>`;
    }

    _bindChips() {
        const root = this.root;
        root.querySelectorAll('[data-chip]').forEach((b) => {
            b.onclick = () => { this.open = this.open === b.dataset.chip ? null : b.dataset.chip; this._renderPanel(); this._refresh(); };
        });
        root.querySelector('[data-act="add"]').onclick = () => {
            this.order.components.push(emptyComp());
            this.order.kind = 'mix';
            this.open = `med:${this.order.components.length - 1}`;
            this.render();
        };
        root.querySelectorAll('[data-act="del"]').forEach((b) => {
            b.onclick = () => {
                this.order.components.splice(Number(b.dataset.i), 1);
                this.order.kind = this.order.components.length > 1 ? 'mix' : 'simple';
                this.open = null;
                this.render();
            };
        });
        root.querySelector('[data-act="cancel"]').onclick = () => this.onCancel();
        root.querySelector('[data-act="submit"]').onclick = () => this._submit();
    }

    // ── Painéis (um por vez, abaixo da fileira de chips) ──────────────────
    _renderPanel() {
        const host = this.root.querySelector('[data-role="panel"]');
        const key = this.open;
        if (!key) { host.innerHTML = ''; return; }
        const [kind, idx] = key.split(':');
        const i = Number(idx);
        const html = { med: () => this._panelMed(i), qty: () => this._panelQty(i), dil: () => this._panelDil(), via: () => this._panelVia(), freq: () => this._panelFreq(), speed: () => this._panelSpeed(), obs: () => this._panelObs(), max: () => this._panelMax() }[kind]();
        host.innerHTML = `<div class="hoc-panel">${html}</div>`;
        this._bindPanel(host);
    }

    _panelMed(i) {
        const c = this.order.components[i];
        const sol = !this.mix ? `<label style="display:flex;gap:5px;align-items:center;margin-top:6px;color:#64748b;font-size:11px"><input type="checkbox" data-k="med_is_solution" ${this.order.med_is_solution ? 'checked' : ''}> a solução é a própria medicação (diluente opcional)</label>` : '';
        return `<h4>Medicamento (com concentração e forma)</h4>
            <input class="hoc-in w" data-k="components.${i}.name" data-name-input="${i}" value="${esc(c.name)}" autocomplete="off" placeholder="Digite o ativo ou a marca e escolha a apresentação">
            <div class="hoc-results hidden" data-results="${i}"></div>${sol}`;
    }

    _panelQty(i) {
        const c = this.order.components[i];
        const q = c.qty;
        const units = q.mode === 'ml_kg' ? ['mL'] : QTY_UNITS;
        const dilBlock = this.mix || i !== 0 ? '' : `
            <div class="hoc-sub"><h4>Diluição</h4>${this._dilFields()}</div>
            <div class="hoc-sub"><h4>Rediluição (opcional)</h4>
                <div class="hoc-calc" style="margin:0 0 4px">Primeiro preparo, antes de diluir na bolsa. Ex.: reconstituir o pó em 10 mL de água e usar 5 mL.</div>
                <div class="hoc-line"><span class="hoc-lb">Reconstituir em</span>
                    <input class="hoc-in" list="hoc-redil" data-k="prediluicao.name" value="${esc(this.order.prediluicao?.name || '')}" placeholder="líquido">
                    <input class="hoc-in s" data-k="prediluicao.volume_ml" value="${esc(this.order.prediluicao?.volume_ml || '')}" inputmode="decimal" placeholder="mL"></div>
                <div class="hoc-line"><span class="hoc-lb">Usar</span>
                    <input class="hoc-in s" data-k="prediluicao.take_ml" value="${esc(this.order.prediluicao?.take_ml || '')}" inputmode="decimal" placeholder="mL"> <span class="hoc-calc">(em branco = usar tudo)</span></div>
                <datalist id="hoc-redil">${REDILUENTES.map((d) => `<option value="${esc(d)}">`).join('')}</datalist></div>`;
        return `<h4>Quantidade${this.mix ? ` de ${esc(c.name || 'medicação')}` : ''}</h4>
            <div class="hoc-line">
                <select class="hoc-in" data-k="components.${i}.qty.mode" data-rerender="1">${Object.entries(QTY_MODES).map(([k, m]) => `<option value="${k}" ${q.mode === k ? 'selected' : ''}>${m.label}</option>`).join('')}</select>
                <input class="hoc-in s" data-k="components.${i}.qty.value" value="${esc(q.value)}" inputmode="decimal" placeholder="valor">
                <select class="hoc-in" data-k="components.${i}.qty.unit">${units.map((u) => `<option ${q.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select>
            </div><div class="hoc-calc" data-calc="${i}"></div>${dilBlock}`;
    }

    _dilFields() {
        const solAlone = !this.mix && this.order.med_is_solution;
        return `<div class="hoc-line">
                <input class="hoc-in" list="hoc-dil" data-k="diluent.name" value="${esc(this.order.diluent.name)}" placeholder="${solAlone ? 'diluente (opcional)' : 'SF 0,9%, água p/ injetáveis…'}">
                <input class="hoc-in s" data-k="diluent.volume_ml" value="${esc(this.order.diluent.volume_ml)}" inputmode="decimal" placeholder="mL"></div>
            <datalist id="hoc-dil">${DILUENTS.map((d) => `<option value="${esc(d)}">`).join('')}</datalist>`;
    }

    _panelDil() { return `<h4>Diluente da mistura *</h4>${this._dilFields()}`; }

    _panelVia() {
        return `<h4>Via de administração</h4><div class="hoc-line">${VIAS.map((v) => `<button type="button" class="hoc-opt ${this.order.via === v ? 'on' : ''}" data-pick="via" data-v="${esc(v)}">${v}</button>`).join('')}</div>`;
    }

    _panelFreq() {
        const f = this.order.frequency;
        const on = (v) => (f === v ? 'on' : '');
        const hs = (this.order.horarios || []).join(', ');
        return `<h4>Padrão de tomada</h4>
            <div class="hoc-line"><span class="hoc-lb">A cada</span>${INTERVALOS.map((h) => `<button type="button" class="hoc-opt ${on(intervalLabel(h))}" data-pick="freq" data-v="${intervalLabel(h)}">${h} h</button>`).join('')}</div>
            <div class="hoc-line"><span class="hoc-lb">Vezes ao dia</span>${VEZES.map((n) => `<button type="button" class="hoc-opt ${on(timesPerDayLabel(n))}" data-pick="freq" data-v="${timesPerDayLabel(n)}">${n}x</button>`).join('')}</div>
            <div class="hoc-line"><span class="hoc-lb">Outro</span>${OUTROS.map((o) => `<button type="button" class="hoc-opt ${on(o)}" data-pick="freq" data-v="${esc(o)}">${o}</button>`).join('')}</div>
            <div class="hoc-line"><span class="hoc-lb">Horários</span>
                <input class="hoc-in" style="flex:1;min-width:160px" data-horarios value="${esc(hs)}" placeholder="08:00, 16:00, 00:00 (opcional)">
                <button type="button" class="hoc-opt" data-act="sugerir">Sugerir</button>
                <button type="button" class="hoc-opt" data-act="limpar-h">Limpar</button></div>`;
    }

    _panelSpeed() {
        const sp = this.order.speed || {};
        const units = sp.mode === 'rate' ? ['mL/h', 'gotas/min', 'mL/min'] : ['min', 'h'];
        return `<h4>Velocidade / tempo de infusão</h4><div class="hoc-line">
            <select class="hoc-in" data-k="speed.mode" data-rerender="1"><option value="time" ${sp.mode !== 'rate' ? 'selected' : ''}>em (tempo)</option><option value="rate" ${sp.mode === 'rate' ? 'selected' : ''}>a (velocidade)</option></select>
            <input class="hoc-in s" data-k="speed.value" value="${esc(sp.value)}" inputmode="decimal">
            <select class="hoc-in" data-k="speed.unit">${units.map((u) => `<option ${sp.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></div>`;
    }

    _panelObs() {
        return `<h4>Observação</h4><input class="hoc-in w" data-k="observation" value="${esc(this.order.observation)}" placeholder="ex.: proteger da luz, administrar lentamente">`;
    }

    _panelMax() {
        const max = this.order.max_dose || { value: '', unit: 'mg', per: 'dose' };
        return `<h4>Dose máxima (aviso, não bloqueia)</h4><div class="hoc-line">
            <input class="hoc-in s" data-k="max_dose.value" value="${esc(max.value)}" inputmode="decimal" placeholder="valor">
            <select class="hoc-in" data-k="max_dose.unit">${QTY_UNITS.map((u) => `<option ${max.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select>
            <select class="hoc-in" data-k="max_dose.per"><option value="dose" ${max.per !== 'dia' ? 'selected' : ''}>por dose</option><option value="dia" ${max.per === 'dia' ? 'selected' : ''}>por dia</option></select></div>`;
    }

    _bindPanel(host) {
        host.querySelectorAll('[data-k]').forEach((el) => {
            const handler = () => {
                setPath(this.order, el.dataset.k, el.type === 'checkbox' ? el.checked : el.value);
                if (el.dataset.k.endsWith('qty.mode') && el.value === 'ml_kg') setPath(this.order, el.dataset.k.replace('mode', 'unit'), 'mL');
                if (el.dataset.k.startsWith('max_dose.') && !this.order.max_dose.per) this.order.max_dose.per = 'dose';
                if (el.dataset.k === 'speed.mode') this.order.speed.unit = el.value === 'rate' ? 'mL/h' : 'min';
                if (el.dataset.rerender) { this._renderPanel(); }
                this._refresh();
            };
            el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input', handler);
        });
        host.querySelectorAll('[data-pick]').forEach((b) => {
            b.onclick = () => {
                if (b.dataset.pick === 'via') this.order.via = b.dataset.v;
                if (b.dataset.pick === 'freq') {
                    this.order.frequency = b.dataset.v;
                    if (this.order.horarios?.length && suggestClockTimes(b.dataset.v).length === 0) this.order.horarios = [];
                }
                this._renderPanel();
                this._refresh();
            };
        });
        const hin = host.querySelector('[data-horarios]');
        if (hin) {
            const ler = () => {
                const partes = hin.value.split(/[,;\s]+/).filter(Boolean);
                this.order.horarios = partes.map((p) => normalizeClock(p) || p);
                this._refresh();
            };
            hin.addEventListener('input', ler);
            hin.addEventListener('blur', () => { hin.value = (this.order.horarios || []).join(', '); });
        }
        host.querySelector('[data-act="sugerir"]')?.addEventListener('click', () => {
            const sug = suggestClockTimes(this.order.frequency);
            if (!sug.length) { this.order.horarios = []; } else { this.order.horarios = sug; }
            this._renderPanel();
            this._refresh();
        });
        host.querySelector('[data-act="limpar-h"]')?.addEventListener('click', () => { this.order.horarios = []; this._renderPanel(); this._refresh(); });
        host.querySelectorAll('[data-name-input]').forEach((input) => {
            const i = Number(input.dataset.nameInput);
            const results = host.querySelector(`[data-results="${i}"]`);
            this.attachAutocomplete(input, results, (pick) => {
                const c = this.order.components[i];
                c.name = pick.name;
                c.meta = { special: pick.special, highAlert: pick.highAlert, lista: pick.lista, justification: pick.justification || null };
                if (this.order.components.length === 1) this.order.med_is_solution = looksLikeSolution(pick.name) || this.order.med_is_solution;
                input.value = pick.name;
                this._refresh();
            });
            setTimeout(() => input.focus(), 30);
        });
    }

    // ── Texto dos chips, avisos e frase final ──────────────────────────────
    _patient() {
        const p = this.getPatient() || {};
        return { weightKg: p.weightKg, heightCm: p.heightCm, ageYears: p.ageYears ?? null };
    }

    _labels(patient) {
        const o = this.order;
        const L = {};
        const bad = {};
        const { errors } = validateOrder(o, patient);
        const err = (re) => errors.some((e) => re.test(e));
        o.components.forEach((c, i) => {
            L[`med:${i}`] = c.name || '';
            const r = computeQuantity(c.qty, patient);
            L[`qty:${i}`] = r.ok ? (r.basis ? `${r.text} (${c.qty.value} ${c.qty.unit}${QTY_MODES[c.qty.mode].suffix})` : r.text) : '';
            bad[`med:${i}`] = !c.name;
            bad[`qty:${i}`] = !r.ok;
        });
        const d = o.diluent || {};
        const dilTxt = d.name ? `${d.name}${num(d.volume_ml) ? ` ${String(num(d.volume_ml)).replace('.', ',')} mL` : ''}` : '';
        const pre = o.prediluicao;
        const preTxt = pre?.name && num(pre.volume_ml) ? `reconst. ${String(num(pre.volume_ml)).replace('.', ',')} mL${num(pre.take_ml) ? `, usar ${String(num(pre.take_ml)).replace('.', ',')} mL` : ''}` : '';
        if (!this.mix) L['qty:0'] = [L['qty:0'], dilTxt && `em ${dilTxt}`, preTxt && `(${preTxt})`].filter(Boolean).join(' ');
        if (!this.mix) bad['qty:0'] = bad['qty:0'] || err(/diluente|volume do diluente|Rediluição/i);
        L.dil = dilTxt;
        bad.dil = err(/diluente/i);
        L.via = o.via || '';
        bad.via = !o.via;
        L.freq = frequencyWithTimes(o);
        bad.freq = !o.frequency || err(/Horários/);
        const sp = o.speed;
        L.speed = sp && num(sp.value) !== null ? (sp.mode === 'rate' ? `${sp.value} ${sp.unit}` : `em ${sp.value} ${sp.unit}`) : '';
        L.obs = o.observation || '';
        const mx = o.max_dose;
        L.max = mx && num(mx.value) ? `${mx.value} ${mx.unit} ${mx.per === 'dia' ? 'por dia' : 'por dose'}` : '';
        return { L, bad };
    }

    _refresh() {
        const order = this.order;
        order.kind = order.components.length > 1 ? 'mix' : 'simple';
        const patient = this._patient();
        const { L, bad } = this._labels(patient);
        const placeholders = { via: '+ Via', freq: '+ Padrão de tomada', speed: '+ Velocidade', obs: '+ Observação', max: '+ Dose máxima', dil: '+ Diluente' };
        this.root.querySelectorAll('[data-chip]').forEach((b) => {
            const key = b.dataset.chip;
            const txt = L[key] ?? '';
            const ph = placeholders[key] || (key.startsWith('med:') ? '+ Medicamento' : '+ Quantidade');
            b.querySelector('.hoc-val').textContent = txt || ph;
            const required = !['speed', 'obs', 'max'].includes(key);
            b.classList.toggle('empty', !txt);
            b.classList.toggle('open', this.open === key);
            b.classList.toggle('bad', this._triedSubmit && required && !!bad[key]);
        });
        order.components.forEach((c, i) => {
            const el = this.root.querySelector(`[data-calc="${i}"]`);
            if (!el) return;
            const r = computeQuantity(c.qty, patient);
            const calc = r.ok ? (r.basis ? `= ${r.text} (${r.basis})` : '') : (c.qty.value ? r.error : '');
            el.textContent = [calc, maxDoseHint(c.name, order.via, patient.ageYears)].filter(Boolean).join(' · ');
        });
        const { errors, warnings } = validateOrder(order, patient);
        const showErrors = this._triedSubmit ? errors : [];
        this.root.querySelector('[data-role="msgs"]').innerHTML = [
            ...showErrors.map((m) => `<div style="color:#dc2626;font-weight:700">⛔ ${esc(m)}</div>`),
            ...warnings.map((m) => `<div style="color:#b45309;font-weight:700">⚠️ ${esc(m)}</div>`),
        ].join('');
        this.root.querySelector('[data-role="preview"]').textContent = composeOrderText(order, patient) || 'A frase da prescrição aparece aqui.';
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
