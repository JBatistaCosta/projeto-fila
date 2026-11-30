// Configuração clínica global (Super Admin > Segurança > Gerenciador clínico): liga/desliga recomendações e avisos das calculadoras.
// Documento clinical_settings/calculadoras. Sem documento (ou erro de leitura) vale o padrão: recomendações DESLIGADAS, avisos LIGADOS.
// O aviso fixo "Apoio à decisão clínica... conteúdo a conferir" não é configurável (sempre aparece).

/** Avisos das calculadoras que o administrador pode ligar/desligar. */
export const AVISOS_CALCULADORAS = [
    { chave: 'populacao', rotulo: 'Avisos de população e de valores', descricao: 'Alertas durante o cálculo (ex.: idade fora da faixa validada, triglicerídeos altos demais para a fórmula).' },
    { chave: 'cuidados', rotulo: 'Cuidados (quando não usar)', descricao: 'Lista "Cuidados" no fim de cada calculadora: limites do escore e situações em que não se aplica.' },
    { chave: 'notas', rotulo: 'Notas da calculadora', descricao: 'Observações sobre critérios, versões e pontos a conferir.' },
];

export const CONFIG_PADRAO = Object.freeze({
    recomendacoes: Object.freeze({ ativas: false, porCalculadora: Object.freeze({}) }),
    avisos: Object.freeze({ populacao: true, cuidados: true, notas: true }),
});

/** Documento do banco → configuração completa e válida (valores faltando ou estranhos voltam ao padrão). */
export function normalizarConfig(d) {
    const r = d?.recomendacoes || {};
    const porCalculadora = {};
    for (const [id, v] of Object.entries(r.porCalculadora || {})) if (v === false) porCalculadora[id] = false;
    const avisos = {};
    for (const a of AVISOS_CALCULADORAS) avisos[a.chave] = d?.avisos?.[a.chave] !== false;
    return { recomendacoes: { ativas: r.ativas === true, porCalculadora }, avisos };
}

/** Configuração → documento para gravar (só o que difere do padrão em porCalculadora). */
export function paraDocumentoConfig(cfg, uid = null) {
    const c = normalizarConfig(cfg);
    return { ...c, atualizado_em_ms: Date.now(), atualizado_por: uid };
}

/** Calculadora tem recomendação nos dados? */
export function temRecomendacao(calc) {
    return (calc?.faixas || []).some(f => f.recomendacao);
}

/** A recomendação desta calculadora deve aparecer? (global ligado, calculadora não desligada, e ela tem recomendação) */
export function recomendacaoAtiva(cfg, calc) {
    const c = cfg || CONFIG_PADRAO;
    return !!c.recomendacoes?.ativas && c.recomendacoes.porCalculadora?.[calc.id] !== false && temRecomendacao(calc);
}

export function avisoAtivo(cfg, chave) {
    return (cfg || CONFIG_PADRAO).avisos?.[chave] !== false;
}

// --- Calculadoras na página pública (calculadoras.html): documento clinical_settings/publico, único legível sem login ---
// Guarda só os códigos das calculadoras OCULTAS ao público. Sem documento (ou erro de leitura) vale o padrão: todas visíveis.
/** Documento → lista de códigos ocultos (só strings, sem repetição; códigos que não existem mais são ignorados quando `validos` é dado). */
export function ocultasDoDocumento(d, validos = null) {
    const bruto = Array.isArray(d?.ocultas) ? d.ocultas : [];
    const ids = [...new Set(bruto.filter((x) => typeof x === 'string' && x))];
    return validos ? ids.filter((x) => validos.includes(x)) : ids;
}
export function paraDocumentoPublico(ocultas, uid = null) {
    return { ocultas: ocultasDoDocumento({ ocultas }).sort(), atualizado_em_ms: Date.now(), atualizado_por: uid };
}
/** Lista de calculadoras que o público vê. */
export const calculadorasVisiveis = (lista, ocultas = []) => lista.filter((c) => !ocultas.includes(c.id));
