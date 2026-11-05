// Número por extenso em português (masculino), de 0 a 999. Usado nos dias de afastamento do atestado: "2 (dois) dias".
const UNIDADES = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CENTENAS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

export function numeroPorExtenso(n) {
    n = Math.trunc(Number(n));
    if (!Number.isFinite(n) || n < 0 || n > 999) return '';
    if (n < 20) return UNIDADES[n];
    if (n === 100) return 'cem';
    const c = Math.floor(n / 100), resto = n % 100;
    const partes = [];
    if (c) partes.push(CENTENAS[c]);
    if (resto) partes.push(resto < 20 ? UNIDADES[resto] : DEZENAS[Math.floor(resto / 10)] + (resto % 10 ? ' e ' + UNIDADES[resto % 10] : ''));
    return partes.join(' e ');
}

/** "1 (um) dia", "2 (dois) dias", "30 (trinta) dias". Vazio se não for um número de 1 a 999. */
export function diasPorExtenso(n) {
    const v = Math.trunc(Number(n));
    const ext = numeroPorExtenso(v);
    if (!ext || v < 1) return '';
    return `${v} (${ext}) ${v === 1 ? 'dia' : 'dias'}`;
}
