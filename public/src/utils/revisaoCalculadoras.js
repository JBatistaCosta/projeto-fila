// Revisão clínica das calculadoras (Super Admin › Segurança › Revisão das calculadoras).
// Cada calculadora tem "porções" a revisar: as padrão (fórmula/pontuação, faixas, recomendações, avisos, fontes) mais as
// pendências próprias do arquivo (`calc.revisao`). O revisor liga/desliga cada porção, com nome, data e observação.
// Documento clinical_reviews/{idCalculadora}; histórico em clinical_reviews/{id}/historico. O código da calculadora continua
// 'a_conferir'; o que vale para a tela é este estado (uma revisão só vale para a versão da calculadora em que foi feita).
import { temRecomendacao } from './configClinica.js';

/** Porções a revisar de uma calculadora (padrão + as do arquivo). */
export function itensRevisao(calc) {
    const itens = [{ id: 'regras', rotulo: calc.tipo === 'escore' ? 'Pontuação e itens do escore' : 'Fórmula e cálculo', descricao: 'Conferir se o cálculo bate com a fonte.' }];
    if ((calc.faixas || []).length) itens.push({ id: 'faixas', rotulo: 'Faixas e interpretação', descricao: 'Cortes e texto de cada faixa.' });
    if (temRecomendacao(calc)) itens.push({ id: 'recomendacoes', rotulo: 'Recomendações', descricao: 'Texto das recomendações (só aparecem se ligadas no Gerenciador clínico).' });
    itens.push({ id: 'avisos', rotulo: 'Avisos, cuidados e notas', descricao: 'Quando não usar, alertas de população e notas.' });
    itens.push({ id: 'fontes', rotulo: 'Fontes e links', descricao: 'Citação e link de cada fonte.' });
    for (const x of calc.revisao || []) itens.push({ id: x.id, rotulo: x.rotulo, descricao: x.descricao || '', especifico: true });
    return itens;
}

/**
 * Estado de revisão de uma calculadora a partir do documento gravado (ou nulo).
 * Uma porção só conta como revisada se foi revisada NA VERSÃO ATUAL da calculadora; revisada em versão antiga vira "desatualizada".
 */
export function estadoRevisao(calc, doc) {
    const itens = itensRevisao(calc).map(i => {
        const g = doc?.itens?.[i.id] || {};
        const revisado = g.revisado === true;
        const desatualizado = revisado && g.versao !== undefined && String(g.versao) !== String(calc.versao);
        return { ...i, revisado: revisado && !desatualizado, desatualizado, revisor: g.revisor || '', data: g.data || '', obs: g.obs || '', versao: g.versao ?? null };
    });
    const ok = itens.filter(i => i.revisado).length;
    const estado = ok === itens.length ? 'revisada' : ok > 0 || itens.some(i => i.desatualizado) ? 'parcial' : 'a_conferir';
    return { itens, total: itens.length, revisadas: ok, desatualizadas: itens.filter(i => i.desatualizado).length, estado, obsGeral: doc?.obs_geral || '' };
}

/** Rótulo curto do estado, para a tela do médico e a lista do administrador. */
export function rotuloEstado(est) {
    if (est.estado === 'revisada') {
        const ult = est.itens.map(i => i.data).filter(Boolean).sort().pop();
        const quem = [...new Set(est.itens.map(i => i.revisor).filter(Boolean))].join(', ');
        return `revisada${quem ? ' por ' + quem : ''}${ult ? ' em ' + ult.split('-').reverse().join('/') : ''}`;
    }
    if (est.estado === 'parcial') return `revisão parcial (${est.revisadas} de ${est.total} porções${est.desatualizadas ? `; ${est.desatualizadas} desatualizada(s)` : ''})`;
    return 'a conferir (ainda não revisada)';
}

/**
 * Compara o que estava gravado com o que o revisor marcou e devolve o novo documento e as linhas de histórico.
 * `marcas` = { idItem: { revisado, obs } }; `meta` = { revisor, data (AAAA-MM-DD), uid, obsGeral, agora }.
 */
export function aplicarRevisao(calc, docAnterior, marcas, meta) {
    const agora = meta.agora ?? Date.now();
    const itensNovos = { ...(docAnterior?.itens || {}) };
    const historico = [];
    const antes = estadoRevisao(calc, docAnterior);
    for (const i of antes.itens) {
        const m = marcas[i.id];
        if (!m) continue;
        const revisado = m.revisado === true, obs = String(m.obs ?? '').trim();
        const mudouMarca = revisado !== i.revisado, mudouObs = obs !== i.obs;
        if (!mudouMarca && !mudouObs) continue;
        itensNovos[i.id] = { revisado, revisor: meta.revisor, data: meta.data, obs, versao: String(calc.versao) };
        historico.push({
            quando_ms: agora, revisor: meta.revisor, data: meta.data, uid: meta.uid || null, calculadora: calc.id, versao: String(calc.versao),
            item: i.id, item_rotulo: i.rotulo, acao: mudouMarca ? (revisado ? 'revisou' : 'desfez') : 'observacao', obs,
        });
    }
    const obsGeral = String(meta.obsGeral ?? docAnterior?.obs_geral ?? '').trim();
    if (obsGeral !== (docAnterior?.obs_geral || '')) {
        historico.push({ quando_ms: agora, revisor: meta.revisor, data: meta.data, uid: meta.uid || null, calculadora: calc.id, versao: String(calc.versao), item: '_geral', item_rotulo: 'Observação geral', acao: 'observacao', obs: obsGeral });
    }
    const doc = { itens: itensNovos, obs_geral: obsGeral, atualizado_em_ms: agora, atualizado_por: meta.uid || null };
    return { doc, historico };
}

/** Validação do que o revisor preencheu antes de salvar (vazio = ok). */
export function validarRevisao(meta, marcasAlteradas) {
    if (!marcasAlteradas) return 'Nada foi alterado.';
    if (!String(meta.revisor || '').trim()) return 'Informe o nome do revisor.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.data || '')) return 'Informe a data da revisão.';
    return '';
}

export const ACAO_ROTULO = { revisou: 'marcou como revisado', desfez: 'desfez a revisão', observacao: 'registrou observação' };
