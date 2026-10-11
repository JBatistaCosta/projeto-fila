// src/utils/caseLogic.js
// Prescrição por CASOS: "Caso 1 [condição] → [prescrição]; Caso 2 [condição] → [prescrição]; caso contrário → [prescrição]".
// Funções puras (sem DOM): álgebra de intervalos, avaliação das condições com os dados do paciente e teste de cobertura
// (lacunas e sobreposições). O sistema só aplica o que o médico definiu e avisa as falhas; não sugere doses.
//
// Estrutura (árvore): cada nó fala de UM aspecto (idade, peso, altura, sc ou alergia):
//   Node = { aspect, cases: [{ label?, when: Cond, then: { rx } | { node: Node } }], otherwise?: { rx } | { node: Node } }
//   Cond = { type: 'cmp', aspect, op: '<'|'<='|'>'|'>='|'=', value }
//        | { type: 'between', aspect, lo, hi, loClosed?, hiClosed? }      (extremos fechados por padrão)
//        | { type: 'allergy', substance }
//        | { type: 'and'|'or'|'xor', args: Cond[] } | { type: 'not', arg: Cond }
// A "exceção" é um nó que vem antes (ex.: nó de alergia cujo "caso contrário" é o nó de idade).
// `rx` é a prescrição do caso (aqui opaca: quem usa decide o formato, ex.: a posologia estruturada).

// ── Aspectos e domínios ─────────────────────────────────────────────────────

/** Domínio biológico de cada aspecto numérico (a cobertura é testada dentro dele). */
export const ASPECTS = {
    idade:   { label: 'Idade',               unit: 'anos', domain: { lo: 0,   hi: 120 }, kind: 'number' },
    peso:    { label: 'Peso',                unit: 'kg',   domain: { lo: 0.3, hi: 300 }, kind: 'number' },
    altura:  { label: 'Altura',              unit: 'cm',   domain: { lo: 30,  hi: 250 }, kind: 'number' },
    sc:      { label: 'Superfície corporal', unit: 'm²',   domain: { lo: 0.1, hi: 3.5 }, kind: 'number' },
    alergia: { label: 'Alergia',             unit: '',     domain: null,                  kind: 'boolean' },
};

export const COMPARATORS = [
    { op: '<',  label: '<' },
    { op: '<=', label: '≤' },
    { op: '>',  label: '>' },
    { op: '>=', label: '≥' },
    { op: '=',  label: '=' },
];

/** Máximo de substâncias distintas num nó de alergia (a cobertura testa todas as combinações: 2^n). */
export const MAX_ALLERGY_VARS = 8;

const INF = Infinity;
const fmtNum = (n) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3, useGrouping: false }).format(n);

// ── Álgebra de intervalos (reta real, extremos abertos/fechados) ────────────
// IntervalSet = lista ordenada de { lo, hi, loC, hiC } disjuntos e não adjacentes.

const iv = (lo, hi, loC, hiC) => ({ lo, hi, loC, hiC });

function isValidInterval(a) {
    return a.lo < a.hi || (a.lo === a.hi && a.loC && a.hiC);
}

/** Ordena e funde intervalos que se sobrepõem ou se tocam com pelo menos um extremo fechado. */
export function normalizeSet(list) {
    const items = list.filter(isValidInterval).map(a => ({ ...a })).sort((a, b) => a.lo - b.lo || (b.loC ? 1 : 0) - (a.loC ? 1 : 0));
    const out = [];
    for (const cur of items) {
        const last = out[out.length - 1];
        if (last && (cur.lo < last.hi || (cur.lo === last.hi && (cur.loC || last.hiC)))) {
            if (cur.hi > last.hi) { last.hi = cur.hi; last.hiC = cur.hiC; }
            else if (cur.hi === last.hi) last.hiC = last.hiC || cur.hiC;
        } else out.push(cur);
    }
    return out;
}

export const unionSets = (a, b) => normalizeSet([...a, ...b]);

export function intersectSets(a, b) {
    const out = [];
    for (const x of a) for (const y of b) {
        let lo, loC, hi, hiC;
        if (x.lo > y.lo) { lo = x.lo; loC = x.loC; } else if (x.lo < y.lo) { lo = y.lo; loC = y.loC; } else { lo = x.lo; loC = x.loC && y.loC; }
        if (x.hi < y.hi) { hi = x.hi; hiC = x.hiC; } else if (x.hi > y.hi) { hi = y.hi; hiC = y.hiC; } else { hi = x.hi; hiC = x.hiC && y.hiC; }
        const r = iv(lo, hi, loC, hiC);
        if (isValidInterval(r)) out.push(r);
    }
    return normalizeSet(out);
}

export function complementSet(a) {
    const out = [];
    let lo = -INF, loC = false;
    for (const x of normalizeSet(a)) {
        const gap = iv(lo, x.lo, loC, !x.loC);
        if (isValidInterval(gap)) out.push(gap);
        lo = x.hi; loC = !x.hiC;
    }
    const tail = iv(lo, INF, loC, false);
    if (isValidInterval(tail)) out.push(tail);
    return out;
}

export const differenceSets = (a, b) => intersectSets(a, complementSet(b));
export const xorSets = (a, b) => unionSets(differenceSets(a, b), differenceSets(b, a));
export const isEmptySet = (a) => normalizeSet(a).length === 0;

export function setContains(set, x) {
    return set.some(a => (x > a.lo || (x === a.lo && a.loC)) && (x < a.hi || (x === a.hi && a.hiC)));
}

// ── Condições ───────────────────────────────────────────────────────────────

/** Aspecto único de uma condição; lança erro se misturar aspectos (a árvore existe para isso). */
export function conditionAspect(cond) {
    if (!cond || typeof cond !== 'object') throw new Error('Condição vazia.');
    if (cond.type === 'cmp' || cond.type === 'between') {
        if (!ASPECTS[cond.aspect] || ASPECTS[cond.aspect].kind !== 'number') throw new Error(`Aspecto numérico desconhecido: ${cond.aspect}.`);
        return cond.aspect;
    }
    if (cond.type === 'allergy') return 'alergia';
    if (cond.type === 'not') return conditionAspect(cond.arg);
    if (cond.type === 'and' || cond.type === 'or' || cond.type === 'xor') {
        if (!Array.isArray(cond.args) || cond.args.length === 0) throw new Error('E/OU/XOU precisam de ao menos uma condição.');
        const set = new Set(cond.args.map(conditionAspect));
        if (set.size > 1) throw new Error(`Uma condição não pode misturar ${[...set].map(a => ASPECTS[a].label.toLowerCase()).join(' e ')}: use um conjunto de casos para cada aspecto.`);
        return [...set][0];
    }
    throw new Error(`Tipo de condição desconhecido: ${cond.type}.`);
}

/** Conjunto de valores (intervalos) em que a condição numérica é verdadeira. */
export function conditionToSet(cond) {
    switch (cond.type) {
        case 'cmp': {
            const v = Number(cond.value);
            if (cond.op === '<')  return [iv(-INF, v, false, false)];
            if (cond.op === '<=') return [iv(-INF, v, false, true)];
            if (cond.op === '>')  return [iv(v, INF, false, false)];
            if (cond.op === '>=') return [iv(v, INF, true, false)];
            if (cond.op === '=')  return [iv(v, v, true, true)];
            throw new Error(`Comparador desconhecido: ${cond.op}.`);
        }
        case 'between': return normalizeSet([iv(Number(cond.lo), Number(cond.hi), cond.loClosed !== false, cond.hiClosed !== false)]);
        case 'not': return complementSet(conditionToSet(cond.arg));
        case 'and': return cond.args.map(conditionToSet).reduce(intersectSets);
        case 'or':  return cond.args.map(conditionToSet).reduce(unionSets);
        case 'xor': return cond.args.map(conditionToSet).reduce(xorSets);
        default: throw new Error('Esta condição não é numérica.');
    }
}

/** Valida a condição: aspecto único, números finitos, "entre" com lo ≤ hi. Devolve lista de erros (vazia = ok). */
export function validateCondition(cond) {
    const errors = [];
    try { conditionAspect(cond); } catch (e) { return [e.message]; }
    (function walk(c) {
        if (c.type === 'cmp') {
            if (!COMPARATORS.some(x => x.op === c.op)) errors.push('Escolha um comparador.');
            if (!Number.isFinite(Number(c.value)) || c.value === '' || c.value === null) errors.push('Informe o valor da comparação.');
        } else if (c.type === 'between') {
            const lo = Number(c.lo), hi = Number(c.hi);
            if (!Number.isFinite(lo) || !Number.isFinite(hi) || c.lo === '' || c.hi === '') errors.push('Informe os dois extremos do "entre".');
            else if (lo > hi) errors.push('No "entre", o primeiro valor não pode ser maior que o segundo.');
        } else if (c.type === 'allergy') {
            if (!normalizeText(c.substance)) errors.push('Informe a substância da alergia.');
        } else if (c.type === 'not') walk(c.arg);
        else if (c.args) c.args.forEach(walk);
    })(cond);
    return [...new Set(errors)];
}

// ── Texto das condições e dos conjuntos ─────────────────────────────────────

function unitText(aspect) { const u = ASPECTS[aspect]?.unit; return u ? ` ${u}` : ''; }

/** "peso < 20 kg", "entre 10 e 20 kg", "alérgico a penicilina", "(A) E (B)", "NÃO (…)". */
export function describeCondition(cond) {
    switch (cond.type) {
        case 'cmp': {
            const a = ASPECTS[cond.aspect];
            const op = COMPARATORS.find(c => c.op === cond.op)?.label ?? cond.op;
            return `${a.label.toLowerCase()} ${op} ${fmtNum(Number(cond.value))}${unitText(cond.aspect)}`;
        }
        case 'between': {
            const a = ASPECTS[cond.aspect];
            const ex = (closed) => (closed === false ? ' (exclusivo)' : '');
            return `${a.label.toLowerCase()} entre ${fmtNum(Number(cond.lo))}${ex(cond.loClosed)} e ${fmtNum(Number(cond.hi))}${unitText(cond.aspect)}${ex(cond.hiClosed)}`;
        }
        case 'allergy': return `alérgico a ${String(cond.substance || '').trim()}`;
        case 'not': return `NÃO (${describeCondition(cond.arg)})`;
        case 'and': case 'or': case 'xor': {
            const word = { and: ' E ', or: ' OU ', xor: ' XOU ' }[cond.type];
            return cond.args.map(c => (c.type === 'and' || c.type === 'or' || c.type === 'xor' ? `(${describeCondition(c)})` : describeCondition(c))).join(word);
        }
        default: return '?';
    }
}

/** Um intervalo em texto: "até 10 kg", "acima de 20 kg", "de 12 a 18 anos", "exatamente 18 kg". */
export function describeInterval(a, aspect) {
    const u = unitText(aspect);
    const ex = (closed) => (closed ? '' : ' (exclusivo)');
    if (a.lo === a.hi) return `exatamente ${fmtNum(a.lo)}${u}`;
    if (a.lo === -INF) return a.hiC ? `até ${fmtNum(a.hi)}${u}` : `abaixo de ${fmtNum(a.hi)}${u}`;
    if (a.hi === INF) return a.loC ? `a partir de ${fmtNum(a.lo)}${u}` : `acima de ${fmtNum(a.lo)}${u}`;
    return `entre ${fmtNum(a.lo)}${u}${ex(a.loC)} e ${fmtNum(a.hi)}${u}${ex(a.hiC)}`;
}

export function describeSet(set, aspect) {
    return normalizeSet(set).map(a => describeInterval(a, aspect)).join('; ');
}

// ── Alergias (texto livre da triagem) ───────────────────────────────────────

const normalizeText = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const NO_ALLERGY = /^(nega|negado|nao|nenhuma|nenhum|sem alergias?|nao refere|nkda|nada)\b/;

/**
 * Texto livre ("Dipirona, Penicilina", "NEGA") → { informed, list }.
 * Vazio/indefinido = não informado (bloqueia casos de alergia); "Nega" = informado, sem alergias.
 */
export function parseAllergies(text) {
    const t = normalizeText(text);
    if (!t) return { informed: false, list: [] };
    if (NO_ALLERGY.test(t)) return { informed: true, list: [] };
    const list = t.split(/[,;/\n+]|\se\s/).map(s => s.trim()).filter(s => s.length >= 2);
    return { informed: true, list };
}

/** A substância citada na condição está entre as alergias do paciente? (comparação sem acento, por inclusão) */
export function hasAllergy(allergies, substance) {
    const s = normalizeText(substance);
    if (!s || !allergies) return false;
    return allergies.list.some(item => item === s || (s.length >= 4 && item.includes(s)) || (item.length >= 4 && s.includes(item)));
}

// ── Avaliação com os dados do paciente ──────────────────────────────────────

/**
 * Valor da condição para o paciente: true / false / null (dado ausente → não dá para decidir).
 * paciente: { idade, peso, altura, sc (números), alergias: { informed, list } }
 */
export function evalCondition(cond, patient) {
    switch (cond.type) {
        case 'cmp': case 'between': {
            const x = patient?.[cond.aspect];
            if (x === null || x === undefined || x === '' || !Number.isFinite(Number(x))) return null;
            return setContains(conditionToSet(cond), Number(x));
        }
        case 'allergy':
            if (!patient?.alergias?.informed) return null;
            return hasAllergy(patient.alergias, cond.substance);
        case 'not': { const v = evalCondition(cond.arg, patient); return v === null ? null : !v; }
        case 'and': {
            const vs = cond.args.map(c => evalCondition(c, patient));
            if (vs.includes(false)) return false;
            return vs.includes(null) ? null : true;
        }
        case 'or': {
            const vs = cond.args.map(c => evalCondition(c, patient));
            if (vs.includes(true)) return true;
            return vs.includes(null) ? null : false;
        }
        case 'xor': {
            const vs = cond.args.map(c => evalCondition(c, patient));
            if (vs.includes(null)) return null;
            return vs.filter(Boolean).length % 2 === 1;
        }
        default: return null;
    }
}

/** Valor do paciente para o aspecto, em texto: "peso 18 kg", "alergias: penicilina". */
export function describePatientValue(aspect, patient) {
    if (aspect === 'alergia') {
        const al = patient?.alergias;
        return !al?.informed ? 'alergias não informadas' : al.list.length ? `alergias: ${al.list.join(', ')}` : 'sem alergias';
    }
    const x = patient?.[aspect];
    return `${ASPECTS[aspect].label.toLowerCase()} ${fmtNum(Number(x))}${unitText(aspect)}`;
}

const missingDataMessage = (aspect) => ({
    idade:   'Informe a data de nascimento do paciente para escolher o caso.',
    peso:    'Informe o peso do paciente para escolher o caso.',
    altura:  'Informe a altura do paciente para escolher o caso.',
    sc:      'Informe peso e altura do paciente para calcular a superfície corporal e escolher o caso.',
    alergia: 'Informe as alergias do paciente (ou "Nega") para escolher o caso.',
}[aspect]);

const caseName = (c, i) => (c.label && String(c.label).trim()) || `Caso ${i + 1}`;

/**
 * Percorre a árvore com os dados do paciente e devolve a prescrição aplicável.
 * Regras (as mais seguras): os casos são testados na ordem; se algum caso anterior ao escolhido não puder ser
 * decidido por falta de dado, a avaliação PARA (não adivinha); sem caso aplicável e sem "caso contrário", PARA.
 * Sobreposição: vale o primeiro caso verdadeiro e os outros verdadeiros são listados em `overlaps`.
 *
 * @returns {{ ok: true, rx: any, path: Array<{ aspect, caseIndex: number|null, name: string, reason: string }>, overlaps: string[] }
 *          | { ok: false, code: 'missing-data'|'no-case'|'invalid', aspect?: string, message: string, path: Array }}
 */
export function evaluateTree(node, patient) {
    const path = [];
    const overlaps = [];
    let cur = node;
    for (let depth = 0; depth < 50; depth++) {
        if (!cur || !Array.isArray(cur.cases)) return { ok: false, code: 'invalid', message: 'Os casos desta prescrição estão incompletos.', path };
        const aspect = cur.aspect;
        let chosen = -1;
        for (let i = 0; i < cur.cases.length; i++) {
            let v;
            try { v = evalCondition(cur.cases[i].when, patient); } catch (e) { return { ok: false, code: 'invalid', aspect, message: e.message, path }; }
            if (v === null) return { ok: false, code: 'missing-data', aspect, message: missingDataMessage(aspect), path };
            if (v === true) {
                if (chosen < 0) chosen = i;
                else overlaps.push(`${caseName(cur.cases[chosen], chosen)} e ${caseName(cur.cases[i], i)}`);
            }
        }
        let target;
        if (chosen >= 0) {
            const c = cur.cases[chosen];
            path.push({ aspect, caseIndex: chosen, name: caseName(c, chosen), reason: `${describePatientValue(aspect, patient)}: ${caseName(c, chosen)} (${describeCondition(c.when)})` });
            target = c.then;
        } else if (cur.otherwise) {
            path.push({ aspect, caseIndex: null, name: 'Caso contrário', reason: `${describePatientValue(aspect, patient)}: nenhum caso se aplica, vale o "caso contrário"` });
            target = cur.otherwise;
        } else {
            return { ok: false, code: 'no-case', aspect, message: `Nenhum caso se aplica a ${describePatientValue(aspect, patient)} e não há "caso contrário". Ajuste os casos.`, path };
        }
        if (target?.node) { cur = target.node; continue; }
        if (target && 'rx' in target) return { ok: true, rx: target.rx, path, overlaps };
        return { ok: false, code: 'invalid', aspect, message: 'Um caso está sem prescrição.', path };
    }
    return { ok: false, code: 'invalid', message: 'Árvore de casos profunda demais.', path };
}

// ── Teste de cobertura ──────────────────────────────────────────────────────

/** Conjunto vazio de pontos? (um caso cuja condição nunca é verdadeira dentro do domínio) */
function casesSets(node) {
    return node.cases.map(c => conditionToSet(c.when));
}

/** Para descrever: extremos que coincidem com o limite do domínio viram "aberto" ("a partir de 10 kg", não "entre 10 e 300 kg"). */
function openAtDomain(a, domain) {
    return {
        ...a,
        lo: a.lo === domain.lo && a.loC ? -INF : a.lo,
        hi: a.hi === domain.hi && a.hiC ? INF : a.hi,
    };
}

function coverageNumeric(node, aspect) {
    const A = ASPECTS[aspect];
    const domain = [iv(A.domain.lo, A.domain.hi, true, true)];
    const sets = casesSets(node).map(s => intersectSets(s, domain));
    const messages = [];
    const gaps = [], overlaps = [], empty = [], shadowed = [];

    let covered = [];
    sets.forEach((s, i) => {
        if (isEmptySet(s)) { empty.push(i); messages.push(`${caseName(node.cases[i], i)} nunca se aplica: a condição não cabe em ${A.label.toLowerCase()} de ${fmtNum(A.domain.lo)} a ${fmtNum(A.domain.hi)}${unitText(aspect)}.`); return; }
        const fresh = differenceSets(s, covered);
        if (isEmptySet(fresh)) { shadowed.push(i); messages.push(`${caseName(node.cases[i], i)} nunca é usado: os casos anteriores já cobrem tudo o que ele cobriria.`); }
        covered = unionSets(covered, s);
    });
    for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) {
        const inter = intersectSets(sets[i], sets[j]);
        if (!isEmptySet(inter)) {
            overlaps.push({ a: i, b: j, set: inter, text: `${caseName(node.cases[i], i)} e ${caseName(node.cases[j], j)} valem juntos ${describeSet(inter.map(x => openAtDomain(x, A.domain)), aspect)}; vale o primeiro (${caseName(node.cases[i], i)}).` });
        }
    }
    const remaining = differenceSets(domain, covered);
    if (!node.otherwise) {
        for (const g of remaining) gaps.push({ set: [g], text: `Falta cobrir ${A.label.toLowerCase()} ${describeInterval(openAtDomain(g, A.domain), aspect)}.` });
    }

    // segmentos para a barra: entre pontos de quebra consecutivos, pelo número de casos verdadeiros no ponto médio
    const cuts = new Set([A.domain.lo, A.domain.hi]);
    sets.forEach(s => s.forEach(a => { for (const p of [a.lo, a.hi]) if (Number.isFinite(p) && p > A.domain.lo && p < A.domain.hi) cuts.add(p); }));
    const pts = [...cuts].sort((x, y) => x - y);
    const segments = [];
    for (let k = 0; k < pts.length - 1; k++) {
        const mid = (pts[k] + pts[k + 1]) / 2;
        const hits = sets.map((s, i) => (setContains(s, mid) ? i : -1)).filter(i => i >= 0);
        segments.push({ lo: pts[k], hi: pts[k + 1], cases: hits, kind: hits.length === 0 ? (node.otherwise ? 'otherwise' : 'gap') : hits.length === 1 ? 'covered' : 'overlap' });
    }

    return { aspect, domain: A.domain, gaps, overlaps, empty, shadowed, messages, segments, hasOtherwise: !!node.otherwise };
}

function collectAllergyVars(cond, out) {
    if (cond.type === 'allergy') out.add(normalizeText(cond.substance));
    else if (cond.type === 'not') collectAllergyVars(cond.arg, out);
    else if (cond.args) cond.args.forEach(c => collectAllergyVars(c, out));
}

function evalAllergyAssignment(cond, assign) {
    switch (cond.type) {
        case 'allergy': return !!assign[normalizeText(cond.substance)];
        case 'not': return !evalAllergyAssignment(cond.arg, assign);
        case 'and': return cond.args.every(c => evalAllergyAssignment(c, assign));
        case 'or': return cond.args.some(c => evalAllergyAssignment(c, assign));
        case 'xor': return cond.args.filter(c => evalAllergyAssignment(c, assign)).length % 2 === 1;
        default: return false;
    }
}

function coverageAllergy(node) {
    const vars = new Set();
    node.cases.forEach(c => collectAllergyVars(c.when, vars));
    const names = [...vars];
    const messages = [], gaps = [], overlaps = [];
    if (names.length > MAX_ALLERGY_VARS) {
        return { aspect: 'alergia', gaps, overlaps, empty: [], shadowed: [], messages: [`Há ${names.length} substâncias diferentes neste conjunto; o teste de cobertura aceita até ${MAX_ALLERGY_VARS}. Divida em conjuntos menores.`], segments: [], hasOtherwise: !!node.otherwise, tooMany: true };
    }
    const label = (assign) => names.length === 0 ? 'qualquer paciente' : names.map(n => `${assign[n] ? 'alérgico' : 'não alérgico'} a ${n}`).join(' e ');
    const used = new Array(node.cases.length).fill(false);
    for (let mask = 0; mask < (1 << names.length); mask++) {
        const assign = {};
        names.forEach((n, i) => { assign[n] = !!(mask & (1 << i)); });
        const hits = node.cases.map((c, i) => (evalAllergyAssignment(c.when, assign) ? i : -1)).filter(i => i >= 0);
        if (hits.length) used[hits[0]] = true;
        if (hits.length === 0 && !node.otherwise) gaps.push({ assign, text: `Falta cobrir: ${label(assign)}.` });
        if (hits.length >= 2) overlaps.push({ a: hits[0], b: hits[1], assign, text: `${caseName(node.cases[hits[0]], hits[0])} e ${caseName(node.cases[hits[1]], hits[1])} valem juntos para: ${label(assign)}; vale o primeiro.` });
    }
    const empty = [], shadowed = [];
    node.cases.forEach((c, i) => { if (!used[i]) { shadowed.push(i); messages.push(`${caseName(c, i)} nunca é usado (nenhuma combinação de alergias chega até ele).`); } });
    messages.push('Se as alergias do paciente não estiverem informadas (nem "Nega"), a prescrição é bloqueada até informar.');
    return { aspect: 'alergia', gaps, overlaps, empty, shadowed, messages, segments: [], hasOtherwise: !!node.otherwise };
}

/**
 * Teste de cobertura de UM nó: lacunas (valores sem caso), sobreposições, casos vazios e casos que nunca são usados.
 * Condição inválida (ex.: mistura aspectos) vira `error`.
 */
export function coverageOfNode(node) {
    if (!node || !Array.isArray(node.cases) || !ASPECTS[node.aspect]) return { aspect: node?.aspect, error: 'Conjunto de casos inválido.', gaps: [], overlaps: [], messages: [] };
    try {
        for (const c of node.cases) {
            const a = conditionAspect(c.when);
            if (a !== node.aspect) return { aspect: node.aspect, error: `Um caso fala de ${ASPECTS[a].label.toLowerCase()}, mas este conjunto é de ${ASPECTS[node.aspect].label.toLowerCase()}. Use um conjunto para cada aspecto.`, gaps: [], overlaps: [], messages: [] };
            const errs = validateCondition(c.when);
            if (errs.length) return { aspect: node.aspect, error: errs[0], gaps: [], overlaps: [], messages: [] };
        }
        return ASPECTS[node.aspect].kind === 'boolean' ? coverageAllergy(node) : coverageNumeric(node, node.aspect);
    } catch (e) {
        return { aspect: node.aspect, error: e.message, gaps: [], overlaps: [], messages: [] };
    }
}

/**
 * Teste de cobertura da árvore inteira: relatório de cada nó (com o caminho até ele) e veredito geral.
 * `ok` = nenhum erro, nenhuma lacuna e nenhum caso sem prescrição. Sobreposição e caso nunca usado são avisos.
 * @returns {{ ok: boolean, reports: Array<{ path: string, report: object }>, problems: string[], warnings: string[] }}
 */
export function analyzeTree(root) {
    const reports = [], problems = [], warnings = [];
    (function walk(node, path) {
        const report = coverageOfNode(node);
        reports.push({ path, report });
        const where = path ? `${path}: ` : '';
        if (report.error) problems.push(`${where}${report.error}`);
        report.gaps?.forEach(g => problems.push(`${where}${g.text}`));
        report.overlaps?.forEach(o => warnings.push(`${where}${o.text}`));
        [...(report.messages || [])].forEach(m => warnings.push(`${where}${m}`));
        if (!node?.cases) return;
        node.cases.forEach((c, i) => {
            const t = c.then;
            if (!t || (!t.node && !('rx' in t))) problems.push(`${where}${caseName(c, i)} está sem prescrição.`);
            else if (t.node) walk(t.node, `${path ? path + ' › ' : ''}${caseName(c, i)}`);
        });
        const o = node.otherwise;
        if (o?.node) walk(o.node, `${path ? path + ' › ' : ''}Caso contrário`);
        else if (o && !('rx' in o)) problems.push(`${where}O "caso contrário" está sem prescrição.`);
    })(root, '');
    return { ok: problems.length === 0, reports, problems, warnings };
}
