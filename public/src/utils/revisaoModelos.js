// Revisão clínica dos modelos de prescrição (Super Admin › Segurança › Modelos de prescrição).
// Cada modelo nasce "a conferir"; o revisor marca como revisado (com nome e data). A marca guarda a IMPRESSÃO do conteúdo do
// modelo: se o modelo mudar depois, a revisão vira "desatualizada". Documento modelos_prescricao_revisao/{idModelo}.
import { composePosology, normalizePosology } from './posology.js';
import { impressao } from './revisaoCalculadoras.js';

/** Texto da receita gerado pelo modelo (o que o revisor precisa ler). */
export function textoModelo(m) {
    return composePosology(normalizePosology({ ...(m.posology || {}) })) || '';
}

/** Tudo que o revisor lê, num texto só; a impressão digital cobre este texto. */
export function conteudoModelo(m) {
    return [`Medicação: ${m.ativo}`, `Modelo: ${m.titulo}`, `Público: ${m.publico}`, `Indicação: ${m.indicacao}`, `Apresentação: ${m.apresentacao}`,
        `Receita: ${textoModelo(m)}`, `Alerta: ${m.alerta || ''}`, `Estrutura: ${JSON.stringify(m.posology)}`].join('\n');
}

export const impressaoModelo = (m) => impressao(conteudoModelo(m));

/** 'revisado' | 'desatualizado' (revisado, mas o modelo mudou) | 'a_conferir'. */
export function estadoModelo(m, doc) {
    if (!doc?.revisado) return 'a_conferir';
    return doc.impressao === impressaoModelo(m) ? 'revisado' : 'desatualizado';
}

export function validarMeta({ revisor, data }) {
    if (!String(revisor || '').trim()) return 'Informe o nome do revisor.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data || ''))) return 'Informe a data da revisão.';
    return '';
}

/** Documentos a gravar para marcar (revisado=true) ou desmarcar (false) uma lista de modelos. */
export function aplicarRevisaoLote(modelos, revisado, meta, agora = Date.now()) {
    return modelos.map((m) => ({
        id: m.id,
        doc: revisado
            ? { revisado: true, revisor: String(meta.revisor).trim(), data: meta.data, obs: String(meta.obs || '').trim(), impressao: impressaoModelo(m), lote: m.lote ?? null, uid: meta.uid ?? null, quando_ms: agora }
            : { revisado: false, revisor: String(meta.revisor).trim(), data: meta.data, obs: String(meta.obs || '').trim(), impressao: '', lote: m.lote ?? null, uid: meta.uid ?? null, quando_ms: agora },
    }));
}

export const LOTES = (modelos) => [...new Set(modelos.map((m) => m.lote ?? 0))].sort((a, b) => a - b);

/** Markdown dos modelos listados (todas as páginas do filtro), agrupado por medicação, para o revisor compartilhar. */
export function exportarModelosMarkdown(modelos, revisoes = {}, { filtro = '', geradoEm = '' } = {}) {
    const cel = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
    const cont = { a_conferir: 0, desatualizado: 0, revisado: 0 };
    modelos.forEach((m) => { cont[estadoModelo(m, revisoes[m.id])]++; });
    const out = ['# Modelos de prescrição (resultado da pesquisa)', '',
        `${modelos.length} modelo(s)${filtro ? ` · filtro: ${filtro}` : ''}${geradoEm ? ` · gerado em ${geradoEm}` : ''}`,
        `A conferir: ${cont.a_conferir} · desatualizados: ${cont.desatualizado} · revisados: ${cont.revisado}`,
        'Todo modelo nasce "a conferir"; só o revisor marca como revisado.', ''];
    const rotulo = { a_conferir: 'a conferir', desatualizado: 'revisão desatualizada', revisado: 'revisado' };
    let atual = null;
    for (const m of [...modelos].sort((a, b) => String(a.ativo).localeCompare(String(b.ativo), 'pt-BR') || String(a.id).localeCompare(String(b.id)))) {
        if (m.ativo !== atual) { atual = m.ativo; out.push(`## ${cel(String(m.ativo).replace(/_/g, ' '))}`, ''); }
        const e = estadoModelo(m, revisoes[m.id]), r = revisoes[m.id];
        out.push(`### ${cel(m.titulo)} — ${rotulo[e]}`,
            `- Lote ${m.lote ?? '?'} · ${m.publico === 'pediatrico' ? 'pediatria' : 'adulto'} · ${cel(m.apresentacao)}`,
            `- Indicação: ${cel(m.indicacao)}`,
            `- Receita gerada: ${cel(textoModelo(m))}`);
        if (m.alerta) out.push(`- Alerta: ${cel(m.alerta)}`);
        if (r?.revisado) out.push(`- ${e === 'desatualizado' ? 'Revisado antes de o modelo mudar' : 'Revisado'} por ${cel(r.revisor)}, ${r.data ? r.data.split('-').reverse().join('/') : ''}${r.obs ? ` · ${cel(r.obs)}` : ''}`);
        out.push(`- Fonte: ${cel(m.fonte)}`, '');
    }
    return out.join('\n');
}
