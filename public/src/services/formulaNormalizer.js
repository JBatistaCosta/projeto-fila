// src/services/formulaNormalizer.js
// Converte vírgula decimal (2,5) em ponto (2.5) SEM confundir com a vírgula que
// separa argumentos de funções, ex.: min(2,3) ou se(peso>10,2,3).

// Funções que recebem um único argumento: dentro delas, "dígito,dígito" é decimal.
// Nas demais (min, max, div, se, arredondar...), "dígito,dígito" separa argumentos;
// decimais dentro delas devem ser escritos com ponto ou espaço após a vírgula de argumento.
const SINGLE_ARG_FUNCTIONS = new Set(['teto', 'piso', 'raiz', 'ln', 'log', 'abs', 'sqrt', 'ceil', 'floor']);

const isDigit = (c) => c >= '0' && c <= '9';
const isIdentChar = (c) => /[A-Za-z0-9_]/.test(c);

export function normalizeDecimalCommas(expr) {
    // Pilha de parênteses abertos: nome da função chamada ('' se for só agrupamento)
    const stack = [];
    let out = '';

    for (let i = 0; i < expr.length; i++) {
        const c = expr[i];

        if (c === '(') {
            let j = i - 1;
            while (j >= 0 && expr[j] === ' ') j--;
            let end = j + 1;
            while (j >= 0 && isIdentChar(expr[j])) j--;
            stack.push(expr.slice(j + 1, end).toLowerCase());
            out += c;
        } else if (c === ')') {
            stack.pop();
            out += c;
        } else if (c === ',' && i > 0 && isDigit(expr[i - 1]) && isDigit(expr[i + 1] ?? '')) {
            const fn = stack.length ? stack[stack.length - 1] : '';
            const isArgSeparator = fn !== '' && !SINGLE_ARG_FUNCTIONS.has(fn);
            out += isArgSeparator ? ',' : '.';
        } else {
            out += c;
        }
    }
    return out;
}
