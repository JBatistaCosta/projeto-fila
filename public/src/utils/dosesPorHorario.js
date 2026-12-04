// Doses diferentes no MESMO dia, em horários diferentes (ex.: insulina "6ui sc manhã + 14ui noite", ou "8ui sc almoço e jantar").
// Diferente das fases (uma depois da outra): aqui as doses acontecem todo dia. Só texto e conta; o médico confere antes de imprimir.
//   6ui sc manhã + 14ui noite 30d      (separe as doses com + ou vírgula antes da próxima dose)
//   8ui sc almoço e jantar 30d         (mesma dose em vários horários)
import { parseComando } from './comandoPosologia.js';
import { unificaHorarios, ehTokenHorario, fraseHorario } from './horariosTexto.js';
import { durationText, ROUTES, doseText } from './posology.js';

const SEM = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Horário digitado → { value (texto livre guardado), frase }. */
export const HORARIOS = {
    cafe: { value: 'no café da manhã', frase: 'no café da manhã' }, manha: { value: 'manha', frase: 'pela manhã' },
    almoco: { value: 'no almoço', frase: 'no almoço' }, tarde: { value: 'à tarde', frase: 'à tarde' },
    jantar: { value: 'no jantar', frase: 'no jantar' }, noite: { value: 'noite', frase: 'à noite' },
    hs: { value: 'ao_deitar', frase: 'ao deitar' }, deitar: { value: 'ao_deitar', frase: 'ao deitar' },
};
const NOMES = Object.keys(HORARIOS);
const ehHor = (x) => NOMES.includes(x) || ehTokenHorario(x);
const valorHor = (h) => (HORARIOS[h] ? HORARIOS[h] : { value: fraseHorario(h), frase: fraseHorario(h) });
/** Troca as formas escritas por palavra única ("pela manhã", "ao deitar", "café da manhã", "no almoço"). */
const unifica = (t) => unificaHorarios(SEM(t).replace(/\bpela manha\b/g, 'manha').replace(/\bao deitar\b/g, 'hs').replace(/\bcafe da manha\b/g, 'cafe')).replace(/\b(no|na|ao|a|de) (?=cafe|almoco|jantar|tarde|noite)/g, '');

/** Separa o texto em "doses" (por + ou por vírgula seguida de dose). Devolve null se não for esse formato. */
export function partirHorarios(texto) {
    if (/>/.test(String(texto))) return null;   // com várias fases (>) cada fase é lida sozinha
    const t = unifica(texto).replace(/(?:^|\s)(?:ciclo|dias):\S+/g, ' ').replace(/(?<!\d),\s*(?=\d|½)|,\s+(?=\d|½)/g, ' + ').replace(/\s+e\s+(?=\d|½)/g, ' + ');
    if (/\s\+\s|\+\s*\d/.test(t) && !/^\s*\+/.test(t)) {
        const partes = t.split(/\s*\+\s*/).map((x) => x.trim()).filter(Boolean);
        if (partes.length >= 2) return { tipo: 'doses', partes };
    }
    // mesma dose em vários horários: "8ui sc almoço e jantar", "5ui sc café, almoço e jantar"
    const toks = unifica(texto).replace(/,/g, ' ').split(/\s+/).filter(Boolean);
    if (toks.filter(ehHor).length >= 2) return { tipo: 'horarios', texto: unifica(texto) };
    return null;
}

const lista = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);

/**
 * @returns {null | { posologias: object[], doses: {dose:object,horario:string,frase:string}[], frase: string, total: null|{qty:string,unit:string},
 *   desconhecidos: string[], erros: string[], chips: object[] }}
 */
export function parseHorarios(texto) {
    const sep = partirHorarios(texto);
    if (!sep) return null;
    const erros = [], desconhecidos = [], chips = [];
    let partes;
    if (sep.tipo === 'horarios') {
        const hs = sep.texto.replace(/,/g, ' ').split(/\s+/).filter(ehHor);
        const resto = sep.texto.replace(/,/g, ' ').split(/\s+/).filter((x) => !ehHor(x) && x !== 'e').join(' ');
        partes = hs.map((h) => `${resto} ${h}`);
    } else partes = sep.partes;
    const horDe = (p) => p.split(/\s+/).find(ehHor);
    const rs = partes.map((p) => parseComando(p.split(/\s+/).filter((x) => !ehHor(x)).join(' '), null));
    const doses = [], notas = [];
    let rota = null, duracao = null;
    rs.forEach((r, i) => {
        const pre = rs.length > 1 ? `Dose ${i + 1}: ` : '';
        r.desconhecidos.forEach((d) => desconhecidos.push(d));
        chips.push(...r.chips);
        const p = r.posology;
        if (!p?.dose) { erros.push(`${pre}falta a dose (ex.: 6ui). Para a mesma dose em vários horários, repita o horário inteiro: às 8h e às 20h.`); return; }
        const h = horDe(partes[i]);
        if (h) chips.push({ texto: h, tipo: 'momento' });
        if (!h) erros.push(`${pre}falta o horário (manhã, almoço, jantar, noite...).`);
        if (p.frequency && p.frequency.kind !== 'daily') erros.push(`${pre}não digite a frequência: cada dose é uma vez por dia no horário indicado.`);
        if (p.condition) erros.push(`${pre}doses em horários fixos não aceitam condição (se dor...).`);
        notas.push(...(p.notes || []));
        rota ??= p.route; duracao ??= p.duration;
        doses.push({ dose: p.dose, horario: h ? valorHor(h).value : '', frase: h ? valorHor(h).frase : '', nota: p.notes?.[0] || '' });
    });
    if (!rota) erros.push('Falta a via (ex.: sc, vo, im).');
    if (!duracao) erros.push('Falta a duração (ex.: 30d ou uc).');
    if (erros.length || desconhecidos.length || !doses.length) return { posologias: [], doses, frase: '', total: null, desconhecidos, erros, chips };
    const { frase, posology, total } = fraseHorarios({ doses, rota, duracao, notas });
    return { posologias: [posology], doses, info: { rota, duracao, notas }, frase, total, desconhecidos, erros, chips };
}

/** Texto, posologia (1ª dose) e total de uma lista de doses por horário. Também usada ao editar uma dose nos blocos. */
export function fraseHorarios({ doses, rota, duracao, notas = [] }) {
    const via = ROUTES.find((r) => r.value === rota);
    const verbo = via?.verb || 'Usar';
    const mesma = doses.every((d) => d.dose.qty === doses[0].dose.qty && d.dose.unit === doses[0].dose.unit);
    const dtxt = doseText;
    const corpo = mesma
        ? `${dtxt(doses[0].dose)} ${lista(doses.map((d) => d.frase))}`
        : lista(doses.map((d) => `${dtxt(d.dose)} ${d.frase}`));
    const dur = durationText(duracao);
    const frase = `${verbo} ${corpo}${via ? `, ${via.phrase}` : ''}, todos os dias${dur ? `, ${dur}` : ''}.${notas.map((n) => { const t = String(n).trim(); const u = t[0].toUpperCase() + t.slice(1); return ` ${/[.!?]$/.test(u) ? u : `${u}.`}`; }).join('')}`;
    const posology = { dose: doses[0].dose, route: rota, frequency: { kind: 'daily', value: '1' }, duration: duracao, timing: doses[0].horario };
    let total = null;
    const dias = duracao && duracao.unit !== 'continuo' ? Number(duracao.value) * ({ dias: 1, semanas: 7, meses: 30 }[duracao.unit] || 1) : null;
    if (dias && doses.every((d) => d.dose.unit === doses[0].dose.unit)) {
        const soma = doses.reduce((s, d) => s + Number(String(d.dose.qty).replace(',', '.')), 0);
        if (Number.isFinite(soma) && !['UI', 'mg', 'mcg', 'g', 'mL'].includes(doses[0].dose.unit)) total = { qty: String(soma * dias), unit: doses[0].dose.unit };
    }
    return { frase, posology, total };
}
