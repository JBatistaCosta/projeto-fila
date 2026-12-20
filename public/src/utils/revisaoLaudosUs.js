// Revisão clínica dos modelos de laudo de ultrassonografia (Super Admin › Segurança › Modelos de laudo US).
// Cada modelo nasce "a conferir"; o revisor marca como revisado (nome e data). A marca guarda a IMPRESSÃO do conteúdo:
// se o modelo mudar depois, a revisão vira "desatualizada". Documento laudos_us_revisao/{idModelo}.
import { impressao } from './revisaoCalculadoras.js';

/** Tudo que o revisor lê, num texto só; a impressão digital cobre este texto. */
export function conteudoModeloLaudo(m) {
    const L = [`Modelo: ${m.titulo}`];
    for (const o of m.orgaos || []) {
        L.push(`# ${o.nome}`, `Normal: ${o.normal || ''}`);
        for (const op of o.opcoes || []) L.push(`- ${op.id}: ${op.achado}${op.impressao ? ` => ${op.impressao}` : ''}`);
        for (const x of o.medidas || []) L.push(`medida ${x.id}: ${x.rotulo}${x.unid ? ` (${x.unid})` : ''}`);
        if (o.lesoes) L.push('lesões: sim');
    }
    L.push(`Cálculos: ${JSON.stringify(m.calculos || [])}`);
    if ((m.classificacoes || []).length) L.push(`Classificações: ${m.classificacoes.join(',')}`);   // só quando existe: não invalida revisões de modelos sem classificação
    return L.join('\n');
}

export const impressaoModeloLaudo = (m) => impressao(conteudoModeloLaudo(m));

/** 'revisado' | 'desatualizado' (revisado, mas o modelo mudou) | 'a_conferir'. */
export function estadoModeloLaudo(m, doc) {
    if (!doc?.revisado) return 'a_conferir';
    return doc.impressao === impressaoModeloLaudo(m) ? 'revisado' : 'desatualizado';
}

export function validarMeta({ revisor, data }) {
    if (!String(revisor || '').trim()) return 'Informe o nome do revisor.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data || ''))) return 'Informe a data da revisão.';
    return '';
}

/** Documentos a gravar para marcar (revisado=true) ou desmarcar (false) uma lista de modelos. */
export function aplicarRevisaoLaudos(modelos, revisado, meta, agora = Date.now()) {
    return modelos.map((m) => ({
        id: m.id,
        doc: {
            revisado: !!revisado, revisor: String(meta.revisor).trim(), data: meta.data, obs: String(meta.obs || '').trim(),
            impressao: revisado ? impressaoModeloLaudo(m) : '', uid: meta.uid ?? null, quando_ms: agora,
        },
    }));
}
