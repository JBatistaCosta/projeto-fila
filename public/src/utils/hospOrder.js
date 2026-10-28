// src/utils/hospOrder.js
// Prescrição hospitalar linear (caixas): cálculo da quantidade, regras do diluente e frase final. Funções puras, sem DOM.
//   Lógica 1: [Medicação][Quantidade][Diluente + volume][Via][Frequência][Velocidade/tempo][Observação]
//   Lógica 2: [Diluente + volume]{[Med 1][Qtd 1], [Med 2][Qtd 2], …}[Via][Frequência][Velocidade/tempo][Observação]
// Uma solução também pode ser a medicação (ex.: Soro Fisiológico 500 mL): aí a quantidade é um volume e o diluente é opcional.

import { normalizeText } from './medFuzzy.js';
import { DOSE_MAXIMA, IDADE_PEDIATRICA } from '../data/doseMaxima.js';
import { REGRAS_CLINICAS } from '../data/regrasClinicas.js';

/** Modos da quantidade. `base` é o que multiplica o valor digitado. */
export const QTY_MODES = {
    total: { label: 'Total', suffix: '' },
    kg: { label: 'Por kg', suffix: '/kg' },
    m2: { label: 'Por m² (superfície corporal)', suffix: '/m²' },
    ml_kg: { label: 'mL por kg', suffix: '' },
};

export const QTY_UNITS = ['mg', 'g', 'mcg', 'UI', 'mEq', 'mmol', 'mL', 'gotas', 'comprimido(s)', 'ampola(s)'];

/** Natureza do diluente, pelo nome. */
export const DILUENT_KINDS = {
    agua_inj: 'Água (destilada, bidestilada ou para injetáveis)',
    solucao: 'Solução (fisiológico, glicofisiológico, glicose…)',
    lidocaina: 'Lidocaína (só IM)',
    agua_potavel: 'Água potável (VO e sondas)',
};

/** Vias que contam como oral/sonda de alimentação. */
const ORAL_VIAS = ['VO', 'Sonda', 'SNG', 'SOG', 'GTT'];

export function num(v) {
    const n = parseFloat(String(v ?? '').trim().replace(/\./g, (m, i, s) => (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) ? '' : m)).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
}

const fmt = (n) => {
    const r = Math.round(n * 100) / 100;
    return String(r).replace('.', ',');
};

/** Superfície corporal (Mosteller), m². */
export function bsaMosteller(weightKg, heightCm) {
    const w = num(weightKg), h = num(heightCm);
    if (!w || !h || w <= 0 || h <= 0) return null;
    return Math.sqrt((h * w) / 3600);
}

/** Natureza do diluente pelo nome digitado/escolhido (null se não reconhecido). */
export function diluentKind(name) {
    const n = normalizeText(name);
    if (!n) return null;
    if (/lidocaina/.test(n)) return 'lidocaina';
    if (/agua/.test(n) && /potavel|filtrada|mineral/.test(n)) return 'agua_potavel';
    if (/agua/.test(n) && /destilada|bidestilada|injet|esteril|\bai\b|\bapi\b/.test(n)) return 'agua_inj';
    if (/(soro|solucao|fisiologico|glicofisiologico|glicosado|glicose|ringer|\bsf\b|\bsg\b|nacl|cloreto de sodio|manitol)/.test(n)) return 'solucao';
    return null;
}

/** Heurística: o nome da medicação é uma solução (soro, Ringer…)? */
export function looksLikeSolution(name) {
    return /(soro|solucao|ringer|fisiologico|glicosado|glicofisiologico|\bsf\b|\bsg\b)/.test(normalizeText(name));
}

/**
 * Quantidade → total a administrar.
 * @param {{mode:'total'|'kg'|'m2'|'ml_kg', value:string|number, unit:string}} qty
 * @param {{weightKg?:number|string, heightCm?:number|string}} patient
 * @returns {{ok:boolean, value?:number, unit?:string, text?:string, basis?:string, error?:string}}
 */
export function computeQuantity(qty, patient = {}) {
    const v = num(qty?.value);
    const unit = qty?.unit || '';
    const mode = qty?.mode || 'total';
    if (v === null || v <= 0) return { ok: false, error: 'Informe a quantidade.' };
    if (!unit && mode !== 'ml_kg') return { ok: false, error: 'Informe a unidade.' };
    if (mode === 'total') return { ok: true, value: v, unit, text: `${fmt(v)} ${unit}` };
    if (mode === 'kg' || mode === 'ml_kg') {
        const w = num(patient.weightKg);
        if (!w || w <= 0) return { ok: false, error: 'Informe o peso do paciente para calcular por kg.' };
        const u = mode === 'ml_kg' ? 'mL' : unit;
        const total = v * w;
        return { ok: true, value: total, unit: u, text: `${fmt(total)} ${u}`, basis: `${fmt(v)} ${u}/kg × ${fmt(w)} kg` };
    }
    if (mode === 'm2') {
        const bsa = bsaMosteller(patient.weightKg, patient.heightCm);
        if (!bsa) return { ok: false, error: 'Informe peso e altura do paciente para calcular por m².' };
        const total = v * bsa;
        return { ok: true, value: total, unit, text: `${fmt(total)} ${unit}`, basis: `${fmt(v)} ${unit}/m² × ${fmt(bsa)} m²` };
    }
    return { ok: false, error: 'Modo de quantidade desconhecido.' };
}

/** Doses por dia a partir do rótulo ("8/8h", "12/12h", "3x/dia"…). null se não numérica (contínua, SOS, dose única). */
export function dosesPerDayFromLabel(freq) {
    const f = String(freq || '').trim();
    const m = f.match(/^(\d+(?:[.,]\d+)?)\s*\/\s*\d+\s*h$/i);
    const h = m ? num(m[1]) : null;
    if (h) return 24 / h;
    const v = f.match(/^(\d+)\s*(?:x|vezes?)\s*(?:\/|ao|por)?\s*dia$/i);
    return v && Number(v[1]) > 0 ? Number(v[1]) : null;
}

/** Rótulos do padrão de tomada: a cada N horas ("8/8h") e N vezes ao dia ("3x/dia"). */
export const intervalLabel = (h) => `${h}/${h}h`;
export const timesPerDayLabel = (n) => `${n}x/dia`;

const pad2 = (n) => String(n).padStart(2, '0');
/** Horário "HH:MM" válido (00:00 a 23:59; "24:00" vira "00:00"). Devolve null se inválido. */
export function normalizeClock(v) {
    const m = String(v ?? '').trim().match(/^(\d{1,2})(?::|h)?(\d{2})?$/);
    if (!m) return null;
    let h = Number(m[1]);
    const min = m[2] === undefined ? 0 : Number(m[2]);
    if (h === 24 && min === 0) h = 0;
    return h > 23 || min > 59 ? null : `${pad2(h)}:${pad2(min)}`;
}

/** Horários sugeridos para o rótulo da frequência (a partir de `inicio`, padrão 08:00); [] se não numérica. */
export function suggestClockTimes(freq, inicio = '08:00') {
    const n = dosesPerDayFromLabel(freq);
    if (!n || n < 1 || n > 24 || !Number.isInteger(n)) return [];
    const start = normalizeClock(inicio) || '08:00';
    const base = Number(start.slice(0, 2)) * 60 + Number(start.slice(3));
    const step = 1440 / n;
    return Array.from({ length: n }, (_, i) => {
        const t = Math.round(base + i * step) % 1440;
        return `${pad2(Math.floor(t / 60))}:${pad2(t % 60)}`;
    }).sort();
}

/** Padrão de tomada por extenso: "8/8h (às 08:00, 16:00, 00:00)" quando há horários. */
export function frequencyWithTimes(order) {
    const f = order?.frequency || '';
    const hs = (order?.horarios || []).map(normalizeClock).filter(Boolean);
    return f && hs.length ? `${f} (às ${hs.join(', ')})` : f;
}

const MASS = { mcg: 1, mg: 1000, g: 1e6 };
/** Fator para converter `from` em `to` (massa: mcg/mg/g; mesma unidade = 1); null se não dá. */
function unitFactor(from, to) {
    if (from === to) return 1;
    return MASS[from] && MASS[to] ? MASS[from] / MASS[to] : null;
}

/**
 * Dose máxima: compara o total calculado com o limite digitado pelo prescritor (por dose ou por dia).
 * @param {{ok:boolean,value?:number,unit?:string}} computed
 * @param {{value:string|number, unit:string, per:'dose'|'dia'}|null} max
 * @param {string} frequency  rótulo da frequência (para o limite diário)
 */
export function checkMaxDose(computed, max, frequency) {
    if (!computed?.ok || !max) return null;
    const limit = num(max.value);
    if (limit === null || limit <= 0) return null;
    const f = unitFactor(computed.unit, max.unit);
    if (f === null) return { level: 'info', message: `Dose máxima em ${max.unit}; a quantidade está em ${computed.unit}. Não comparei.` };
    computed = { ...computed, value: computed.value * f, unit: max.unit };
    if (max.per === 'dia') {
        const n = dosesPerDayFromLabel(frequency);
        if (!n) return { level: 'info', message: 'Dose máxima diária: informe uma frequência em horas (ex.: 8/8h) para eu conferir.' };
        const day = computed.value * n;
        return day > limit
            ? { level: 'danger', message: `Acima da dose máxima diária: ${fmt(day)} ${max.unit}/dia (limite ${fmt(limit)}).` }
            : null;
    }
    return computed.value > limit
        ? { level: 'danger', message: `Acima da dose máxima: ${fmt(computed.value)} ${max.unit} por dose (limite ${fmt(limit)}).` }
        : null;
}

/** Regras do diluente × via. Devolve avisos (`danger` impede salvar). */
export function checkDiluent(diluentName, via) {
    const out = [];
    const kind = diluentKind(diluentName);
    if (!diluentName) return out;
    if (kind === 'lidocaina' && via !== 'IM') out.push({ level: 'danger', message: 'Lidocaína só pode ser diluente na via IM.' });
    if (kind === 'agua_potavel' && !ORAL_VIAS.includes(via)) out.push({ level: 'danger', message: 'Água potável só para via oral ou sondas (SNG, SOG, GTT).' });
    if (!kind) out.push({ level: 'info', message: 'Diluente não reconhecido; confira o nome.' });
    return out;
}

/**
 * Valida a ordem inteira e devolve erros (impedem salvar) e avisos.
 * @param {object} order
 *   { kind:'simple'|'mix', components:[{name, qty}], med_is_solution?, diluent:{name, volume_ml}, via, frequency,
 *     speed:{mode:'time'|'rate', value, unit}|null, observation, max_dose? }
 */
export function validateOrder(order, patient = {}) {
    const errors = [], warnings = [];
    const comps = order?.components || [];
    if (!comps.length || comps.some((c) => !String(c?.name || '').trim())) errors.push('Informe a medicação.');
    if (order?.kind === 'simple' && comps.length > 1) errors.push('Lógica 1 aceita uma medicação só.');
    if (order?.kind === 'mix' && comps.length < 2) errors.push('Mistura precisa de pelo menos 2 medicações.');
    const solutionAlone = order?.kind === 'simple' && order?.med_is_solution;
    comps.forEach((c) => {
        const r = computeQuantity(c.qty, patient);
        if (!r.ok) errors.push(`${c.name || 'Medicação'}: ${r.error}`);
    });
    const d = order?.diluent || {};
    if (!solutionAlone) {
        if (!String(d.name || '').trim()) errors.push('Informe o diluente.');
        const vol = num(d.volume_ml);
        if (vol === null || vol <= 0) errors.push('Informe o volume do diluente (mL).');
    }
    if (!order?.via) errors.push('Informe a via.');
    if (!order?.frequency) errors.push('Informe a frequência.');
    for (const w of checkDiluent(d.name, order?.via)) (w.level === 'danger' ? errors : warnings).push(w.message);
    const pre = order?.prediluicao;
    if (pre && (String(pre.name || '').trim() || String(pre.volume_ml || '').trim() || String(pre.take_ml || '').trim())) {
        const pv = num(pre.volume_ml), pt = num(pre.take_ml);
        if (!String(pre.name || '').trim()) errors.push('Rediluição: informe o líquido (ex.: água para injetáveis).');
        if (pv === null || pv <= 0) errors.push('Rediluição: informe o volume em mL.');
        if (String(pre.take_ml || '').trim() && (pt === null || pt <= 0)) errors.push('Rediluição: o volume a usar precisa ser maior que zero.');
        if (pv && pt && pt > pv) errors.push('Rediluição: o volume a usar é maior que o volume preparado.');
        for (const w of checkDiluent(pre.name, order?.via)) (w.level === 'danger' ? errors : warnings).push(`Rediluição: ${w.message}`);
    }
    const hs = order?.horarios || [];
    if (hs.length) {
        if (hs.some((h) => !normalizeClock(h))) errors.push('Horários: use o formato HH:MM (ex.: 08:00).');
        const n = dosesPerDayFromLabel(order?.frequency);
        if (n && hs.length !== n) warnings.push(`Padrão de tomada: ${fmt(n)} dose(s) por dia, mas ${hs.length} horário(s) informado(s).`);
    }
    comps.forEach((c) => {
        for (const w of checkTableMaxDose(computeQuantity(c.qty, patient), c.name, order?.via, patient, order?.frequency)) warnings.push(w.message);
    });
    for (const m of checkClinicalRules(order, patient)) warnings.push(m);
    if (order?.max_dose && order.kind === 'simple' && comps[0]) {
        const w = checkMaxDose(computeQuantity(comps[0].qty, patient), order.max_dose, order.frequency);
        if (w) (w.level === 'danger' ? warnings : warnings).push(w.message);
    }
    return { errors, warnings };
}

const speedText = (s) => {
    if (!s || num(s.value) === null) return '';
    return s.mode === 'rate' ? `${fmt(num(s.value))} ${s.unit || 'mL/h'}` : `em ${fmt(num(s.value))} ${s.unit || 'min'}`;
};

/** Frase final da ordem (usada em lista, impressão e farmácia). */
export function composeOrderText(order, patient = {}) {
    const comps = (order?.components || []).filter((c) => c?.name);
    const qtyOf = (c) => {
        const r = computeQuantity(c.qty, patient);
        if (!r.ok) return '';
        const per = c.qty.mode === 'kg' || c.qty.mode === 'm2' ? ` (${c.qty.value} ${c.qty.unit}${QTY_MODES[c.qty.mode].suffix})` : c.qty.mode === 'ml_kg' ? ` (${c.qty.value} mL/kg)` : '';
        return `${r.text}${per}`;
    };
    const d = order?.diluent || {};
    const dil = d.name ? `${d.name}${num(d.volume_ml) ? ` ${fmt(num(d.volume_ml))} mL` : ''}` : '';
    const pre = order?.prediluicao;
    const preTxt = pre?.name && num(pre.volume_ml)
        ? `reconstituir em ${fmt(num(pre.volume_ml))} mL de ${pre.name}${num(pre.take_ml) ? `, usar ${fmt(num(pre.take_ml))} mL` : ''}` : '';
    let head;
    if (order?.kind === 'mix') {
        head = `${dil} { ${comps.map((c) => `${c.name} ${qtyOf(c)}`.trim()).join(', ')} }`;
    } else {
        const c = comps[0];
        head = c ? `${c.name} ${qtyOf(c)}`.trim() + (preTxt ? ` (${preTxt})` : '') + (dil ? ` em ${dil}` : '') : dil;
    }
    if (order?.kind === 'mix' && preTxt) head += ` (${preTxt})`;
    return [head, order?.via, frequencyWithTimes(order), speedText(order?.speed), order?.observation].filter(Boolean).join(', ');
}

/**
 * Campos compatíveis com o item hospitalar antigo (lista, impressão e farmácia continuam funcionando).
 */
export function orderToItemFields(order, patient = {}) {
    const comps = (order.components || []).filter((c) => c?.name);
    const d = order.diluent || {};
    return {
        name: order.kind === 'mix' ? comps.map((c) => c.name).join(' + ') : comps[0]?.name || '',
        dose: comps.map((c) => computeQuantity(c.qty, patient).text || '').filter(Boolean).join(' + '),
        via: order.via || '',
        frequency: frequencyWithTimes(order),
        diluent: d.name ? `${d.name}${num(d.volume_ml) ? ` ${fmt(num(d.volume_ml))} mL` : ''}` : '',
        speed: speedText(order.speed),
        observation: order.observation || '',
        order,
    };
}

/** A ordem tem alguma quantidade que depende do paciente (por kg, por m² ou mL/kg)? */
export function orderDependsOnPatient(order) {
    return (order?.components || []).some((c) => ['kg', 'm2', 'ml_kg'].includes(c?.qty?.mode));
}

/**
 * Recalcula as doses dos itens que dependem de peso/altura (por kg, por m², mL/kg) com o paciente atual.
 * Itens em quantidade total ou sem `order` ficam como estão. Item que não dá para calcular (sem peso, por exemplo)
 * fica intacto e entra em `skipped`. `changes` traz só os itens cuja dose mudou; `alerts` traz avisos
 * (dose máxima, regras clínicas) e erros da ordem recalculada, para a pessoa conferir.
 * @returns {{items:object[], changes:{name:string, before:string, after:string}[], skipped:{name:string, reason:string}[], alerts:{name:string, message:string}[], unchanged:number}}
 */
export function recalcItemsForPatient(items, patient = {}) {
    const changes = [], skipped = [], alerts = [];
    let unchanged = 0;
    const out = (items || []).map((item) => {
        const order = item?.order;
        if (!order || !orderDependsOnPatient(order)) return item;
        const failed = (order.components || []).map((c) => computeQuantity(c.qty, patient)).find((r) => !r.ok);
        if (failed) { skipped.push({ name: item.name, reason: failed.error }); return item; }
        const fields = orderToItemFields(order, patient);
        if (fields.dose === item.dose) { unchanged++; return item; }
        changes.push({ name: item.name, before: item.dose || '', after: fields.dose });
        const { errors, warnings } = validateOrder(order, patient);
        [...errors, ...warnings].forEach((message) => alerts.push({ name: item.name, message }));
        return { ...item, ...fields };
    });
    return { items: out, changes, skipped, alerts, unchanged };
}

/**
 * Linhas da tabela de dose máxima que valem para este ativo, via e público.
 * @param {string} ativoName  nome do ativo (como no catálogo)
 * @param {string} via
 * @param {number|null} ageYears  idade em anos (null = desconhecida: só adulto)
 */
export function lookupMaxDose(ativoName, via, ageYears) {
    const key = normalizeText(ativoName).replace(/ /g, '_');
    const ped = ageYears !== null && ageYears !== undefined && ageYears < IDADE_PEDIATRICA;
    return DOSE_MAXIMA.filter((r) => r.ativo === key
        && (!r.via || r.via.includes(via))
        && (r.publico === 'pediatrico') === ped);
}

/**
 * Avisos de dose máxima da tabela para um componente (nunca bloqueia).
 * @returns {Array<{level:string, message:string, fonte:string}>}
 */
export function checkTableMaxDose(computed, ativoName, via, patient = {}, frequency = '') {
    if (!computed?.ok) return [];
    const out = [];
    const w = num(patient.weightKg);
    for (const r of lookupMaxDose(ativoName, via, patient.ageYears ?? null)) {
        const tag = (m) => ({ level: 'danger', message: `${m} (referência: ${r.fonte}; a conferir com a bula oficial)`, fonte: r.fonte });
        if (r.por_dose) {
            const x = checkMaxDose(computed, { value: r.por_dose.valor, unit: r.por_dose.unidade, per: 'dose' }, frequency);
            if (x?.level === 'danger') out.push(tag(x.message));
        }
        if (r.por_dia) {
            const x = checkMaxDose(computed, { value: r.por_dia.valor, unit: r.por_dia.unidade, per: 'dia' }, frequency);
            if (x?.level === 'danger') out.push(tag(x.message));
        }
        if (r.por_kg_dia && w) {
            const n = dosesPerDayFromLabel(frequency);
            const f = unitFactor(computed.unit, r.por_kg_dia.unidade);
            if (n && f !== null) {
                const perKg = (computed.value * f * n) / w;
                if (perKg > r.por_kg_dia.valor) out.push(tag(`Acima da dose máxima: ${fmt(perKg)} ${r.por_kg_dia.unidade}/kg/dia (limite ${fmt(r.por_kg_dia.valor)})`));
            }
        }
    }
    return out;
}

const slugAtivo = (name) => normalizeText(name).replace(/ /g, '_');

/**
 * Avisos de regras clínicas da tabela (incompatibilidade na mistura, recém-nascido com cálcio, limite de idoso). Nunca bloqueia.
 * @returns {string[]} mensagens
 */
export function checkClinicalRules(order, patient = {}) {
    const comps = order?.components || [];
    const slugs = comps.map((c) => slugAtivo(c?.name));
    const out = [];
    const tag = (r, m) => `${m} (referência: ${r.fonte}; a conferir com a bula oficial)`;
    const age = patient.ageYears;
    const hasAge = age !== null && age !== undefined && age !== '';
    for (const r of REGRAS_CLINICAS) {
        const idx = slugs.indexOf(r.ativo);
        if (idx < 0) continue;
        if (r.tipo === 'incompativel') {
            const achados = r.com.filter((s) => slugs.includes(s));
            if (achados.length) out.push(tag(r, r.mensagem.replace('{com}', achados.map((s) => s.replace(/_/g, ' ')).join(', '))));
        } else if (r.tipo === 'neonato_calcio') {
            const recemNascido = hasAge && Number(age) * 365 <= r.ate_dias;
            const textos = [order?.diluent?.name, ...comps.map((c) => c?.name)].map((x) => normalizeText(x || ''));
            if (recemNascido && textos.some((x) => /calcio|ringer/.test(x))) out.push(tag(r, r.mensagem));
        } else if (r.tipo === 'idoso_limite') {
            if (!hasAge || Number(age) <= r.anos) continue;
            const q = computeQuantity(comps[idx].qty, patient);
            const n = dosesPerDayFromLabel(order?.frequency);
            const x = q.ok ? checkMaxDose(q, { value: r.por_dose.valor, unit: r.por_dose.unidade, per: 'dose' }, order?.frequency) : null;
            if (x?.level === 'danger' || (n && n > r.max_doses_dia)) out.push(tag(r, r.mensagem));
        }
    }
    return out;
}

/** Texto curto dos limites conhecidos, para mostrar sob a caixa de quantidade. */
export function maxDoseHint(ativoName, via, ageYears) {
    const parts = lookupMaxDose(ativoName, via, ageYears).flatMap((r) => [
        r.por_dose && `${fmt(r.por_dose.valor)} ${r.por_dose.unidade}/dose`,
        r.por_dia && `${fmt(r.por_dia.valor)} ${r.por_dia.unidade}/dia`,
        r.por_kg_dia && `${fmt(r.por_kg_dia.valor)} ${r.por_kg_dia.unidade}/kg/dia`,
    ].filter(Boolean));
    return parts.length ? `Máx. (bula, a conferir): ${parts.join(' · ')}` : '';
}
