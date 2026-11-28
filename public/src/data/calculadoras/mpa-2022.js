// Critérios de classificação da poliangiite microscópica ACR/EULAR 2022. Texto próprio. Status: a conferir.
export default {
    id: 'mpa-2022',
    nome: 'Poliangiite microscópica (MPA): critérios ACR/EULAR 2022',
    tipo: 'escore',
    especialidades: ['reumatologia', 'nefrologia', 'clinica_medica'],
    finalidade: 'Classificar poliangiite microscópica entre as vasculites de pequenos e médios vasos.',
    populacao: 'Pessoas com diagnóstico de vasculite de pequenos ou médios vasos, depois de excluir imitadores.',
    naoUsarSe: [
        'São critérios de classificação, não de diagnóstico.',
        'Só se aplicam depois de excluir imitadores de vasculite (infecções, neoplasias, drogas, outras doenças).',
    ],
    campos: [
        { id: 'vasculite', rotulo: 'Diagnóstico de vasculite de pequenos ou médios vasos, depois de excluir imitadores (obrigatório)', tipo: 'sim_nao', pontos: 0 },
        { id: 'p_anca', rotulo: 'p-ANCA ou anti-MPO positivo', tipo: 'sim_nao', pontos: 6 },
        { id: 'fibrose', rotulo: 'Fibrose pulmonar ou doença pulmonar intersticial na imagem do tórax', tipo: 'sim_nao', pontos: 3 },
        { id: 'gn', rotulo: 'Glomerulonefrite pauci-imune na biópsia', tipo: 'sim_nao', pontos: 3 },
        { id: 'sinonasal', rotulo: 'Sintomas ou sinais sinonasais (secreção nasal sanguinolenta, úlceras, crostas, congestão, obstrução ou perfuração de septo)', tipo: 'sim_nao', pontos: -3 },
        { id: 'c_anca', rotulo: 'c-ANCA ou anti-PR3 positivo', tipo: 'sim_nao', pontos: -1 },
        { id: 'eosinofilos', rotulo: 'Eosinófilos de 1 × 10⁹/L ou mais (1.000/mm³)', tipo: 'sim_nao', pontos: -4 },
    ],
    pontuacaoMinima: -8,
    pontuacaoMaxima: 12,
    desvios: [
        { quando: (v) => !v.vasculite, ocultarTotal: true, faixa: { rotulo: 'Pré-requisito não atendido', interpretacao: 'Sem diagnóstico de vasculite de pequenos ou médios vasos (após excluir imitadores), os critérios não se aplicam.' } },
    ],
    faixas: [
        { de: -8, rotulo: 'Não classificado como MPA (abaixo de 5)', interpretacao: 'Pontuação abaixo de 5: não atinge o corte de classificação.' },
        { de: 5, rotulo: 'Classificado como MPA (5 ou mais)', interpretacao: 'Pontuação de 5 ou mais: atinge o corte de classificação.' },
    ],
    notas: ['Três itens subtraem pontos: sinais sinonasais (-3), c-ANCA/anti-PR3 positivo (-1) e eosinófilos altos (-4). Valores conferidos no resumo oficial do artigo.'],
    cid10Sugeridos: ['M31.7'],
    fontes: [
        { citacao: 'Suppiah R et al. 2022 American College of Rheumatology/EULAR classification criteria for microscopic polyangiitis. Arthritis Rheumatol 2022;74(3):400-406.', link: 'https://doi.org/10.1002/art.41983' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios de classificação publicados pelo ACR/EULAR; rótulos e textos escritos com palavras próprias.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'pesos', rotulo: 'Pesos dos critérios', descricao: 'Vieram do resumo; conferir na tabela do critério ACR/EULAR.' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { p_anca: true, gn: true }, total: 9, faixa: 'Pré-requisito não atendido' },
        { valores: { vasculite: true, p_anca: true }, total: 6, faixa: 'Classificado como MPA (5 ou mais)' },
        { valores: { vasculite: true, p_anca: true, eosinofilos: true }, total: 2, faixa: 'Não classificado como MPA (abaixo de 5)' },
        { valores: { vasculite: true, gn: true, fibrose: true, sinonasal: true }, total: 3, faixa: 'Não classificado como MPA (abaixo de 5)' },
        { valores: { vasculite: true, gn: true, fibrose: true }, total: 6, faixa: 'Classificado como MPA (5 ou mais)' },
    ],
};
