// Fases em sequência (desmame, ataque e manutenção): cada fase é uma posologia com sua duração; o texto sai
// "Tomar 2 comprimidos ..., por 5 dias. Em seguida, tomar 1 comprimido ..., por 5 dias." Sem Firebase.
// Na barra de comando as fases se separam por ">" (ou "depois", "em seguida"); fases seguintes herdam via, frequência e
// momento da anterior quando não os repetem (ex.: "2cp vo 24h 5d > 1cp 5d").
import { parseComando } from './comandoPosologia.js';
import { parseInicio } from './inicioItem.js';
import { composePosology, durationText, suggestTotal } from './posology.js';

/** Separa o texto em pedaços de fase. */
export function partirFases(texto) {
    return String(texto ?? '').split(/\s*(?:->|→|>|\bdepois\b|\bem seguida\b)\s*/i).map((x) => x.trim()).filter(Boolean);
}

const minuscula = (t) => (t ? t[0].toLowerCase() + t.slice(1) : t);

/** Texto de várias fases a partir das posologias (uma só fase = texto normal). */
export function ehPausa(p) { return !!p?.dose && Number(String(p.dose.qty).replace(',', '.')) === 0; }

export function fraseFases(posologias) {
    const frases = posologias.map((p) => (ehPausa(p) ? `Não tomar ${durationText(p.duration)} (pausa).` : composePosology(p)));
    if (frases.length <= 1) return frases[0] || '';
    return frases.map((f, i) => (i === 0 ? f : `Em seguida, ${minuscula(f)}`)).join(' ');
}

/** Soma dos totais sugeridos de cada fase, se todas forem contáveis na mesma unidade; senão null. */
export function totalFases(posologias) {
    let unit = null, qty = 0;
    for (const p of posologias) {
        if (ehPausa(p)) continue;
        const t = suggestTotal(p);
        if (!t || (unit && t.unit !== unit)) return null;
        unit = t.unit; qty += Number(String(t.qty).replace(',', '.'));
    }
    return unit ? { qty: String(qty), unit } : null;
}

/**
 * @returns {{ inicio: object|null, fases: object[], posologias: object[], frase: string, total: {qty:string,unit:string}|null, desconhecidos: string[], erros: string[] }}
 *   `fases[i]` = resultado de parseComando; `posologias` só das fases com posologia.
 */
export function parseFases(texto) {
    // `@...` vale para o item inteiro (início); sai do texto antes de separar as fases
    const iniciosBrutos = (String(texto ?? '').match(/(?:^|\s)@\S+/g) || []).map((x) => x.trim());
    const semInicio = String(texto ?? '').replace(/(?:^|\s)@\S+/g, ' ');
    const pedacos = partirFases(semInicio);
    const fases = [];
    let base = null;
    pedacos.forEach((t, i) => {
        const r = parseComando(t, base);
        fases.push(r);
        if (r.posology && !r.pausa) base = r.posology;
    });
    const inicio = iniciosBrutos.length ? parseInicio(iniciosBrutos[0]) : null;
    const posologias = fases.map((f) => f.posology).filter(Boolean);
    const desconhecidos = fases.flatMap((f) => f.desconhecidos);
    const errosInicio = [...(inicio?.erro ? [inicio.erro] : []), ...(iniciosBrutos.length > 1 ? ['Use só um início (@...) por medicamento.'] : [])];
    const erros = [...errosInicio, ...fases.flatMap((f, i) => f.erros.map((e) => (fases.length > 1 ? `Fase ${i + 1}: ${e}` : e)))];
    fases.forEach((f, i) => {
        if (f.pausa && i === fases.length - 1) erros.push(`Fase ${i + 1}: a pausa não pode ser a última fase (depois dela, o que volta?).`);
    });
    // fase que não é a última precisa ter duração finita, senão a seguinte nunca começa
    fases.forEach((f, i) => {
        if (i < fases.length - 1 && f.posology && (!f.posology.duration || f.posology.duration.unit === 'continuo' || f.posology.frequency?.kind === 'once')) {
            if (f.posology.frequency?.kind !== 'once') erros.push(`Fase ${i + 1}: informe a duração (ex.: 5d), senão a próxima fase não tem quando começar.`);
        }
    });
    return { fases, posologias, frase: fraseFases(posologias), total: totalFases(posologias), inicio, desconhecidos, erros };
}
