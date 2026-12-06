/**
 * public/src/utils/limitesBula.js
 * Limites que a bula escreve numa frase de posologia: dose mínima/máxima, vezes ao dia mínimo/máximo e intervalo mínimo/máximo.
 * Só para uso clínico futuro (alertas, conferência): NADA aqui muda a posologia sugerida; o médico decide editando o texto.
 * "35 a 55 gotas, 3 a 5 vezes ao dia" → dose 35–55 gotas, 3–5 vezes/dia. Valor único vale como mínimo = máximo.
 */

const NUM_EXTENSO = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, 'três': 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12, meio: 0.5, meia: 0.5 };
const N = '(\\d+(?:[.,]\\d+)?|um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|doze|meio|meia)';
const SEP = '(?:a|à|-|–|até|ate|e)';
const UNIDADES = '(mg|mcg|µg|g|ml|mL|ui|UI|gotas?|comprimidos?|c[aá]psulas?|dr[aá]geas?|ampolas?|sach[eê]s?|colheres?(?:\\s+de\\s+(?:ch[aá]|sobremesa|sopa))?|aplica[cç][oõ]es|jatos?)';

const num = (s) => {
    const t = String(s).toLowerCase().replace(',', '.');
    if (/^\d/.test(t)) return Number(t);
    return NUM_EXTENSO[t.normalize('NFD').replace(/[̀-ͯ]/g, '')] ?? NUM_EXTENSO[t] ?? null;
};
const par = (a, b) => { const x = num(a); const y = b === undefined || b === null ? x : num(b); if (x == null || y == null) return null; return { min: Math.min(x, y), max: Math.max(x, y) }; };

/**
 * @param {string} texto frase da bula (de preferência sem o rótulo de idade/peso)
 * @returns {{dose?:{min:number,max:number,unidade:string,por_kg:boolean}, vezes_dia?:{min:number,max:number}, intervalo_h?:{min:number,max:number}, faixa:boolean}|null}
 *   `faixa` = true se a bula escreveu um intervalo (mín. diferente do máx.) em dose, vezes ao dia ou intervalo.
 */
export function limitesDaFrase(texto) {
    const t = String(texto || '').replace(/\s+/g, ' ');
    const out = {};

    // dose: primeiro o intervalo ("35 a 55 gotas", "10 a 15 mg/kg"), depois o valor único
    const reDose = (faixa) => new RegExp(`\\b${N}${faixa ? `\\s*${SEP}\\s*${N}` : ''}\\s*${UNIDADES}(\\s*\\/\\s*kg|\\s+por\\s+kg)?(?![\\p{L}\\d])`, 'iu');
    const com = t.match(reDose(true));   // grupos: 1 e 2 = números, 3 = unidade, 4 = "/kg"
    const sem = com ? null : t.match(reDose(false)); // grupos: 1 = número, 2 = unidade, 3 = "/kg"
    const m = com || sem;
    if (m) {
        const v = com ? par(m[1], m[2]) : par(m[1]);
        const unidade = (com ? m[3] : m[2]).toLowerCase().replace(/\s+/g, ' ');
        const porKg = !!(com ? m[4] : m[3]);
        if (v) out.dose = { ...v, unidade, por_kg: porKg };
    }

    // vezes ao dia: "3 a 5 vezes ao dia", "4x/dia", "uma vez ao dia"
    const mVez = t.match(new RegExp(`\\b${N}\\s*${SEP}\\s*${N}\\s*(?:vezes|x)\\s*(?:ao|por|\\/|no)?\\s*dia`, 'i'))
        || t.match(new RegExp(`\\b${N}\\s*(?:vezes|vez|x)\\s*(?:ao|por|\\/|no)?\\s*dia`, 'i'));
    if (mVez) { const v = mVez.length >= 3 && mVez[2] !== undefined ? par(mVez[1], mVez[2]) : par(mVez[1]); if (v) out.vezes_dia = v; }

    // intervalo: "a cada 6 a 8 horas", "intervalos de 6 a 8 horas", "6/6 horas", "de 8 em 8 horas"
    const mInt = t.match(new RegExp(`(?:a\\s+cada|cada|intervalos?\\s+de|de)\\s+${N}\\s*${SEP}\\s*${N}\\s*h(?:oras?)?\\b`, 'i'))
        || t.match(new RegExp(`(?:a\\s+cada|cada|intervalos?\\s+de)\\s+${N}\\s*h(?:oras?)?\\b`, 'i'))
        || t.match(/\b(\d{1,2})\s*\/\s*\1\s*h(?:oras?)?\b/i)
        || t.match(/\bde\s+(\d{1,2})\s+em\s+\1\s+horas?\b/i);
    if (mInt) { const v = mInt.length >= 3 && mInt[2] !== undefined ? par(mInt[1], mInt[2]) : par(mInt[1]); if (v) out.intervalo_h = v; }

    if (!out.dose && !out.vezes_dia && !out.intervalo_h) return null;
    out.faixa = [out.dose, out.vezes_dia, out.intervalo_h].some((x) => x && x.min !== x.max);
    return out;
}

/** Texto curto para a tela e a exportação: "dose 35–55 gotas · 3–5×/dia · intervalo 6–8 h". */
export function resumoLimites(l) {
    if (!l) return '';
    const f = (x) => String(x).replace('.', ',');
    const faixa = (p) => (p.min === p.max ? f(p.min) : `${f(p.min)}–${f(p.max)}`);
    return [
        l.dose ? `dose ${faixa(l.dose)} ${l.dose.unidade}${l.dose.por_kg ? '/kg' : ''}` : '',
        l.vezes_dia ? `${faixa(l.vezes_dia)}×/dia` : '',
        l.intervalo_h ? `intervalo ${faixa(l.intervalo_h)} h` : '',
    ].filter(Boolean).join(' · ');
}
