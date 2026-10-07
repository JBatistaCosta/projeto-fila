// src/utils/formulaTokens.js
// Fórmula em "chips": a fórmula é uma lista de fichas (variáveis, funções, números, operadores) que se
// monta clicando, em vez de digitar. Converte texto ⇄ fichas e define a paleta oferecida na tela.
// A sintaxe é a do FormulaEngine (ver FormulaHelp.js).

/** Variáveis do paciente e da posologia. */
export const FORMULA_VARS = [
    { value: 'peso',      label: 'peso',      title: 'Peso do paciente (kg)' },
    { value: 'anos',      label: 'anos',      title: 'Idade em anos' },
    { value: 'meses',     label: 'meses',     title: 'Idade total em meses' },
    { value: 'doses_dia', label: 'doses_dia', title: 'Doses por dia, vindas da frequência (8/8 h = 3)' },
];

/** Funções: o chip insere "nome(" e o médico fecha com ")". */
export const FORMULA_FUNCTIONS = [
    { value: 'min(',        label: 'min',        title: 'Usa o MENOR valor: min(a, b)' },
    { value: 'max(',        label: 'max',        title: 'Usa o MAIOR valor: max(a, b)' },
    { value: 'teto(',       label: 'teto',       title: 'Arredonda para CIMA: teto(x)' },
    { value: 'piso(',       label: 'piso',       title: 'Arredonda para BAIXO: piso(x)' },
    { value: 'arredondar(', label: 'arredondar', title: 'Arredonda: arredondar(x) ou arredondar(x, 1) com 1 casa decimal' },
    { value: 'raiz(',       label: 'raiz',       title: 'Raiz quadrada: raiz(x)' },
    { value: 'div(',        label: 'div',        title: 'Divisão segura (evita erro por zero): div(a, b)' },
    { value: 'se(',         label: 'se',         title: 'Condicional: se(condição, valor_se_verdade, valor_se_falso)' },
    { value: 'ln(',         label: 'ln',         title: 'Logaritmo natural: ln(x)' },
    { value: 'log(',        label: 'log',        title: 'Logaritmo na base 10: log(x)' },
];

/** Operadores e pontuação. */
export const FORMULA_OPERATORS = [
    { value: '+',  label: '+' },
    { value: '-',  label: '−' },
    { value: '*',  label: '×' },
    { value: '/',  label: '÷' },
    { value: '(',  label: '(' },
    { value: ')',  label: ')' },
    { value: ',',  label: ',', title: 'Separa os argumentos de uma função' },
    { value: '<',  label: '<' },
    { value: '>',  label: '>' },
    { value: '<=', label: '≤' },
    { value: '>=', label: '≥' },
    { value: '==', label: '=' },
];

const VAR_SET = new Set(FORMULA_VARS.map(v => v.value));
const FN_SET = new Set(FORMULA_FUNCTIONS.map(f => f.value));

/** 'num' | 'var' | 'fn' | 'op' | 'sep' | 'par' | 'unk' (nome desconhecido) */
export function classifyToken(t) {
    if (/^\d/.test(t)) return 'num';
    if (VAR_SET.has(t)) return 'var';
    if (FN_SET.has(t)) return 'fn';
    if (t === ',') return 'sep';
    if (t === '(' || t === ')') return 'par';
    if (/^[A-Za-z_]/.test(t)) return 'unk';
    return 'op';
}

/** Rótulo mostrado no chip (× e ÷ no lugar de * e /; função sem o parêntese; número com vírgula). */
export function tokenLabel(t) {
    const op = FORMULA_OPERATORS.find(o => o.value === t);
    if (op) return op.label;
    if (t.endsWith('(') && t.length > 1) return t.slice(0, -1) + '(';
    if (classifyToken(t) === 'num') return t.replace('.', ',');
    return t;
}

const TOKEN_RE = /\s*(?:(\d+(?:[.,]\d+)?)|([A-Za-z_][A-Za-z0-9_]*\(?)|(<=|>=|==|[+\-*/<>])|([(),]))/y;

/**
 * "min(10*peso, 500)" → ['min(', '10', '*', 'peso', ',', '500', ')'].
 * Devolve null se houver algo que não vira ficha (então a tela mostra o texto como está).
 */
export function tokenizeFormula(text) {
    const s = String(text ?? '');
    const out = [];
    TOKEN_RE.lastIndex = 0;
    let pos = 0;
    while (pos < s.length) {
        if (/^\s*$/.test(s.slice(pos))) break;
        TOKEN_RE.lastIndex = pos;
        const m = TOKEN_RE.exec(s);
        if (!m) return null;
        out.push(m[1] ?? m[2] ?? m[3] ?? m[4]);
        pos = TOKEN_RE.lastIndex;
    }
    return out;
}

/** Fichas → texto da fórmula (operadores com espaços, sem espaço depois de "(" nem antes de ")" e ","). */
export function serializeTokens(tokens) {
    let out = '';
    let prev = null;
    for (const t of tokens) {
        if (prev === null) out = t;
        else if (t === ')' || t === ',') out += t;
        else if (prev === '(' || prev.endsWith('(')) out += t;
        else out += ' ' + t;
        prev = t;
    }
    return out;
}

/** Número digitado ("2,5", "2.5", "10") → ficha com ponto decimal; null se inválido. */
export function numberToken(text) {
    const s = String(text ?? '').trim();
    if (!/^\d+([.,]\d+)?$/.test(s)) return null;
    return s.replace(',', '.');
}

/** Parênteses abertos que ainda faltam fechar (negativo = fechou demais). */
export function openParens(tokens) {
    let n = 0;
    for (const t of tokens) {
        if (t === '(' || (t.endsWith('(') && t.length > 1)) n++;
        else if (t === ')') n--;
    }
    return n;
}
