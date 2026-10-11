// src/utils/doseFormulas.js
// Modelos de fórmula do Σ (bloco Dose da posologia).
// Os modelos só montam a conta a partir dos números que o médico digita: NÃO são recomendação de dose.
// A fórmula gerada usa a sintaxe do FormulaEngine (${...}) e é resolvida ao adicionar o item, como hoje.

/**
 * Doses por dia a partir da frequência da posologia (variável `doses_dia` das fórmulas).
 * Só faz sentido para "de X em X horas" e "X vezes ao dia"; nos demais casos devolve null.
 */
export function dosesPerDay(frequency) {
    const n = parseFloat(String(frequency?.value ?? '').replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) return null;
    if (frequency.kind === 'interval') return 24 / n;
    if (frequency.kind === 'daily') return n;
    return null;
}

/**
 * Modelos prontos. `params`: campos que o médico preenche (X, MAX, CONC).
 * `unit`: unidade do resultado (para a prévia).
 */
export const FORMULA_TEMPLATES = [
    {
        value: 'mlkg_dose', label: 'mL/kg por dose', unit: 'mL',
        params: [
            { key: 'x',   label: 'mL/kg por dose', required: true },
            { key: 'max', label: 'Dose máxima (mL)', required: false },
        ],
    },
    {
        value: 'mgkg_dose', label: 'mg/kg por dose', unit: 'mg',
        params: [
            { key: 'x',   label: 'mg/kg por dose', required: true },
            { key: 'max', label: 'Dose máxima (mg)', required: false },
        ],
    },
    {
        value: 'mgkg_dia', label: 'mg/kg/dia dividido nas doses do dia', unit: 'mg',
        params: [
            { key: 'x',   label: 'mg/kg/dia', required: true },
            { key: 'max', label: 'Dose máxima por dose (mg)', required: false },
        ],
    },
    {
        value: 'gotas_kg', label: 'gotas/kg', unit: 'gotas',
        params: [
            { key: 'x', label: 'gotas/kg', required: true },
        ],
    },
    {
        value: 'ml_conc', label: 'Dose em mL pela concentração', unit: 'mL',
        params: [
            { key: 'x',    label: 'mg/kg por dose', required: true },
            { key: 'max',  label: 'Dose máxima (mg)', required: false },
            { key: 'conc', label: 'Concentração (mg/mL)', required: true },
        ],
    },
    {
        value: 'livre', label: 'Fórmula livre', unit: '',
        params: [
            { key: 'formula', label: 'Fórmula', required: true, text: true },
        ],
    },
];

/** "2,5" → 2.5; vazio → null; inválido ou ≤ 0 → NaN. */
function num(v) {
    const s = String(v ?? '').trim();
    if (!s) return null;
    const n = Number(s.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : NaN;
}

/** Número com ponto decimal (dentro de min/max a vírgula separa argumentos). */
const lit = (n) => String(Number(n.toFixed(6)));

/** Erros nos campos do modelo (lista vazia = ok). */
export function validateTemplateParams(template, params = {}) {
    const t = FORMULA_TEMPLATES.find(x => x.value === template);
    if (!t) return ['Modelo de fórmula desconhecido.'];
    const errors = [];
    for (const p of t.params) {
        if (p.text) {
            const f = String(params[p.key] ?? '').trim();
            if (!f) errors.push('Escreva a fórmula.');
            else if (/[{}$]/.test(f)) errors.push('Escreva só a conta, sem ${ }.');
            continue;
        }
        const n = num(params[p.key]);
        if (n === null && p.required) errors.push(`Preencha "${p.label}".`);
        else if (Number.isNaN(n)) errors.push(`"${p.label}" deve ser um número maior que zero.`);
    }
    return errors;
}

/**
 * Monta a fórmula (${...}) a partir do modelo e dos números digitados; null se houver erro nos campos.
 *   mlkg_dose → ${arredondar(min(X*peso, MAX), 1)}   (sem MAX: ${arredondar(X*peso, 1)}; resultado em mL com 1 casa)
 *   mgkg_dose → ${min(X*peso, MAX)}         (sem MAX: ${X*peso})
 *   mgkg_dia  → ${min(X*peso/doses_dia, MAX)}
 *   gotas_kg  → ${teto(X*peso)}
 *   ml_conc   → ${arredondar(min(X*peso, MAX)/CONC, 1)}
 *   livre     → ${fórmula}
 */
export function buildFormula(template, params = {}) {
    if (validateTemplateParams(template, params).length) return null;
    if (template === 'livre') return '${' + String(params.formula).trim() + '}';

    const x = lit(num(params.x));
    const max = num(params.max);
    const capped = (expr) => max ? `min(${expr}, ${lit(max)})` : expr;

    if (template === 'mlkg_dose') return '${' + `arredondar(${capped(`${x}*peso`)}, 1)` + '}';
    if (template === 'mgkg_dose') return '${' + capped(`${x}*peso`) + '}';
    if (template === 'mgkg_dia')  return '${' + capped(`${x}*peso/doses_dia`) + '}';
    if (template === 'gotas_kg')  return '${' + `teto(${x}*peso)` + '}';
    if (template === 'ml_conc')   return '${' + `arredondar(${capped(`${x}*peso`)}/${lit(num(params.conc))}, 1)` + '}';
    return null;
}

const fmt = (n) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2, useGrouping: false }).format(n);

/**
 * Calcula o modelo com os dados do paciente e devolve a memória de cálculo legível.
 * Ex.: "10 mg/kg × 68 kg = 680 mg → limite 500 mg"
 * @param {{ peso?: number, doses_dia?: number|null }} ctx
 * @returns {{ value: number|null, unit: string, memory: string, missing: string[] }}
 *   `missing`: dados que faltam ('peso', 'doses_dia'). Fórmula livre não é calculada aqui (value null).
 */
export function explainTemplate(template, params = {}, ctx = {}) {
    const t = FORMULA_TEMPLATES.find(x => x.value === template);
    const out = { value: null, unit: t?.unit ?? '', memory: '', missing: [] };
    if (!t || template === 'livre' || validateTemplateParams(template, params).length) return out;

    const peso = Number(ctx.peso) || 0;
    const dd = ctx.doses_dia ?? null;
    if (!(peso > 0)) out.missing.push('peso');
    if (template === 'mgkg_dia' && !(dd > 0)) out.missing.push('doses_dia');
    if (out.missing.length) return out;

    const x = num(params.x);
    const max = num(params.max);
    const steps = [];
    let v;
    if (template === 'mlkg_dose') {
        v = x * peso;
        steps.push(`${fmt(x)} mL/kg × ${fmt(peso)} kg = ${fmt(v)} mL`);
        if (max && v > max) { v = max; steps.push(`limite ${fmt(max)} mL`); }
        const rounded = Math.round(v * 10) / 10;
        if (rounded !== v) steps.push(`${fmt(rounded)} mL (1 casa decimal)`);
        out.value = rounded;
        out.memory = steps.join(' → ');
        return out;
    }
    if (template === 'mgkg_dose' || template === 'ml_conc') {
        v = x * peso;
        steps.push(`${fmt(x)} mg/kg × ${fmt(peso)} kg = ${fmt(v)} mg`);
    } else if (template === 'mgkg_dia') {
        v = (x * peso) / dd;
        steps.push(`${fmt(x)} mg/kg/dia × ${fmt(peso)} kg ÷ ${fmt(dd)} doses = ${fmt(v)} mg`);
    } else if (template === 'gotas_kg') {
        v = Math.ceil(Number((x * peso).toFixed(6)));
        steps.push(`${fmt(x)} gota/kg × ${fmt(peso)} kg = ${fmt(x * peso)} → ${fmt(v)} gotas`);
    }
    if (max && v > max && template !== 'gotas_kg') {
        v = max;
        steps.push(`limite ${fmt(max)} mg`);
    }
    if (template === 'ml_conc') {
        const conc = num(params.conc);
        const ml = Math.round((v / conc) * 10) / 10;
        steps.push(`${fmt(v)} mg ÷ ${fmt(conc)} mg/mL = ${fmt(ml)} mL`);
        v = ml;
    }
    out.value = v;
    out.memory = steps.join(' → ');
    return out;
}

/** A fórmula usa `doses_dia`? (para avisar quando a frequência não permite calcular) */
export const usesDosesPerDay = (text) => /\bdoses_dia\b/.test(String(text ?? ''));
