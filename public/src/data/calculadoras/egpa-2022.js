// Critérios de classificação da granulomatose eosinofílica com poliangiite ACR/EULAR 2022. Texto próprio. Status: a conferir.
export default {
    id: 'egpa-2022',
    nome: 'Granulomatose eosinofílica com poliangiite (EGPA): critérios ACR/EULAR 2022',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar granulomatose eosinofílica com poliangiite (síndrome de Churg-Strauss) entre as vasculites de pequenos e médios vasos.',
    populacao: 'Pessoas com diagnóstico de vasculite de pequenos ou médios vasos, depois de excluir imitadores.',
    naoUsarSe: [
        'São critérios de classificação, não de diagnóstico.',
        'Só se aplicam depois de excluir imitadores de vasculite (infecções, neoplasias, drogas, outras doenças).',
    ],
    campos: [
        { id: 'vasculite', rotulo: 'Diagnóstico de vasculite de pequenos ou médios vasos, depois de excluir imitadores (obrigatório)', tipo: 'sim_nao', pontos: 0 },
        { id: 'eosinofilos', rotulo: 'Maior contagem de eosinófilos de 1 × 10⁹/L ou mais (1.000/mm³)', tipo: 'sim_nao', pontos: 5 },
        { id: 'obstrutiva', rotulo: 'Doença obstrutiva das vias aéreas (asma ou outra)', tipo: 'sim_nao', pontos: 3 },
        { id: 'polipos', rotulo: 'Pólipos nasais', tipo: 'sim_nao', pontos: 3 },
        { id: 'biopsia', rotulo: 'Inflamação extravascular com predomínio de eosinófilos na biópsia', tipo: 'sim_nao', pontos: 2 },
        { id: 'mononeurite', rotulo: 'Mononeurite múltipla ou neuropatia motora não causada por radiculopatia', tipo: 'sim_nao', pontos: 1 },
        { id: 'c_anca', rotulo: 'c-ANCA ou anti-PR3 positivo', tipo: 'sim_nao', pontos: -3 },
        { id: 'hematuria', rotulo: 'Hematuria', tipo: 'sim_nao', pontos: -1 },
    ],
    pontuacaoMinima: -4,
    pontuacaoMaxima: 14,
    desvios: [
        { quando: (v) => !v.vasculite, ocultarTotal: true, faixa: { rotulo: 'Pré-requisito não atendido', interpretacao: 'Sem diagnóstico de vasculite de pequenos ou médios vasos (após excluir imitadores), os critérios não se aplicam.' } },
    ],
    faixas: [
        { de: -4, rotulo: 'Não classificado como EGPA (abaixo de 6)', interpretacao: 'Pontuação abaixo de 6: não atinge o corte de classificação.' },
        { de: 6, rotulo: 'Classificado como EGPA (6 ou mais)', interpretacao: 'Pontuação de 6 ou mais: atinge o corte de classificação.' },
    ],
    notas: ['Dois itens subtraem pontos: c-ANCA/anti-PR3 positivo (-3) e hematuria (-1). Valores conferidos no resumo oficial do artigo.'],
    cid10Sugeridos: ['M30.1'],
    fontes: [
        { citacao: 'Grayson PC et al. 2022 American College of Rheumatology/EULAR classification criteria for eosinophilic granulomatosis with polyangiitis. Arthritis Rheumatol 2022;74(3):386-392.', link: 'https://doi.org/10.1002/art.41982' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios de classificação publicados pelo ACR/EULAR; rótulos e textos escritos com palavras próprias.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'pesos', rotulo: 'Pesos dos critérios', descricao: 'Vieram do resumo; conferir na tabela do critério ACR/EULAR.' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { eosinofilos: true, obstrutiva: true }, total: 8, faixa: 'Pré-requisito não atendido' },
        { valores: { vasculite: true, eosinofilos: true, obstrutiva: true }, total: 8, faixa: 'Classificado como EGPA (6 ou mais)' },
        { valores: { vasculite: true, eosinofilos: true, hematuria: true }, total: 4, faixa: 'Não classificado como EGPA (abaixo de 6)' },
        { valores: { vasculite: true, obstrutiva: true, polipos: true }, total: 6, faixa: 'Classificado como EGPA (6 ou mais)' },
        { valores: { vasculite: true, obstrutiva: true, polipos: true, c_anca: true }, total: 3, faixa: 'Não classificado como EGPA (abaixo de 6)' },
    ],
};
