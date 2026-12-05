// Fases em sequência (desmame, ataque e manutenção): cada fase é uma posologia com sua duração; o texto sai
// "Tomar 2 comprimidos ..., por 5 dias. Em seguida, tomar 1 comprimido ..., por 5 dias." Sem Firebase.
// Na barra de comando as fases se separam por ">" (ou "depois", "em seguida"); fases seguintes herdam via, frequência e
// momento da anterior quando não os repetem (ex.: "2cp vo 24h 5d > 1cp 5d").
import { parseComando, protegerChaves } from './comandoPosologia.js';
import { parseInicio } from './inicioItem.js';
import { parseHorarios } from './dosesPorHorario.js';
import { parseCiclo, parseDiasMes, aplicarCiclo, aplicarDiasMes } from './cicloDiasMes.js';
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
    texto = protegerChaves(texto);
    // `@...` vale para o item inteiro (início); sai do texto antes de separar as fases
    const iniciosBrutos = (String(texto ?? '').match(/(?:^|\s)@\S+/g) || []).map((x) => x.trim());
    let semInicio = String(texto ?? '').replace(/(?:^|\s)@\S+/g, ' ');
    // `ciclo:21/7x6` e `dias:1,15` também valem para o item inteiro
    const cicloBruto = (semInicio.match(/(?:^|\s)ciclo:\S+/i) || [])[0]?.trim();
    const diasBruto = (semInicio.match(/(?:^|\s)dias:\S+/i) || [])[0]?.trim();
    semInicio = semInicio.replace(/(?:^|\s)(?:ciclo|dias):\S+/gi, ' ');
    if (diasBruto && !/\bdu\b/i.test(semInicio)) semInicio += ' du';   // dias do mês = uma tomada por dia marcado
    // Doses diferentes no mesmo dia ("6ui sc manhã + 14ui noite", "8ui sc almoço e jantar"): trata como um item só
    const hor = parseHorarios(semInicio);
    if (hor) {
        const inicioH = iniciosBrutos.length ? parseInicio(iniciosBrutos[0]) : null;
        const errosH = [...hor.erros, ...(inicioH?.erro ? [inicioH.erro] : []), ...(iniciosBrutos.length > 1 ? ['Use só um início (@...) por medicamento.'] : [])];
        if (cicloBruto || diasBruto) errosH.push('Doses em horários diferentes não combinam com ciclo ou dias do mês.');
        if (/>/.test(semInicio)) errosH.push('Doses em horários diferentes não combinam com várias fases (>).');
        const fase = { posology: hor.posologias[0] || null, chips: hor.chips, desconhecidos: hor.desconhecidos, erros: errosH, frase: hor.frase };
        return { fases: [fase], posologias: hor.posologias, ciclo: null, diasMes: null, horarios: hor.posologias.length ? { doses: hor.doses, ...hor.info } : null, frase: hor.frase, total: hor.total, inicio: inicioH, desconhecidos: hor.desconhecidos, erros: errosH };
    }
    const pedacos = partirFases(semInicio);
    const fases = [];
    let base = null;
    pedacos.forEach((t, i) => {
        const r = parseComando(t, base);
        fases.push(r);
        if (r.posology && !r.pausa) base = r.posology;
    });
    const inicio = iniciosBrutos.length ? parseInicio(iniciosBrutos[0]) : null;
    let posologias = fases.map((f) => f.posology).filter(Boolean);
    const desconhecidos = fases.flatMap((f) => f.desconhecidos);
    const errosInicio = [...(inicio?.erro ? [inicio.erro] : []), ...(iniciosBrutos.length > 1 ? ['Use só um início (@...) por medicamento.'] : [])];
    const erros = [...errosInicio, ...(pedacos.length > 1 && pedacos.some((t) => /\+/.test(t)) ? ['Doses em horários diferentes (+) não combinam com várias fases (>).'] : []), ...fases.flatMap((f, i) => f.erros.map((e) => (fases.length > 1 ? `Fase ${i + 1}: ${e}` : e)))];
    fases.forEach((f, i) => {
        if (f.pausa && i === fases.length - 1) erros.push(`Fase ${i + 1}: a pausa não pode ser a última fase (depois dela, o que volta?).`);
    });
    // fase que não é a última precisa ter duração finita, senão a seguinte nunca começa
    fases.forEach((f, i) => {
        if (i < fases.length - 1 && f.posology && (!f.posology.duration || f.posology.duration.unit === 'continuo' || f.posology.frequency?.kind === 'once')) {
            if (f.posology.frequency?.kind !== 'once') erros.push(`Fase ${i + 1}: informe a duração (ex.: 5d), senão a próxima fase não tem quando começar.`);
        }
    });
    // Modificadores do item: ciclo ou dias do mês (só com uma fase)
    const ciclo = cicloBruto ? parseCiclo(cicloBruto) : null;
    const diasMes = diasBruto ? parseDiasMes(diasBruto) : null;
    let frase = fraseFases(posologias), total = totalFases(posologias);
    for (const m of [ciclo, diasMes]) if (m?.erro) erros.push(m.erro);
    if (ciclo && diasMes) erros.push('Use ciclo ou dias do mês, não os dois juntos.');
    if ((ciclo || diasMes) && fases.length > 1) erros.push('Ciclo e dias do mês valem para um medicamento com uma só fase.');
    if ((ciclo || diasMes) && posologias.length === 1 && !erros.length) {
        if (ciclo && !ciclo.erro) {
            if (fases[0].chips.some((c) => c.tipo === 'duracao')) erros.push('No ciclo, não digite a duração: ela vem do ciclo (ex.: ciclo:21/7x6).');
            else { const r = aplicarCiclo(posologias[0], ciclo); posologias = [r.posology]; frase = r.frase; total = r.total; }
        } else if (diasMes && !diasMes.erro) {
            if (!posologias[0].duration || posologias[0].duration.unit === 'continuo') erros.push('Com dias do mês, informe por quanto tempo (ex.: 6m).');
            else { const r = aplicarDiasMes(posologias[0], diasMes); posologias = [r.posology]; frase = r.frase; total = r.total; }
        }
    }
    return { fases, posologias, ciclo: ciclo && !ciclo.erro ? ciclo : null, diasMes: diasMes && !diasMes.erro ? diasMes : null, frase, total, inicio, desconhecidos, erros };
}
