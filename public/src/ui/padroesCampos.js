// Padrões de campo do módulo do médico (ver docs/prescricao-medico.md, "Padrão de campos"):
// - Sim/Não = interruptor (input type=checkbox com class="sw"; data-tom="risco" deixa o Sim vermelho, senão verde; Não é cinza).
//   Caixa de marcar comum só para escolher itens de uma lista (exames, medicamentos a incluir).
// - Campo numérico = data-num="int" (só dígitos), "dec" (dígitos e um separador decimal) ou "decneg" (aceita "-" no início).
//   Campos com máscara (CPF, CEP, telefone) usam as próprias máscaras, não data-num.

/** Deixa só o que o campo numérico espera: dígitos, no máximo um separador decimal (vírgula ou ponto) e "-" só no início, quando negativo é permitido. */
export function sanitizarNumero(txt, { decimal = false, negativo = false } = {}) {
    let out = '', viuSep = false;
    for (const ch of String(txt ?? '')) {
        if (/\d/.test(ch)) out += ch;
        else if (decimal && (ch === ',' || ch === '.') && !viuSep) { viuSep = true; out += ch; }
        else if (negativo && ch === '-' && out === '') out += ch;
    }
    return out;
}

/** Opções de sanitizarNumero a partir do valor de data-num. */
export function opcoesDeDataNum(v) {
    return { decimal: String(v).startsWith('dec'), negativo: String(v).endsWith('neg') };
}

let ligado = false;
/** Liga uma vez, para a página toda (vale também para janelas abertas depois): todo input com data-num só aceita o tipo esperado, inclusive ao colar. */
export function ligarCamposNumericos(doc = document) {
    if (ligado) return;
    ligado = true;
    doc.addEventListener('input', (e) => {
        const inp = e.target;
        if (!(inp instanceof HTMLInputElement) || !inp.dataset.num) return;
        const limpo = sanitizarNumero(inp.value, opcoesDeDataNum(inp.dataset.num));
        if (limpo !== inp.value) inp.value = limpo;
    }, true);   // captura: roda antes dos ouvintes de cada tela, que já recebem o valor limpo
}
