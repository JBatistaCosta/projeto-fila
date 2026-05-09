// src/ui/TreatmentProtocolsEditor.js
// Editor visual de treatment_protocols[] — substitui o JSON cru.
// Cada protocolo é um card colapsável com seções:
//   1. Indicação (CID-10 + display + notas)
//   2. População (faixa etária + peso + condições especiais)
//   3. Posologia (via, regime, duração, dose máxima diária)
//   4. Ajustes (renal por faixas de ClCr · hepático por Child-Pugh · diálise)
//   5. Evidência + referências internas
//
// API:
//   const editor = new TreatmentProtocolsEditor({
//       value: protocols[],     // estado inicial
//       onChange: (next) => {}, // dispara a cada modificação
//       references: refs[]      // referências disponíveis para vincular
//   });
//   container.appendChild(editor.render());

const AGE_GROUPS = ['neonatal', 'pediatric', 'adult', 'elderly', 'all'];
const ROUTES     = ['oral', 'IV', 'IM', 'SC', 'topica', 'oftalmica', 'otologica', 'nasal', 'retal', 'vaginal', 'inalatoria', 'sublingual', 'transdermica'];
const SPECIAL_FLAGS = ['pregnant', 'lactating', 'immunocompromised', 'dialysis', 'critical_care'];
const EVIDENCE_LEVELS = ['A', 'B', 'C', 'D'];
const CHILD_PUGH = ['A', 'B', 'C'];

export class TreatmentProtocolsEditor {
    constructor(opts) {
        this.value      = Array.isArray(opts.value) ? structuredClone(opts.value) : [];
        this.onChange   = opts.onChange || (() => {});
        this.references = Array.isArray(opts.references) ? opts.references : [];
        this.element    = null;
    }

    setValue(v) {
        this.value = Array.isArray(v) ? structuredClone(v) : [];
        this._rerender();
    }

    render() {
        const wrap = document.createElement('div');
        wrap.className = 'space-y-3';
        this.element = wrap;
        this._rerender();
        return wrap;
    }

    _rerender() {
        if (!this.element) return;
        this.element.innerHTML = '';

        // Header
        const header = document.createElement('div');
        header.className = 'flex items-center justify-between mb-2';
        header.innerHTML = `
            <span class="text-xs text-slate-400">${this.value.length} protocolo${this.value.length === 1 ? '' : 's'}</span>
            <button class="tpe-add px-3 py-1.5 text-xs rounded bg-emerald-700 hover:bg-emerald-600 text-white font-medium">
                + Novo protocolo
            </button>
        `;
        header.querySelector('.tpe-add').addEventListener('click', () => this._addProtocol());
        this.element.appendChild(header);

        if (!this.value.length) {
            const empty = document.createElement('div');
            empty.className = 'text-xs text-slate-500 italic py-3 px-3 bg-slate-900/40 rounded border border-slate-800';
            empty.textContent = 'Nenhum protocolo cadastrado. Clique "+ Novo protocolo" para começar.';
            this.element.appendChild(empty);
            return;
        }

        this.value.forEach((proto, idx) => {
            this.element.appendChild(this._renderProtocolCard(proto, idx));
        });
    }

    _addProtocol() {
        const id = `tp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        this.value.push({
            id,
            indication: { cid10_codes: [], display: '', notes: '' },
            population: { age_group: 'adult', age_min_years: null, age_max_years: null, weight_min_kg: null, weight_max_kg: null, special: [] },
            dosing:     { route: 'oral', regimen: '', regimen_structured: { dose_value: null, dose_unit: 'mg', frequency_hours: null, formula_per_kg: null }, duration: '', max_daily_dose: '' },
            adjustments: { renal: [], hepatic: [], dialysis: '' },
            evidence_level: null,
            source_references: [],
            notes: '',
        });
        this._emit();
        this._rerender();
    }

    _removeProtocol(idx) {
        if (!confirm('Remover este protocolo?')) return;
        this.value.splice(idx, 1);
        this._emit();
        this._rerender();
    }

    _emit() {
        this.onChange(this.value);
    }

    _renderProtocolCard(proto, idx) {
        const card = document.createElement('details');
        card.className = 'bg-slate-900 border border-slate-700 rounded-lg overflow-hidden';
        card.open = false;

        const indDisplay = proto.indication?.display || '(sem indicação)';
        const ageGroup   = proto.population?.age_group || 'all';
        const route      = proto.dosing?.route || '';
        const regimen    = proto.dosing?.regimen || '';

        const summary = document.createElement('summary');
        summary.className = 'px-3 py-2.5 cursor-pointer flex items-center justify-between hover:bg-slate-800/50 select-none';
        summary.innerHTML = `
            <div class="flex-1 min-w-0">
                <div class="text-sm font-medium text-white truncate">${escape(indDisplay)}</div>
                <div class="text-[11px] text-slate-400 truncate">
                    ${escape(ageGroup)} · ${escape(route)} ${escape(regimen ? '· ' + regimen : '')}
                </div>
            </div>
            <button class="tpe-remove text-rose-400 hover:text-rose-300 ml-3 px-2 text-xs" title="Remover">✕</button>
        `;
        summary.querySelector('.tpe-remove').addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            this._removeProtocol(idx);
        });
        card.appendChild(summary);

        const body = document.createElement('div');
        body.className = 'px-3 pb-3 pt-1 space-y-3 border-t border-slate-800';

        body.appendChild(this._sectionIndication(proto, idx));
        body.appendChild(this._sectionPopulation(proto, idx));
        body.appendChild(this._sectionDosing(proto, idx));
        body.appendChild(this._sectionAdjustments(proto, idx));
        body.appendChild(this._sectionEvidence(proto, idx));

        card.appendChild(body);
        return card;
    }

    _sectionIndication(proto, idx) {
        const wrap = sectionWrap('Indicação');
        wrap.appendChild(field('Display (texto livre)',
            inputText(proto.indication?.display || '', (v) => { setPath(proto, 'indication.display', v); this._emit(); })
        ));
        wrap.appendChild(field('Códigos CID-10 (vírgula-separados)',
            inputText((proto.indication?.cid10_codes || []).join(', '), (v) => {
                const codes = v.split(/[,\s]+/).map(c => c.trim().toUpperCase()).filter(Boolean);
                setPath(proto, 'indication.cid10_codes', codes);
                this._emit();
            })
        ));
        wrap.appendChild(field('Notas',
            inputTextarea(proto.indication?.notes || '', (v) => { setPath(proto, 'indication.notes', v); this._emit(); })
        ));
        return wrap;
    }

    _sectionPopulation(proto, idx) {
        const wrap = sectionWrap('População');
        const grid = document.createElement('div');
        grid.className = 'grid grid-cols-2 gap-2';
        grid.appendChild(field('Faixa etária',
            inputSelect(AGE_GROUPS, proto.population?.age_group || 'adult', (v) => { setPath(proto, 'population.age_group', v); this._emit(); })
        ));
        grid.appendChild(field('—', document.createElement('div')));
        grid.appendChild(field('Idade min (anos)',
            inputNumber(proto.population?.age_min_years, (v) => { setPath(proto, 'population.age_min_years', v); this._emit(); })
        ));
        grid.appendChild(field('Idade max (anos)',
            inputNumber(proto.population?.age_max_years, (v) => { setPath(proto, 'population.age_max_years', v); this._emit(); })
        ));
        grid.appendChild(field('Peso min (kg)',
            inputNumber(proto.population?.weight_min_kg, (v) => { setPath(proto, 'population.weight_min_kg', v); this._emit(); })
        ));
        grid.appendChild(field('Peso max (kg)',
            inputNumber(proto.population?.weight_max_kg, (v) => { setPath(proto, 'population.weight_max_kg', v); this._emit(); })
        ));
        wrap.appendChild(grid);

        wrap.appendChild(field('Condições especiais',
            inputCheckboxGroup(SPECIAL_FLAGS, proto.population?.special || [], (next) => { setPath(proto, 'population.special', next); this._emit(); })
        ));
        return wrap;
    }

    _sectionDosing(proto, idx) {
        const wrap = sectionWrap('Posologia');
        const grid = document.createElement('div');
        grid.className = 'grid grid-cols-2 gap-2';
        grid.appendChild(field('Via',
            inputSelect(ROUTES, proto.dosing?.route || 'oral', (v) => { setPath(proto, 'dosing.route', v); this._emit(); })
        ));
        grid.appendChild(field('Duração (texto)',
            inputText(proto.dosing?.duration || '', (v) => { setPath(proto, 'dosing.duration', v); this._emit(); })
        ));
        grid.appendChild(field('Regime (texto livre)',
            inputText(proto.dosing?.regimen || '', (v) => { setPath(proto, 'dosing.regimen', v); this._emit(); }), 2
        ));
        grid.appendChild(field('Dose valor',
            inputNumber(proto.dosing?.regimen_structured?.dose_value, (v) => { setPath(proto, 'dosing.regimen_structured.dose_value', v); this._emit(); })
        ));
        grid.appendChild(field('Dose unidade',
            inputText(proto.dosing?.regimen_structured?.dose_unit || 'mg', (v) => { setPath(proto, 'dosing.regimen_structured.dose_unit', v); this._emit(); })
        ));
        grid.appendChild(field('Frequência (h)',
            inputNumber(proto.dosing?.regimen_structured?.frequency_hours, (v) => { setPath(proto, 'dosing.regimen_structured.frequency_hours', v); this._emit(); })
        ));
        grid.appendChild(field('Fórmula por kg',
            inputText(proto.dosing?.regimen_structured?.formula_per_kg || '', (v) => { setPath(proto, 'dosing.regimen_structured.formula_per_kg', v); this._emit(); })
        ));
        grid.appendChild(field('Dose máx diária',
            inputText(proto.dosing?.max_daily_dose || '', (v) => { setPath(proto, 'dosing.max_daily_dose', v); this._emit(); }), 2
        ));
        wrap.appendChild(grid);
        return wrap;
    }

    _sectionAdjustments(proto, idx) {
        const wrap = sectionWrap('Ajustes (renal · hepático · diálise)');

        // Renal
        wrap.appendChild(this._renalTable(proto));
        // Hepatic
        wrap.appendChild(this._hepaticTable(proto));
        // Dialysis
        wrap.appendChild(field('Diálise',
            inputTextarea(proto.adjustments?.dialysis || '', (v) => { setPath(proto, 'adjustments.dialysis', v); this._emit(); })
        ));
        return wrap;
    }

    _renalTable(proto) {
        const wrap = document.createElement('div');
        const list = proto.adjustments?.renal || [];
        const header = document.createElement('div');
        header.className = 'flex items-center justify-between mb-1';
        header.innerHTML = `
            <span class="text-[11px] font-medium text-slate-300">Ajuste renal (por faixa de ClCr)</span>
            <button class="tpe-add-renal text-emerald-400 hover:text-emerald-300 text-xs">+ faixa</button>
        `;
        header.querySelector('.tpe-add-renal').addEventListener('click', () => {
            if (!proto.adjustments) proto.adjustments = { renal: [], hepatic: [], dialysis: '' };
            if (!proto.adjustments.renal) proto.adjustments.renal = [];
            proto.adjustments.renal.push({ crcl_min: null, crcl_max: null, recommendation: '' });
            this._emit();
            this._rerender();
        });
        wrap.appendChild(header);

        if (!list.length) {
            const empty = document.createElement('div');
            empty.className = 'text-[11px] text-slate-500 italic px-2 py-1';
            empty.textContent = 'Sem ajustes renais.';
            wrap.appendChild(empty);
            return wrap;
        }

        list.forEach((row, ri) => {
            const lineEl = document.createElement('div');
            lineEl.className = 'grid grid-cols-12 gap-1 mb-1 items-center';
            lineEl.innerHTML = `
                <input class="col-span-2 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white" type="number" placeholder="ClCr min" value="${attr(row.crcl_min ?? '')}">
                <input class="col-span-2 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white" type="number" placeholder="ClCr max" value="${attr(row.crcl_max ?? '')}">
                <input class="col-span-7 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white" type="text" placeholder="Recomendação (ex: 50% da dose 12/12h)" value="${attr(row.recommendation || '')}">
                <button class="col-span-1 text-rose-400 hover:text-rose-300 text-sm">✕</button>
            `;
            const [minIn, maxIn, recIn, delBtn] = lineEl.children;
            minIn.addEventListener('change', () => { row.crcl_min = minIn.value === '' ? null : Number(minIn.value); this._emit(); });
            maxIn.addEventListener('change', () => { row.crcl_max = maxIn.value === '' ? null : Number(maxIn.value); this._emit(); });
            recIn.addEventListener('change', () => { row.recommendation = recIn.value; this._emit(); });
            delBtn.addEventListener('click', () => {
                proto.adjustments.renal.splice(ri, 1);
                this._emit();
                this._rerender();
            });
            wrap.appendChild(lineEl);
        });
        return wrap;
    }

    _hepaticTable(proto) {
        const wrap = document.createElement('div');
        wrap.className = 'mt-2';
        const list = proto.adjustments?.hepatic || [];
        const header = document.createElement('div');
        header.className = 'flex items-center justify-between mb-1';
        header.innerHTML = `
            <span class="text-[11px] font-medium text-slate-300">Ajuste hepático (Child-Pugh)</span>
            <button class="tpe-add-hep text-emerald-400 hover:text-emerald-300 text-xs">+ faixa</button>
        `;
        header.querySelector('.tpe-add-hep').addEventListener('click', () => {
            if (!proto.adjustments) proto.adjustments = { renal: [], hepatic: [], dialysis: '' };
            if (!proto.adjustments.hepatic) proto.adjustments.hepatic = [];
            proto.adjustments.hepatic.push({ child_pugh: 'B', recommendation: '' });
            this._emit();
            this._rerender();
        });
        wrap.appendChild(header);
        if (!list.length) {
            const empty = document.createElement('div');
            empty.className = 'text-[11px] text-slate-500 italic px-2 py-1';
            empty.textContent = 'Sem ajustes hepáticos.';
            wrap.appendChild(empty);
            return wrap;
        }

        list.forEach((row, hi) => {
            const lineEl = document.createElement('div');
            lineEl.className = 'grid grid-cols-12 gap-1 mb-1 items-center';
            lineEl.innerHTML = `
                <select class="col-span-2 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white">
                    ${CHILD_PUGH.map(c => `<option value="${c}" ${row.child_pugh === c ? 'selected' : ''}>Child-Pugh ${c}</option>`).join('')}
                </select>
                <input class="col-span-9 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white" type="text" placeholder="Recomendação" value="${attr(row.recommendation || '')}">
                <button class="col-span-1 text-rose-400 hover:text-rose-300 text-sm">✕</button>
            `;
            const [sel, recIn, delBtn] = lineEl.children;
            sel.addEventListener('change', () => { row.child_pugh = sel.value; this._emit(); });
            recIn.addEventListener('change', () => { row.recommendation = recIn.value; this._emit(); });
            delBtn.addEventListener('click', () => {
                proto.adjustments.hepatic.splice(hi, 1);
                this._emit();
                this._rerender();
            });
            wrap.appendChild(lineEl);
        });
        return wrap;
    }

    _sectionEvidence(proto, idx) {
        const wrap = sectionWrap('Evidência & referências');
        const grid = document.createElement('div');
        grid.className = 'grid grid-cols-2 gap-2';
        grid.appendChild(field('Nível de evidência',
            inputSelect(['', ...EVIDENCE_LEVELS], proto.evidence_level || '', (v) => { setPath(proto, 'evidence_level', v || null); this._emit(); })
        ));
        grid.appendChild(field('Referências internas (id, vírgula)',
            inputText((proto.source_references || []).join(', '), (v) => {
                const ids = v.split(/[,\s]+/).map(s => s.trim()).filter(Boolean);
                setPath(proto, 'source_references', ids);
                this._emit();
            })
        ));
        wrap.appendChild(grid);
        wrap.appendChild(field('Notas adicionais',
            inputTextarea(proto.notes || '', (v) => { setPath(proto, 'notes', v); this._emit(); })
        ));

        // Hint sobre referências disponíveis
        if (this.references.length) {
            const hint = document.createElement('div');
            hint.className = 'text-[10px] text-slate-500 mt-1';
            hint.innerHTML = `IDs disponíveis: ${this.references.map(r => `<code class="text-amber-400">${escape(r.id)}</code>`).join(', ')}`;
            wrap.appendChild(hint);
        }
        return wrap;
    }
}

// ── Helpers de UI ──────────────────────────────────────────────────────────
function sectionWrap(title) {
    const w = document.createElement('div');
    w.className = 'bg-slate-950/40 rounded p-2 border border-slate-800';
    const h = document.createElement('div');
    h.className = 'text-[10px] font-bold uppercase tracking-wider text-emerald-400 mb-1';
    h.textContent = title;
    w.appendChild(h);
    return w;
}

function field(label, input, span = 1) {
    const f = document.createElement('div');
    if (span === 2) f.className = 'col-span-2';
    const l = document.createElement('label');
    l.className = 'block text-[10px] text-slate-400 mb-0.5';
    l.textContent = label;
    f.appendChild(l);
    f.appendChild(input);
    return f;
}

function inputText(value, onChange) {
    const i = document.createElement('input');
    i.type = 'text';
    i.className = 'w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white';
    i.value = value || '';
    i.addEventListener('change', () => onChange(i.value));
    return i;
}

function inputTextarea(value, onChange) {
    const t = document.createElement('textarea');
    t.className = 'w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white resize-y';
    t.rows = 2;
    t.value = value || '';
    t.addEventListener('change', () => onChange(t.value));
    return t;
}

function inputNumber(value, onChange) {
    const i = document.createElement('input');
    i.type = 'number';
    i.className = 'w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white';
    i.value = value ?? '';
    i.addEventListener('change', () => onChange(i.value === '' ? null : Number(i.value)));
    return i;
}

function inputSelect(options, value, onChange) {
    const s = document.createElement('select');
    s.className = 'w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white';
    options.forEach(o => {
        const opt = document.createElement('option');
        opt.value = o;
        opt.textContent = o === '' ? '— selecionar —' : o;
        if (o === value) opt.selected = true;
        s.appendChild(opt);
    });
    s.addEventListener('change', () => onChange(s.value));
    return s;
}

function inputCheckboxGroup(options, current, onChange) {
    const wrap = document.createElement('div');
    wrap.className = 'flex flex-wrap gap-2';
    const set = new Set(current || []);
    options.forEach(o => {
        const lbl = document.createElement('label');
        lbl.className = 'flex items-center gap-1 text-xs text-slate-300';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'accent-emerald-500';
        cb.checked = set.has(o);
        cb.addEventListener('change', () => {
            if (cb.checked) set.add(o); else set.delete(o);
            onChange(Array.from(set));
        });
        lbl.appendChild(cb);
        const sp = document.createElement('span');
        sp.textContent = o;
        lbl.appendChild(sp);
        wrap.appendChild(lbl);
    });
    return wrap;
}

function setPath(obj, path, value) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
        const p = parts[i];
        if (cur[p] == null || typeof cur[p] !== 'object') cur[p] = {};
        cur = cur[p];
    }
    cur[parts[parts.length - 1]] = value;
}

function escape(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[m]);
}

function attr(s) {
    return String(s ?? '').replace(/"/g, '&quot;');
}
