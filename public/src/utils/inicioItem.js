// Início do item da receita: em uma data, daqui a N dias da receita, ou depois do fim de outro item (com intervalo).
// Na barra de comando: `@15/12`, `@15/12/2026`, `@+30d`, `@apos:prednisona+7d`. O sistema calcula a data e escreve a frase
// ("Iniciar em 22/01/2027 (7 dias após o fim de Prednisona)."). A data é só apoio: o médico confere antes de imprimir. Sem Firebase.
import { diasTotaisCiclo } from './cicloDiasMes.js';
const SEM = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const UN_DIAS = { d: 1, s: 7, m: 30 };
const MS_DIA = 86400000;

/** Data civil (ano, mês 1-12, dia) → Date em UTC ao meio-dia (sem problema de horário de verão). */
const utc = (a, m, d) => new Date(Date.UTC(a, m - 1, d, 12));
export const doISO = (iso) => { const [a, m, d] = String(iso).split('-').map(Number); return utc(a, m, d); };
export const paraISO = (dt) => dt.toISOString().slice(0, 10);
export const paraBR = (dt) => { const [a, m, d] = paraISO(dt).split('-'); return `${d}/${m}/${a}`; };
const somaDias = (dt, n) => new Date(dt.getTime() + n * MS_DIA);
const hojeUTC = (hoje) => utc(hoje.getFullYear(), hoje.getMonth() + 1, hoje.getDate());

const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;

/** Lê o que vem depois do "@". Devolve { tipo, ... } ou { erro }. */
export function parseInicio(bruto) {
    const t = String(bruto ?? '').trim().replace(/^@/, '');
    let m = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
    if (m) {
        const d = Number(m[1]), mes = Number(m[2]);
        if (mes < 1 || mes > 12 || d < 1 || d > 31) return { erro: `Data inválida: ${t}.` };
        const ano = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : null;
        return { tipo: 'data', dia: d, mes, ano };
    }
    m = t.match(/^\+(\d{1,4})([dsm])$/);
    if (m) return { tipo: 'dias', dias: Number(m[1]) * UN_DIAS[m[2]] };
    m = t.match(/^apos:([^+]+)(?:\+(\d{1,4})([dsm]))?$/i);
    if (m) return { tipo: 'apos', ref: m[1].replace(/_/g, ' '), intervalo: m[2] ? Number(m[2]) * UN_DIAS[m[3]] : 0 };
    return { erro: `Não entendi o início "@${t}". Use @15/12, @+30d ou @apos:medicamento+7d.` };
}

const diasDuracao = (d) => {
    if (!d || d.unit === 'continuo') return null;
    const n = Number(String(d.value).replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n * ({ dias: 1, semanas: 7, meses: 30 }[d.unit] || 1) : null;
};

/** Dias de tratamento de um item (soma das fases, ou a duração da posologia); null se contínuo ou sem duração. */
export function duracaoDiasItem(item) {
    if (item?.ciclo) return diasTotaisCiclo(item.ciclo);
    const partes = Array.isArray(item?.fases) && item.fases.length ? item.fases : (item?.posology ? [item.posology] : []);
    if (!partes.length) return null;
    let total = 0;
    for (const p of partes) {
        const d = p?.frequency?.kind === 'once' && !p.duration ? 1 : diasDuracao(p?.duration);
        if (d === null) return null;
        total += d;
    }
    return total;
}

/**
 * Calcula a data de início.
 * @param {object} inicio resultado de parseInicio
 * @param {{ hoje: Date, itens: object[] }} ctx `hoje` = data da receita; `itens` = itens já na receita
 * @returns {{ iso?: string, texto?: string, erro?: string }}
 */
export function calcularInicio(inicio, { hoje, itens = [] }) {
    if (!inicio || inicio.erro) return { erro: inicio?.erro || 'Início inválido.' };
    const h = hojeUTC(hoje);
    if (inicio.tipo === 'data') {
        let ano = inicio.ano ?? h.getUTCFullYear();
        let dt = utc(ano, inicio.mes, inicio.dia);
        if (dt.getUTCMonth() + 1 !== inicio.mes) return { erro: 'Essa data não existe.' };
        if (dt < h) { if (inicio.ano) return { erro: 'Essa data já passou.' }; dt = utc(++ano, inicio.mes, inicio.dia); }
        return { iso: paraISO(dt), texto: `Iniciar em ${paraBR(dt)}.` };
    }
    if (inicio.tipo === 'dias') {
        const dt = somaDias(h, inicio.dias);
        return { iso: paraISO(dt), texto: `Iniciar em ${paraBR(dt)} (${plural(inicio.dias, 'dia', 'dias')} após a receita).` };
    }
    const achados = itens.filter((i) => !i.isObs && SEM(i.name).includes(SEM(inicio.ref)));
    if (!achados.length) return { erro: `Não achei "${inicio.ref}" na receita. Adicione esse medicamento antes.` };
    if (achados.length > 1) return { erro: `Mais de um item combina com "${inicio.ref}"; digite mais do nome.` };
    const a = achados[0];
    const dias = duracaoDiasItem(a);
    if (dias === null) return { erro: `${a.name} não tem duração definida (uso contínuo ou sem duração): não dá para calcular o fim.` };
    const comeco = a.inicio_data ? doISO(a.inicio_data) : h;
    const dt = somaDias(comeco, dias + inicio.intervalo);
    const quando = inicio.intervalo ? `${plural(inicio.intervalo, 'dia', 'dias')} após o fim de ${a.name}` : `ao fim de ${a.name}`;
    return { iso: paraISO(dt), texto: `Iniciar em ${paraBR(dt)} (${quando}).` };
}
