// Converte a SAÍDA ESTRUTURADA da IA (JSON com esquema fixo, ver functions/posologiaIA.js) na linha da barra de comando.
// A IA nunca escreve a linha: ela só preenche campos; este código, sem IA e sem Firebase, monta a linha e o `parseFases`
// confere. Campo ausente = a barra avisa que falta. Nada é aprovado aqui: o resultado é sempre "IA, a conferir".
import { parseFases } from './fasesPosologia.js';
import { protegerChaves } from './comandoPosologia.js';

export const UNIDADE_BARRA = {
    mg: 'mg', mcg: 'mcg', g: 'g', mL: 'ml', gotas: 'gotas', comprimido: 'cp', capsula: 'cap', UI: 'ui', sache: 'sache', ampola: 'amp',
    jato: 'jato', aplicacao: 'aplic', supositorio: 'sup', adesivo: 'adesivo', colher_sopa: 'csopa', colher_cha: 'ccha', colher_sobremesa: 'csobr',
    xicara_cha: 'xcha', xicara_cafe: 'xcafe', copo: 'copo', cm_pomada: 'cm',
};
const VIAS = new Set(['vo', 'sc', 'im', 'iv', 'sl', 'top', 'oft', 'oto', 'nasal', 'inal', 'vr', 'vag', 'transd']);
const MOMENTO = { apos_refeicoes: 'apos', antes_refeicoes: 'antes', jejum: 'jejum', manha: 'manha', noite: 'noite', ao_deitar: 'hs' };

const num = (n) => (Number.isFinite(Number(n)) ? String(Number(n)).replace('.', ',') : '');
const texto = (t) => String(t || '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();

/** Uma fase estruturada → pedaço da linha da barra. `avisos` recebe o que a IA não preencheu ou que a barra não representa. */
export function faseParaComando(f, avisos = []) {
    const p = [];
    const un = UNIDADE_BARRA[f.dose_unidade];
    if (f.dose_qtd == null || !un) avisos.push('A IA não indicou a dose (quantidade e unidade).');
    else {
        p.push(`${num(f.dose_qtd)}${un}${f.por_kg ? '/kg' : f.por_m2 ? '/m2' : ''}`);
        if (f.dose_qtd_max != null && Number(f.dose_qtd_max) > Number(f.dose_qtd)) {
            p.push(`{dose de ${num(f.dose_qtd)} a ${num(f.dose_qtd_max)} ${f.dose_unidade}, conforme resposta}`);
            avisos.push('A bula dá uma faixa de dose: usei o menor valor e a faixa ficou como observação.');
        }
    }
    if (VIAS.has(f.via)) p.push(f.via);
    const v = Number(f.frequencia_valor);
    if (f.frequencia_tipo === 'vezes_dia' && v > 0) p.push(`${num(v)}x/dia`);
    else if (f.frequencia_tipo === 'intervalo_horas' && v > 0) p.push(`${num(v)}/${num(v)}h`);
    else if (f.frequencia_tipo === 'vezes_semana' && v > 0) p.push(`${num(v)}x/sem`);
    else if (f.frequencia_tipo === 'dose_unica') p.push('du');
    if (f.se_necessario) p.push('sos');
    const d = Number(f.duracao_valor);
    if (f.duracao_unidade === 'continuo') p.push('uc');
    else if (['dias', 'semanas', 'meses'].includes(f.duracao_unidade) && d > 0) p.push(`${num(d)}${f.duracao_unidade}`);
    if (MOMENTO[f.momento]) p.push(MOMENTO[f.momento]);
    if (texto(f.condicao)) p.push(`?{${texto(f.condicao)}}`);
    if (texto(f.observacao)) p.push(`{${texto(f.observacao)}}`);
    return p.join(' ');
}

const anos = (x, un) => (un === 'meses' ? x / 12 : x);
/** Faixa de peso/idade estruturada → condição do `caseLogic` (idade em anos) ou null. */
export function faixaParaCondicao(fx) {
    if (!fx || (fx.tipo_faixa !== 'peso' && fx.tipo_faixa !== 'idade')) return null;
    const aspect = fx.tipo_faixa;
    const conv = (x) => (aspect === 'idade' ? anos(Number(x), fx.unidade) : Number(x));
    const tem = (x) => x != null && Number.isFinite(Number(x));
    if (tem(fx.min) && tem(fx.max)) return Number(fx.min) < Number(fx.max) ? { type: 'between', aspect, lo: conv(fx.min), hi: conv(fx.max) } : null;
    if (tem(fx.min)) return { type: 'cmp', aspect, op: fx.min_exclusivo ? '>' : '>=', value: conv(fx.min) };
    if (tem(fx.max)) return { type: 'cmp', aspect, op: fx.max_exclusivo ? '<' : '<=', value: conv(fx.max) };
    return null;
}

/**
 * Item estruturado → { comando, frase, completo, avisos, condicao, rotulo, tipo }.
 * Só `tipo: 'posologia'` vira comando; os outros tipos voltam sem comando (como o leitor por regras).
 */
export function itemEstruturadoParaSugestao(item) {
    const tipo = item?.tipo || 'posologia';
    const base = { tipo, medicamento: texto(item?.medicamento), rotulo: texto(item?.rotulo), condicao: faixaParaCondicao(item?.faixa), publico: texto(item?.publico) };
    if (tipo !== 'posologia') return { ...base, comando: '', frase: '', completo: false, avisos: [] };
    const avisos = [];
    const fases = Array.isArray(item?.fases) ? item.fases : [];
    const comando = fases.map((f) => faseParaComando(f, avisos)).filter(Boolean).join(' > ');
    if (!comando) return { ...base, comando: '', frase: '', completo: false, avisos: ['A IA não encontrou fases de dose neste trecho.'] };
    const obs = texto(item?.observacao_geral);
    const final = obs ? `${comando} {${obs}}` : comando;
    const r = parseFases(final);
    const desc = (r.desconhecidos || []).map((d) => `não entendi: ${d}`);
    return { ...base, comando: final, frase: r.frase || '', completo: !!r.posologias?.length && !desc.length && !(r.erros || []).length, avisos: [...avisos, ...desc, ...(r.erros || [])] };
}

export { protegerChaves };
