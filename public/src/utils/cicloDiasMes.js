// Ciclos (N dias tomando, M dias de pausa, repetidos) e dias do mês (ex.: dias 1 e 15). Modificadores do item na barra de comando:
//   ciclo:21/7x6   → 21 dias tomando, 7 de pausa, 6 ciclos        dias:1,15   → nos dias 1 e 15 de cada mês (use com 6m, 1a...)
// Só texto e conta de dias; sem Firebase. O médico confere o texto e o Total antes de imprimir.
import { composePosology, suggestTotal, durationText } from './posology.js';

/** "ciclo:21/7x6" → { com, sem, vezes } ou { erro }. */
export function parseCiclo(bruto) {
    const m = String(bruto ?? '').trim().replace(/^ciclo:/i, '').match(/^(\d{1,3})\/(\d{1,3})x(\d{1,3})$/i);
    if (!m) return { erro: 'Não entendi o ciclo. Use ciclo:21/7x6 (21 dias tomando, 7 de pausa, 6 ciclos).' };
    const [com, sem, vezes] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (com < 1 || sem < 1) return { erro: 'No ciclo, dias tomando e dias de pausa devem ser 1 ou mais.' };
    if (vezes < 2) return { erro: 'Um ciclo precisa repetir 2 ou mais vezes (ex.: x6).' };
    return { com, sem, vezes };
}

/** "dias:1,15" → { dias: [1, 15] } ou { erro }. */
export function parseDiasMes(bruto) {
    const lista = String(bruto ?? '').trim().replace(/^dias:/i, '').split(',').map((x) => Number(x));
    if (!lista.length || lista.some((n) => !Number.isInteger(n) || n < 1 || n > 31)) return { erro: 'Não entendi os dias do mês. Use dias:1,15 (dias de 1 a 31).' };
    return { dias: [...new Set(lista)].sort((a, b) => a - b) };
}

const lista = (xs) => (xs.length === 1 ? String(xs[0]) : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);
const dia = (n) => `${n} ${n === 1 ? 'dia' : 'dias'}`;
const diasDeDuracao = (d) => (d && d.unit !== 'continuo' ? Number(d.value) * ({ dias: 1, semanas: 7, meses: 30 }[d.unit] || 1) : null);

/** Dias do tratamento todo de um ciclo (última pausa não conta). */
export const diasTotaisCiclo = ({ com, sem, vezes }) => (com + sem) * vezes - sem;

/**
 * Texto e total de um ciclo sobre a posologia base (a duração da base vira os dias "com").
 * @returns {{ frase: string, total: {qty:string,unit:string}|null, posology: object }}
 */
export function aplicarCiclo(posology, { com, sem, vezes }) {
    const base = { ...posology, duration: { value: String(com), unit: 'dias' } };
    const frase = `${composePosology(base)} Em seguida, pausar por ${dia(sem)} e repetir o ciclo, num total de ${vezes} ciclos.`;
    const t = suggestTotal(base);
    const total = t && Number.isFinite(Number(t.qty)) ? { qty: String(Number(t.qty) * vezes), unit: t.unit } : null;
    return { frase, total, posology: base };
}

/**
 * Texto e total para dias do mês. A posologia base deve ser "dose única" por dia marcado; a duração (ex.: 6m) diz por
 * quantos meses. Troca "em dose única" por "nos dias 1 e 15 de cada mês".
 */
export function aplicarDiasMes(posology, { dias }) {
    const base = { ...posology, frequency: { kind: 'once', value: '' } };
    const durTxt = durationText(posology.duration);
    const semDuracao = composePosology({ ...base, duration: null });
    const quando = `nos dias ${lista(dias)} de cada mês`;
    const corpo = semDuracao.replace(/, em dose única\.?$/, '').replace(/\.$/, '');
    const frase = `${corpo}, ${quando}${durTxt ? `, ${durTxt}` : ''}.`;
    const dd = diasDeDuracao(posology.duration);
    const meses = dd ? Math.max(1, Math.ceil(dd / 30)) : null;
    const t = suggestTotal({ ...base, duration: null });
    const total = meses && t && Number.isFinite(Number(t.qty)) ? { qty: String(Number(t.qty) * dias.length * meses), unit: t.unit } : null;
    return { frase, total, posology: base };
}
