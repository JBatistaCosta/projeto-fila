// Classificações dos laudos de US: ACR TI-RADS 2017 (soma de pontos, tireoide) e categorias ACR BI-RADS (mamas).
// Só a pontuação/categoria e o nome oficial; NENHUMA conduta (punção, seguimento, biópsia ficam fora). O médico escolhe os achados
// e a categoria; o sistema só soma os pontos do TI-RADS. Tudo "a conferir" (tradução nossa). Sem Firebase, para ter teste.
// Fontes lidas: Tessler FN et al. J Am Coll Radiol 2017;14(5):587-595 (tabela de pontos e níveis TR1-TR5);
// ACR BI-RADS Atlas 2013 (ultrassom) e Quick Reference Guide v2025 (categorias 0 a 6).

export const TIRADS = {
    nome: 'ACR TI-RADS',
    fonte: 'Tessler FN et al. ACR Thyroid Imaging, Reporting and Data System (TI-RADS): White Paper of the ACR TI-RADS Committee. J Am Coll Radiol 2017;14(5):587-595.',
    criterios: [
        { id: 'composicao', nome: 'Composição', multi: false, opcoes: [
            { id: 'cistico', rotulo: 'Cístico ou quase completamente cístico', pontos: 0 },
            { id: 'espongiforme', rotulo: 'Espongiforme', pontos: 0 },
            { id: 'misto', rotulo: 'Misto, cístico e sólido', pontos: 1 },
            { id: 'solido', rotulo: 'Sólido ou quase completamente sólido', pontos: 2 },
        ] },
        { id: 'ecogenicidade', nome: 'Ecogenicidade', multi: false, opcoes: [
            { id: 'anecoico', rotulo: 'Anecoico', pontos: 0 },
            { id: 'iso', rotulo: 'Hiperecoico ou isoecoico', pontos: 1 },
            { id: 'hipo', rotulo: 'Hipoecoico', pontos: 2 },
            { id: 'muito_hipo', rotulo: 'Muito hipoecoico', pontos: 3 },
        ] },
        { id: 'forma', nome: 'Forma', multi: false, opcoes: [
            { id: 'mais_larga', rotulo: 'Mais larga que alta', pontos: 0 },
            { id: 'mais_alta', rotulo: 'Mais alta que larga', pontos: 3 },
        ] },
        { id: 'margem', nome: 'Margem', multi: false, opcoes: [
            { id: 'lisa', rotulo: 'Lisa', pontos: 0 },
            { id: 'mal_definida', rotulo: 'Mal definida', pontos: 0 },
            { id: 'lobulada', rotulo: 'Lobulada ou irregular', pontos: 2 },
            { id: 'extra', rotulo: 'Extensão extratireoidiana', pontos: 3 },
        ] },
        { id: 'focos', nome: 'Focos ecogênicos (marque todos que se aplicam)', multi: true, opcoes: [
            { id: 'nenhum', rotulo: 'Nenhum ou artefatos grandes em cauda de cometa', pontos: 0 },
            { id: 'macro', rotulo: 'Macrocalcificações', pontos: 1 },
            { id: 'periferica', rotulo: 'Calcificações periféricas (em casca)', pontos: 2 },
            { id: 'puntiformes', rotulo: 'Focos ecogênicos puntiformes', pontos: 3 },
        ] },
    ],
    niveis: [
        { de: 0, ate: 0, tr: 'TR1', nome: 'Benigno' },
        { de: 1, ate: 2, tr: 'TR2', nome: 'Não suspeito' },
        { de: 3, ate: 3, tr: 'TR3', nome: 'Levemente suspeito' },
        { de: 4, ate: 6, tr: 'TR4', nome: 'Moderadamente suspeito' },
        { de: 7, ate: 999, tr: 'TR5', nome: 'Altamente suspeito' },
    ],
};

/** Calcula o TI-RADS a partir de `{composicao, ecogenicidade, forma, margem, focos: []}`; `null` se faltar critério. */
export function calcularTirads(sel = {}) {
    let total = 0; const partes = [];
    for (const c of TIRADS.criterios) {
        const escolhidos = c.multi ? (Array.isArray(sel[c.id]) ? sel[c.id] : []) : (sel[c.id] ? [sel[c.id]] : []);
        const ops = escolhidos.map((id) => c.opcoes.find((o) => o.id === id)).filter(Boolean);
        if (!ops.length) return null;
        total += ops.reduce((s, o) => s + o.pontos, 0);
        partes.push(`${c.nome.split(' (')[0].toLowerCase()}: ${ops.map((o) => o.rotulo.toLowerCase()).join(' + ')} (${ops.reduce((s, o) => s + o.pontos, 0)})`);
    }
    // Espongiforme: a regra do white paper manda não somar pontos das outras categorias.
    if (sel.composicao === 'espongiforme') total = 0;
    const nivel = TIRADS.niveis.find((n) => total >= n.de && total <= n.ate);
    return { total, tr: nivel.tr, nome: nivel.nome, detalhe: partes.join('; ') };
}

export const BIRADS_US = {
    nome: 'ACR BI-RADS (ultrassom)',
    fonte: 'ACR BI-RADS Atlas, 5ª ed. 2013 (ultrassom) e ACR BI-RADS v2025 Quick Reference.',
    categorias: [
        { id: '0', rotulo: '0 - Incompleto: necessita de avaliação adicional por imagem ou de exame anterior para comparação' },
        { id: '1', rotulo: '1 - Negativo' },
        { id: '2', rotulo: '2 - Benigno' },
        { id: '3', rotulo: '3 - Provavelmente benigno' },
        { id: '4A', rotulo: '4A - Suspeito: baixa suspeita de malignidade' },
        { id: '4B', rotulo: '4B - Suspeito: suspeita moderada de malignidade' },
        { id: '4C', rotulo: '4C - Suspeito: alta suspeita de malignidade' },
        { id: '5', rotulo: '5 - Altamente sugestivo de malignidade' },
        { id: '6', rotulo: '6 - Malignidade comprovada por biópsia' },
    ],
};

export const CLASSIFICACOES = { tirads: TIRADS, birads: BIRADS_US };

/** Estado limpo das classificações de um modelo: só as que o modelo declara e valores válidos. */
export function normalizarClassificacoes(modelo, bruto = {}) {
    const out = {};
    for (const id of modelo.classificacoes || []) {
        if (id === 'tirads') {
            const t = {};
            for (const c of TIRADS.criterios) {
                const v = bruto.tirads?.[c.id];
                if (c.multi) { const l = (Array.isArray(v) ? v : []).filter((x) => c.opcoes.some((o) => o.id === x)); if (l.length) t[c.id] = l; }
                else if (c.opcoes.some((o) => o.id === v)) t[c.id] = v;
            }
            if (Object.keys(t).length) out.tirads = t;
        } else if (id === 'birads') {
            const v = bruto.birads;
            if (BIRADS_US.categorias.some((c) => c.id === v)) out.birads = v;
        }
    }
    return out;
}

/** Linhas de texto das classificações preenchidas (laudo e texto copiado). */
export function linhasClassificacoes(modelo, classificacoes = {}) {
    const L = [];
    if ((modelo.classificacoes || []).includes('tirads') && classificacoes.tirads) {
        const r = calcularTirads(classificacoes.tirads);
        if (r) L.push(`${TIRADS.nome}: ${r.tr} (${r.nome}), ${r.total} ponto(s). ${r.detalhe}.`);
    }
    if ((modelo.classificacoes || []).includes('birads') && classificacoes.birads) {
        L.push(`${BIRADS_US.nome}: categoria ${BIRADS_US.categorias.find((c) => c.id === classificacoes.birads).rotulo}.`);
    }
    return L;
}
