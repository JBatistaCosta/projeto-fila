// src/utils/posology.js
// Posologia estruturada: dose, via, frequência e duração.
// O texto da posologia (`usage`) continua sendo o que vai para a impressão; a estrutura
// serve para gerar esse texto, sugerir o total e permitir verificações futuras (dose máxima etc.).

export const DOSE_UNITS = [
    { value: 'comprimido', plural: 'comprimidos', pack: 'comprimido' },
    { value: 'cápsula',    plural: 'cápsulas',    pack: 'cápsula' },
    { value: 'ampola',     plural: 'ampolas',     pack: 'ampola' },
    { value: 'sachê',      plural: 'sachês',      pack: 'sachê' },
    { value: 'supositório', plural: 'supositórios', pack: 'supositório' },
    { value: 'adesivo',    plural: 'adesivos',    pack: 'adesivo' },
    { value: 'mL',         plural: 'mL',          pack: null },
    { value: 'gota',       plural: 'gotas',       pack: null },
    { value: 'mg',         plural: 'mg',          pack: null },
    { value: 'g',          plural: 'g',           pack: null },
    { value: 'mcg',        plural: 'mcg',         pack: null },
    { value: 'UI',         plural: 'UI',          pack: null },
    { value: 'jato',       plural: 'jatos',       pack: null },
    { value: 'aplicação',  plural: 'aplicações',  pack: null },
    { value: 'cm de pomada',  plural: 'cm de pomada',  pack: null },
    { value: 'fina camada',  plural: 'finas camadas',  pack: null },
    { value: 'colher de chá',  plural: 'colheres de chá',  pack: null, ml: 5 },
    { value: 'colher de sopa', plural: 'colheres de sopa', pack: null, ml: 15 },
    { value: 'colher de sobremesa', plural: 'colheres de sobremesa', pack: null, ml: 10 },
    { value: 'xícara de chá',  plural: 'xícaras de chá',  pack: null, ml: 240 },
    { value: 'xícara de café', plural: 'xícaras de café', pack: null, ml: 50 },
    { value: 'copo',           plural: 'copos',           pack: null, ml: 200 },
    { value: 'mL/h',        plural: 'mL/h',        pack: null, infusao: true },
    { value: 'mg/h',        plural: 'mg/h',        pack: null, infusao: true },
    { value: 'mcg/kg/min',  plural: 'mcg/kg/min',  pack: null, infusao: true },
];

/** Unidade de velocidade de infusão (mL/h, mg/h, mcg/kg/min): a dose já é "por tempo", sem frequência. */
export const ehUnidadeInfusao = (unit) => !!DOSE_UNITS.find((u) => u.value === unit)?.infusao;

export const ROUTES = [
    { value: 'oral',         label: 'Oral',         verb: 'Tomar',      phrase: 'por via oral' },
    { value: 'sublingual',   label: 'Sublingual',   verb: 'Tomar',      phrase: 'por via sublingual' },
    { value: 'intramuscular', label: 'Intramuscular (IM)', verb: 'Aplicar', phrase: 'por via intramuscular' },
    { value: 'intravenosa',  label: 'Intravenosa (IV)',   verb: 'Administrar', phrase: 'por via intravenosa' },
    { value: 'subcutanea',   label: 'Subcutânea (SC)',    verb: 'Aplicar', phrase: 'por via subcutânea' },
    { value: 'topica',       label: 'Tópica',       verb: 'Aplicar',    phrase: 'por via tópica' },
    { value: 'oftalmica',    label: 'Oftálmica',    verb: 'Instilar',   phrase: 'por via oftálmica' },
    { value: 'otologica',    label: 'Otológica',    verb: 'Instilar',   phrase: 'por via otológica' },
    { value: 'nasal',        label: 'Nasal',        verb: 'Instilar',   phrase: 'por via nasal' },
    { value: 'inalatoria',   label: 'Inalatória',   verb: 'Inalar',     phrase: 'por via inalatória' },
    { value: 'retal',        label: 'Retal',        verb: 'Inserir',    phrase: 'por via retal' },
    { value: 'vaginal',      label: 'Vaginal',      verb: 'Inserir',    phrase: 'por via vaginal' },
    { value: 'transdermica', label: 'Transdérmica', verb: 'Aplicar',    phrase: 'por via transdérmica' },
    { value: 'inalatoria_oral',  label: 'Inalatória oral',  verb: 'Inalar', phrase: 'por via inalatória oral' },
    { value: 'inalatoria_nasal', label: 'Inalatória nasal', verb: 'Inalar', phrase: 'por via inalatória nasal' },
    { value: 'sonda_nasogastrica', label: 'Sonda nasogástrica (SNG)', verb: 'Administrar', phrase: 'por sonda nasogástrica' },
    { value: 'sonda_nasoenterica', label: 'Sonda nasoentérica (SNE)', verb: 'Administrar', phrase: 'por sonda nasoentérica' },
];

/**
 * Via fora da lista ("Outra"): o texto digitado vira o valor de `route` e entra na frase exatamente como escrito
 * (ex.: "por gastrostomia"). Até este limite de caracteres.
 */
export const MAX_ROUTE_TEXT = 80;

export const FREQUENCY_KINDS = [
    { value: 'interval', label: 'De X em X horas' },
    { value: 'daily',    label: 'X vezes ao dia' },
    { value: 'days',     label: 'A cada N dias' },
    { value: 'weekly',   label: 'N vezes por semana' },
    { value: 'monthly',  label: 'N vezes por mês' },
    { value: 'weekdays', label: 'Dias da semana' },
    { value: 'prn',      label: 'Se necessário' },
    { value: 'once',     label: 'Dose única' },
];

export const DURATION_UNITS = [
    { value: 'dias',     label: 'dias',     days: 1 },
    { value: 'semanas',  label: 'semanas',  days: 7 },
    { value: 'meses',    label: 'meses',    days: 30 },
    { value: 'continuo', label: 'uso contínuo', days: null },
];

/** Condição de uso (bloco "Condição"). Valor fora da lista = texto livre do médico. */
export const CONDITIONS = [
    { value: 'dor',     label: 'Dor',      phrase: 'se dor' },
    { value: 'febre',   label: 'Febre',    phrase: 'se febre' },
    { value: 'nausea',  label: 'Náusea',   phrase: 'se náuseas ou vômitos' },
    { value: 'colica',  label: 'Cólica',   phrase: 'se cólica' },
    { value: 'prurido', label: 'Coceira',  phrase: 'se coceira' },
    { value: 'falta_ar', label: 'Falta de ar', phrase: 'se falta de ar' },
];

/** Momento da dose (bloco "Momento"). Valor fora da lista = texto livre do médico. */
export const TIMINGS = [
    { value: 'jejum',           label: 'Em jejum',        phrase: 'em jejum' },
    { value: 'antes_refeicoes', label: 'Antes das refeições', phrase: 'antes das refeições' },
    { value: 'apos_refeicoes',  label: 'Após as refeições',   phrase: 'após as refeições' },
    { value: 'manha',           label: 'Pela manhã',      phrase: 'pela manhã' },
    { value: 'noite',           label: 'À noite',         phrase: 'à noite' },
    { value: 'ao_deitar',       label: 'Ao deitar',       phrase: 'ao deitar' },
];

/**
 * Ordem padrão dos blocos na frase. "note:N" é a N-ésima observação livre.
 * A dose fica sempre no início (a frase começa pelo verbo + dose).
 */
export const DEFAULT_ORDER = ['dose', 'route', 'frequency', 'timing', 'duration', 'condition'];

/** Limites de tamanho dos textos livres. */
const MAX_FREE_TEXT = 80;
const MAX_NOTE = 200;

/** Dias da semana (1 = segunda ... 7 = domingo). `art`: "às" (feminino) ou "aos" (masculino). */
export const WEEKDAYS = [
    { n: 1, short: 'Seg', plural: 'segundas', art: 'às' },
    { n: 2, short: 'Ter', plural: 'terças',   art: 'às' },
    { n: 3, short: 'Qua', plural: 'quartas',  art: 'às' },
    { n: 4, short: 'Qui', plural: 'quintas',  art: 'às' },
    { n: 5, short: 'Sex', plural: 'sextas',   art: 'às' },
    { n: 6, short: 'Sáb', plural: 'sábados',  art: 'aos' },
    { n: 7, short: 'Dom', plural: 'domingos', art: 'aos' },
];

/** "1,3,5" → [1, 3, 5] (ordenado, sem repetição); null se algum valor for inválido ou a lista for vazia. */
export function parseWeekdays(value) {
    const parts = String(value ?? '').split(',').map(x => x.trim()).filter(Boolean);
    if (parts.length === 0 || parts.length > 7) return null;
    const nums = parts.map(Number);
    if (nums.some(n => !Number.isInteger(n) || n < 1 || n > 7)) return null;
    return [...new Set(nums)].sort((a, b) => a - b);
}

const joinList = (items) => items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;

function weekdaysText(value) {
    const days = parseWeekdays(value);
    if (!days) return '';
    if (days.length === 7) return 'todos os dias';
    if (days.length === 5 && days.every((d, i) => d === i + 1)) return 'de segunda a sexta';
    const groups = ['às', 'aos'].map(art => ({
        art,
        names: days.map(d => WEEKDAYS[d - 1]).filter(w => w.art === art).map(w => w.plural),
    })).filter(g => g.names.length > 0);
    return groups.map(g => `${g.art} ${joinList(g.names)}`).join(' e ');
}

const hasFormula = (s) => String(s ?? '').includes('${');
const toNumber = (s) => {
    const n = parseFloat(String(s ?? '').trim().replace(',', '.'));
    return Number.isFinite(n) ? n : null;
};

/** Normaliza (e limpa vazios) a estrutura vinda do formulário; devolve null se nada foi preenchido. */
export function normalizePosology(raw = {}) {
    const doseQty  = String(raw.dose?.qty ?? '').trim();
    const doseUnit = String(raw.dose?.unit ?? '').trim();
    const route    = String(raw.route ?? '').trim();
    const fKind    = String(raw.frequency?.kind ?? '').trim();
    const fValue   = String(raw.frequency?.value ?? '').trim();
    const dUnit    = String(raw.duration?.unit ?? '').trim();
    const dValue   = String(raw.duration?.value ?? '').trim();

    const condition = String(raw.condition ?? '').trim();
    const timing    = String(raw.timing ?? '').trim();
    // Observações: cada uma tem um modo ('inline' = entra na posição do bloco; 'sentence' = frase separada no fim,
    // que é o padrão de itens antigos sem `note_modes`). Os modos acompanham as observações que sobram após limpar vazias.
    const rawModes  = Array.isArray(raw.note_modes) ? raw.note_modes : [];
    const notePairs = (Array.isArray(raw.notes) ? raw.notes : [])
        .map((n, i) => ({ text: String(n ?? '').trim(), mode: rawModes[i] === 'inline' ? 'inline' : 'sentence' }))
        .filter(x => x.text);
    const notes     = notePairs.map(x => x.text);

    const p = {
        dose:      (doseQty || doseUnit) ? { qty: doseQty, unit: doseUnit } : null,
        route:     route || null,
        frequency: fKind ? { kind: fKind, value: fValue } : null,
        duration:  dUnit ? { value: dUnit === 'continuo' ? '' : dValue, unit: dUnit } : null,
    };
    // Campos dos blocos extras: só aparecem quando usados (itens antigos ficam iguais).
    if (p.dose && raw.dose?.formula_meta?.template) {
        p.dose.formula_meta = {
            template: String(raw.dose.formula_meta.template),
            params: { ...(raw.dose.formula_meta.params || {}) },
        };
    }
    if (condition) p.condition = condition;
    if (timing) p.timing = timing;
    if (notes.length) p.notes = notes;
    if (notePairs.some(x => x.mode === 'inline')) p.note_modes = notePairs.map(x => x.mode);
    if (!(p.dose || p.route || p.frequency || p.duration || p.condition || p.timing || p.notes)) return null;
    if (Array.isArray(raw.order) && raw.order.length) {
        const order = normalizeOrder(raw.order, p);
        if (order.join() !== normalizeOrder(null, p).join()) p.order = order;
    }
    return p;
}

/** Chaves dos blocos presentes em `p` (as observações viram "note:0", "note:1"...). */
function presentKeys(p) {
    const keys = DEFAULT_ORDER.filter(k => p?.[k]);
    (p?.notes || []).forEach((_, i) => keys.push(`note:${i}`));
    return keys;
}

/**
 * Ordem dos blocos: mantém a ordem pedida só com blocos existentes, sem repetir;
 * dose sempre primeiro; blocos esquecidos entram no fim na ordem padrão.
 * Sem `order` (itens antigos) → ordem padrão.
 */
export function normalizeOrder(order, p) {
    const present = presentKeys(p);
    const out = [];
    for (const k of Array.isArray(order) ? order : []) {
        const key = String(k);
        if (present.includes(key) && !out.includes(key)) out.push(key);
    }
    for (const k of present) if (!out.includes(k)) out.push(k);
    if (out.includes('dose')) { out.splice(out.indexOf('dose'), 1); out.unshift('dose'); }
    return out;
}

/** Erros que impedem usar a estrutura (valores inválidos ou incompletos). */
export function validatePosology(p) {
    const errors = [];
    if (!p) return errors;

    if (p.dose) {
        if (!p.dose.qty) errors.push('Informe a quantidade da dose.');
        else if (!hasFormula(p.dose.qty)) {
            const n = toNumber(p.dose.qty);
            if (n === null || n <= 0) errors.push('A quantidade da dose deve ser um número maior que zero.');
        }
        if (!p.dose.unit) errors.push('Informe a unidade da dose.');
    }
    if (p.frequency) {
        const { kind, value } = p.frequency;
        const RULES = {
            interval: { min: 1, max: 72, msg: 'O intervalo entre doses deve ser um número inteiro de horas (1 a 72).' },
            daily:    { min: 1, max: 24, msg: 'O número de vezes ao dia deve ser um inteiro de 1 a 24.' },
            days:     { min: 2, max: 60, msg: 'O intervalo entre doses deve ser um número inteiro de dias (2 a 60).' },
            weekly:   { min: 1, max: 7,  msg: 'O número de vezes por semana deve ser um inteiro de 1 a 7.' },
            monthly:  { min: 1, max: 31, msg: 'O número de vezes por mês deve ser um inteiro de 1 a 31.' },
        };
        if (kind === 'weekdays') {
            if (!parseWeekdays(value)) errors.push('Escolha ao menos um dia da semana.');
        }
        const rule = RULES[kind];
        if (rule) {
            const n = toNumber(value);
            if (n === null || !Number.isInteger(n) || n < rule.min || n > rule.max) errors.push(rule.msg);
        }
    }
    if (p.duration && p.duration.unit !== 'continuo') {
        const n = toNumber(p.duration.value);
        if (n === null || !Number.isInteger(n) || n < 1 || n > 3650)
            errors.push('A duração deve ser um número inteiro maior que zero.');
    }
    if (p.route && !ROUTES.some(r => r.value === p.route) && p.route.length > MAX_ROUTE_TEXT) errors.push(`A via de administração deve ter no máximo ${MAX_ROUTE_TEXT} caracteres.`);
    if (p.condition && p.condition.length > MAX_FREE_TEXT) errors.push(`A condição deve ter no máximo ${MAX_FREE_TEXT} caracteres.`);
    if (p.timing && p.timing.length > MAX_FREE_TEXT) errors.push(`O momento da dose deve ter no máximo ${MAX_FREE_TEXT} caracteres.`);
    if ((p.notes || []).some(n => n.length > MAX_NOTE)) errors.push(`Cada observação deve ter no máximo ${MAX_NOTE} caracteres.`);
    return errors;
}

/**
 * Quantidade como número escrito com segurança (regras do NHS Dose Syntax): zero à esquerda obrigatório (",5" → "0,5"),
 * zero à direita proibido ("5,0" → "5", "0,50" → "0,5") e vírgula decimal. Fórmulas e textos não numéricos ficam como estão.
 */
export function qtyTexto(qty) {
    const t = String(qty ?? '').trim();
    if (!/^\d*[.,]?\d*$/.test(t) || !/\d/.test(t)) return t;
    let [int, frac = ''] = t.replace('.', ',').split(',');
    frac = frac.replace(/0+$/, '');
    if (!int) int = '0';
    return frac ? `${int},${frac}` : int;
}

export function doseText(dose) {
    if (!dose?.qty || !dose?.unit) return '';
    const unit = DOSE_UNITS.find(u => u.value === dose.unit);
    const q = qtyTexto(dose.qty);
    // "1 fina camada" lê-se "fina camada" (sem número)
    if (dose.unit === 'fina camada' && String(dose.qty).trim() === '1') return 'fina camada';
    if (!unit) return `${q} ${dose.unit}`;
    const n = toNumber(dose.qty);
    // fórmula (${...}) não tem valor conhecido na hora: usa o plural
    const plural = hasFormula(dose.qty) || (n !== null && n > 1);
    // medida caseira: o valor em mL vem entre parênteses (a conferir: colher de chá 5 mL, sobremesa 10, sopa 15, xícara de chá 240, de café 50, copo 200)
    const ml = unit.ml && n !== null && !hasFormula(dose.qty) ? ` (${qtyTexto(String(Math.round(n * unit.ml * 100) / 100))} mL)` : '';
    return `${q} ${plural ? unit.plural : unit.value}${ml}`;
}

export function frequencyText(f) {
    if (!f) return '';
    const n = toNumber(f.value);
    if (f.kind === 'interval' && n) return `de ${n}/${n} horas`;
    if (f.kind === 'daily' && n)    return n === 1 ? '1 vez ao dia' : `${n} vezes ao dia`;
    if (f.kind === 'days' && n)     return `a cada ${n} dias`;
    if (f.kind === 'weekly' && n)   return n === 1 ? '1 vez por semana' : `${n} vezes por semana`;
    if (f.kind === 'monthly' && n)  return n === 1 ? '1 vez ao mês' : `${n} vezes ao mês`;
    if (f.kind === 'weekdays')      return weekdaysText(f.value);
    if (f.kind === 'prn')           return 'se necessário';
    if (f.kind === 'once')          return 'em dose única';
    return '';
}

export function durationText(d) {
    if (!d) return '';
    if (d.unit === 'continuo') return 'uso contínuo';
    const n = toNumber(d.value);
    if (!n) return '';
    const unit = d.unit === 'dias' ? (n === 1 ? 'dia' : 'dias')
        : d.unit === 'semanas' ? (n === 1 ? 'semana' : 'semanas')
        : d.unit === 'meses' ? (n === 1 ? 'mês' : 'meses') : d.unit;
    return `por ${n} ${unit}`;
}

const conditionText = (c) => c ? (CONDITIONS.find(x => x.value === c)?.phrase ?? c) : '';
const timingText = (t) => t ? (TIMINGS.find(x => x.value === t)?.phrase ?? t) : '';

/** Observação livre vira frase própria: primeira letra maiúscula e ponto final. */
function noteSentence(n) {
    const t = String(n ?? '').trim();
    if (!t) return '';
    const s = t[0].toUpperCase() + t.slice(1);
    return /[.!?]$/.test(s) ? s : s + '.';
}

/**
 * Texto da posologia a partir da estrutura, seguindo a ordem dos blocos (`order`).
 * Ex.: "Tomar 1 comprimido por via oral, de 8/8 horas, por 7 dias."
 * - A dose abre a frase (verbo escolhido pela via); a via logo após a dose fica colada a ela.
 * - Dose única não leva duração; "se necessário" some quando há uma condição (ex.: "se dor").
 * - Observações livres: em modo 'inline' entram na posição do bloco (texto que começa com + - / ( cola na parte anterior);
 *   em modo 'sentence' (padrão de itens antigos) viram frases próprias depois da frase principal.
 * Sem dose não gera texto ('').
 */
export function composePosology(p) {
    if (!p?.dose) return '';
    // "1 aplicação" por via tópica = sem dose escrita ("Aplicar por via tópica, 2 vezes ao dia")
    const semDose = p.dose.unit === 'aplicação' && String(p.dose.qty).trim() === '1' && p.route === 'topica';
    const dose = semDose ? '-' : doseText(p.dose);
    if (!dose) return '';

    const route = ROUTES.find(r => r.value === p.route);
    // pomada e camada: sempre "Aplicar" (mesmo na via oftálmica, que usa "Instilar" para gotas)
    const verb = ['cm de pomada', 'fina camada'].includes(p.dose.unit) ? 'Aplicar' : route?.verb || (['comprimido', 'cápsula'].includes(p.dose.unit) ? 'Tomar' : 'Usar');
    const routePhrase = route ? route.phrase : (p.route || '');

    const segText = {
        route: routePhrase,
        frequency: p.frequency?.kind === 'prn' && p.condition ? '' : frequencyText(p.frequency),
        duration: p.frequency?.kind === 'once' ? '' : durationText(p.duration),
        timing: timingText(p.timing),
        condition: conditionText(p.condition),
    };

    const order = normalizeOrder(p.order, p);
    const parts = [semDose ? verb : `${verb} ${dose}`];
    const notes = [];
    let prev = 'dose';   // último bloco que entrou na frase (observação em frase separada não conta)
    for (let i = 1; i < order.length; i++) {
        const key = order[i];
        if (key.startsWith('note:')) {
            const idx = Number(key.slice(5));
            const raw = String(p.notes?.[idx] ?? '').trim();
            if (!raw) continue;
            if (p.note_modes?.[idx] !== 'inline') { notes.push(noteSentence(raw)); continue; }
            // observação dentro da frase, na posição do bloco: "+ 10ml AD" cola na parte anterior; as demais entram após vírgula
            if (/^[+\-/(]/.test(raw)) parts[parts.length - 1] += ` ${raw}`;
            else parts.push(raw);
            prev = key;
            continue;
        }
        const text = segText[key];
        if (!text) continue;
        // via logo após a dose: "Tomar 1 comprimido por via oral" (sem vírgula)
        if (key === 'route' && prev === 'dose') parts[0] += ` ${text}`;
        else parts.push(text);
        prev = key;
    }
    return [parts.join(', ') + '.', ...notes.filter(Boolean)].join(' ');
}

/**
 * Total sugerido (quantidade × doses por dia × dias) quando tudo é numérico e a unidade da dose
 * é uma unidade contável de embalagem (comprimido, cápsula, ampola...). Senão, null.
 * É só uma sugestão: o médico confere.
 * @returns {{ qty: string, unit: string } | null}
 */
export function suggestTotal(p) {
    if (!p?.dose || validatePosology(p).length > 0) return null;
    if (hasFormula(p.dose.qty)) return null;
    const unit = DOSE_UNITS.find(u => u.value === p.dose.unit);
    if (!unit?.pack) return null;
    const qty = toNumber(p.dose.qty);
    if (qty === null) return null;

    const cd = countDoses(p);
    if (!cd) return null;
    const total = Math.ceil(Number((qty * cd.doses).toFixed(6)));
    return { qty: String(total), unit: unit.pack };
}

/** Doses por dia para fórmulas (`doses_dia`): só "de X em X horas" e "X vezes ao dia". */
export function dosesPerDayOf(frequency) {
    const n = parseFloat(String(frequency?.value ?? '').replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) return null;
    if (frequency.kind === 'interval') return 24 / n;
    if (frequency.kind === 'daily') return n;
    return null;
}

/**
 * Quantas doses a posologia prevê no período, e quantos dias ele tem.
 * Dose única = 1 dose (dias = null). Sem frequência numérica ou com uso contínuo → null.
 * @returns {{ doses: number, days: number|null } | null}
 */
export function countDoses(p) {
    const f = p?.frequency;
    if (!f || validatePosology(p).length > 0) return null;
    if (f.kind === 'once') return { doses: 1, days: null };
    if (!['interval', 'daily', 'days', 'weekly', 'monthly', 'weekdays'].includes(f.kind)) return null;

    const dur = DURATION_UNITS.find(u => u.value === p.duration?.unit);
    if (!dur?.days) return null;
    const days = toNumber(p.duration.value) * dur.days;
    const n = f.kind === 'weekdays' ? (parseWeekdays(f.value)?.length ?? null) : toNumber(f.value);
    if (n === null) return null;

    // número de doses no período (contas inteiras, para não errar por arredondamento de ponto flutuante)
    const doses = f.kind === 'interval' ? (24 * days) / n
        : f.kind === 'daily' ? n * days
        : f.kind === 'days' ? days / n          // 1 dose a cada N dias: dias 0, N, 2N...
        : f.kind === 'monthly' ? (n * days) / 30   // N vezes por mês (mês = 30 dias, como a duração em meses)
        : (n * days) / 7;                       // N vezes por semana (ou N dias escolhidos da semana)
    return { doses, days };
}

// ── Atalhos da tela (botões + caixa "outro") ────────────────────────────────

/** Intervalos (em horas) mais comuns: viram botões; qualquer outro valor vai na caixa "outro". */
export const FREQUENCY_CHIPS = [4, 6, 8, 12, 24];
/** Durações (em dias) mais comuns. */
export const DURATION_CHIPS = [3, 5, 7, 10, 14, 30, 60];
/** Doses mais comuns (valor em formato pt-BR). */
export const DOSE_CHIPS = [
    { label: '½', value: '0,5' },
    { label: '1', value: '1' },
    { label: '2', value: '2' },
];

/** Quantidades mais comuns de "N vezes por período" (botões 1× a 5×). */
export const TIMES_CHIPS = [1, 2, 3, 4, 5];
/** Períodos do "N vezes por...": ao dia, por semana, ao mês (valor = `frequency.kind`). */
export const TIMES_PERIODS = [
    { value: 'daily',   label: 'ao dia' },
    { value: 'weekly',  label: 'por semana' },
    { value: 'monthly', label: 'ao mês' },
];

/** Frequências espaçadas mais comuns (botões da segunda linha). */
export const SPACED_FREQUENCY_CHIPS = [
    { kind: 'days',   value: 2, label: 'A cada 2 dias' },
    { kind: 'days',   value: 3, label: 'A cada 3 dias' },
    { kind: 'weekly', value: 1, label: '1×/semana' },
    { kind: 'weekly', value: 2, label: '2×/semana' },
    { kind: 'weekly', value: 3, label: '3×/semana' },
];

/**
 * Interpreta o texto da caixa "outro" da frequência.
 *   "5", "5h", "5/5"          → de 5 em 5 horas
 *   "3x", "3 x", "3x/dia"     → 3 vezes ao dia
 *   "3d", "3 dias"            → a cada 3 dias ("1d" equivale a 1 vez ao dia)
 *   "2x/sem", "2x semana", "semanal" → 2 vezes por semana (semanal = 1)
 *   "2x/mes", "mensal"       → 2 vezes ao mês (mensal = 1)
 *   "seg qua sex", "terça e quinta", "sab, dom" → nos dias da semana indicados
 * Devolve null se vazio ou fora dos limites (1 a 72 h; 1 a 24 vezes ao dia; 2 a 60 dias; 1 a 7 vezes por semana; 1 a 31 vezes ao mês).
 * @returns {{ kind: 'interval'|'daily'|'days'|'weekly'|'monthly'|'weekdays', value: string } | null}
 */
export function parseFrequencyInput(text) {
    const t = String(text ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (!t) return null;

    if (t === 'semanal') return { kind: 'weekly', value: '1' };
    if (t === 'mensal') return { kind: 'monthly', value: '1' };

    // Dias da semana por extenso ou abreviados: "seg qua sex", "terça e quinta", "sab, dom"
    if (!/\d/.test(t)) {
        const TOKEN = /(seg|ter|qua|qui|sex|sab|dom)[a-z]*(?:-feiras?)?/g;
        const idx = { seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6, dom: 7 };
        const found = [...t.matchAll(TOKEN)].map(m => idx[m[1]]);
        const rest = t.replace(TOKEN, '#').replace(/\be\b/g, '');
        if (found.length > 0 && /^[#\s,;\/+-]*$/.test(rest)) {
            return { kind: 'weekdays', value: [...new Set(found)].sort((a, b) => a - b).join(',') };
        }
    }

    let m = t.match(/^(\d{1,2})\s*x\s*\/?\s*(?:mes|meses)$/);
    if (m) {
        const n = Number(m[1]);
        return n >= 1 && n <= 31 ? { kind: 'monthly', value: String(n) } : null;
    }
    m = t.match(/^(\d{1,2})\s*x\s*\/?\s*(?:sem|semana)$/);
    if (m) {
        const n = Number(m[1]);
        return n >= 1 && n <= 7 ? { kind: 'weekly', value: String(n) } : null;
    }
    m = t.match(/^(\d{1,2})\s*x(?:\s*\/?\s*dia)?$/);
    if (m) {
        const n = Number(m[1]);
        return n >= 1 && n <= 24 ? { kind: 'daily', value: String(n) } : null;
    }
    m = t.match(/^(\d{1,2})\s*(?:d|dia|dias)$/);
    if (m) {
        const n = Number(m[1]);
        if (n === 1) return { kind: 'daily', value: '1' };
        return n >= 2 && n <= 60 ? { kind: 'days', value: String(n) } : null;
    }
    m = t.match(/^(\d{1,2})(?:\s*\/\s*\1)?\s*h?$/);
    if (m) {
        const n = Number(m[1]);
        return n >= 1 && n <= 72 ? { kind: 'interval', value: String(n) } : null;
    }
    return null;
}

/**
 * Interpreta o texto da caixa "outro" da duração.
 *   "21", "21d" → 21 dias;  "2s", "2 sem" → 2 semanas;  "1m", "1 mês" → 1 mês
 * @returns {{ value: string, unit: 'dias'|'semanas'|'meses' } | null}
 */
export function parseDurationInput(text) {
    const t = String(text ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const m = t.match(/^(\d{1,4})\s*(d|dia|dias|s|sem|semana|semanas|m|mes|meses)?$/);
    if (!m) return null;
    const n = Number(m[1]);
    if (n < 1 || n > 3650) return null;
    const u = m[2] || 'd';
    const unit = u[0] === 'd' ? 'dias' : u[0] === 's' ? 'semanas' : 'meses';
    return { value: String(n), unit };
}
