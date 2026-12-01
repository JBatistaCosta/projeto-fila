// Modelos de prescrição por medicação: busca, texto gerado e conferência. Sem Firebase (teste em modelosPrescricao.test.mjs).
import { MODELOS_PRESCRICAO } from '../data/modelosPrescricao.js';
import { normalizePosology, validatePosology, composePosology, suggestTotal } from './posology.js';

/** Modelos de um ativo (slug), opcionalmente só de um público. */
export function modelosDoAtivo(ativo, publico = null, lista = MODELOS_PRESCRICAO) {
    return lista.filter((m) => m.ativo === ativo && (!publico || m.publico === publico));
}

/** Item no formato da receita (usage, total, posology), pronto para entrar na lista; `nome` vem do medicamento escolhido. */
export function montarItem(modelo, nome) {
    const posology = normalizePosology({ ...modelo.posology });
    const usage = composePosology(posology);
    const sugestao = suggestTotal(posology);
    const total = sugestao ? `${sugestao.qty} ${sugestao.unit}` : '';
    return {
        name: nome, usage, originalUsage: usage, total, originalTotal: total,
        posology: { ...posology, in_sync: true }, modelo_id: modelo.id, isObs: false,
    };
}

/** Problemas de um modelo (lista vazia = ok). */
export function conferirModelo(m) {
    const erros = [];
    if (!m?.id || !m.ativo || !m.titulo) erros.push('faltam id, ativo ou título');
    if (!['adulto', 'pediatrico'].includes(m?.publico)) erros.push('público inválido');
    if (m?.status !== 'a_conferir' && m?.status !== 'revisado') erros.push('status inválido');
    const p = normalizePosology({ ...(m?.posology || {}) });
    if (!p) return [...erros, 'sem posologia'];
    erros.push(...validatePosology(p));
    if (!p.dose || !p.route || !p.frequency) erros.push('dose, via e frequência são obrigatórias');
    if (!composePosology(p)) erros.push('não gerou texto');
    return erros;
}
