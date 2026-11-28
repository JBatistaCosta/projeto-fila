// Critérios de classificação da granulomatose com poliangiite ACR/EULAR 2022. Texto próprio. Status: a conferir.
export default {
    id: 'gpa-2022',
    nome: 'Granulomatose com poliangiite (GPA): critérios ACR/EULAR 2022',
    tipo: 'escore',
    especialidades: ['reumatologia', 'nefrologia', 'clinica_medica'],
    finalidade: 'Classificar granulomatose com poliangiite (antiga granulomatose de Wegener) entre as vasculites de pequenos e médios vasos.',
    populacao: 'Pessoas com diagnóstico de vasculite de pequenos ou médios vasos, depois de excluir imitadores.',
    naoUsarSe: [
        'São critérios de classificação, não de diagnóstico.',
        'Só se aplicam depois de excluir imitadores de vasculite (infecções, neoplasias, drogas, outras doenças).',
    ],
    campos: [
        { id: 'vasculite', rotulo: 'Diagnóstico de vasculite de pequenos ou médios vasos, depois de excluir imitadores (obrigatório)', tipo: 'sim_nao', pontos: 0 },
        { id: 'nasal', rotulo: 'Secreção nasal sanguinolenta, crostas ou congestão/obstrução sinonasal', tipo: 'sim_nao', pontos: 3 },
        { id: 'cartilagem', rotulo: 'Acometimento de cartilagem (inflamação de orelha ou nariz, rouquidão ou estridor, comprometimento brônquico, deformidade do nariz em sela)', tipo: 'sim_nao', pontos: 2 },
        { id: 'audicao', rotulo: 'Perda auditiva condutiva ou neurossensorial', tipo: 'sim_nao', pontos: 1 },
        { id: 'c_anca', rotulo: 'c-ANCA ou anti-PR3 positivo', tipo: 'sim_nao', pontos: 5 },
        { id: 'pulmao', rotulo: 'Nódulos, massa ou cavitação pulmonar na imagem do tórax', tipo: 'sim_nao', pontos: 2 },
        { id: 'granuloma', rotulo: 'Granuloma, células gigantes ou inflamação granulomatosa na biópsia', tipo: 'sim_nao', pontos: 2 },
        { id: 'seios', rotulo: 'Inflamação ou consolidação de nariz e seios paranasais (ou mastoidite) na imagem', tipo: 'sim_nao', pontos: 1 },
        { id: 'gn', rotulo: 'Glomerulonefrite pauci-imune na biópsia', tipo: 'sim_nao', pontos: 1 },
        { id: 'p_anca', rotulo: 'p-ANCA ou anti-MPO positivo', tipo: 'sim_nao', pontos: -1 },
        { id: 'eosinofilos', rotulo: 'Eosinófilos de 1 × 10⁹/L ou mais (1.000/mm³)', tipo: 'sim_nao', pontos: -4 },
    ],
    pontuacaoMinima: -5,
    pontuacaoMaxima: 17,
    desvios: [
        { quando: (v) => !v.vasculite, ocultarTotal: true, faixa: { rotulo: 'Pré-requisito não atendido', interpretacao: 'Sem diagnóstico de vasculite de pequenos ou médios vasos (após excluir imitadores), os critérios não se aplicam.' } },
    ],
    faixas: [
        { de: -5, rotulo: 'Não classificado como GPA (abaixo de 5)', interpretacao: 'Pontuação abaixo de 5: não atinge o corte de classificação.' },
        { de: 5, rotulo: 'Classificado como GPA (5 ou mais)', interpretacao: 'Pontuação de 5 ou mais: atinge o corte de classificação.' },
    ],
    notas: ['Dois itens subtraem pontos: p-ANCA/anti-MPO positivo (-1) e eosinófilos altos (-4). Valores conferidos no resumo oficial do artigo.'],
    cid10Sugeridos: ['M31.3'],
    fontes: [
        { citacao: 'Robson JC et al. 2022 American College of Rheumatology/EULAR classification criteria for granulomatosis with polyangiitis. Arthritis Rheumatol 2022;74(3):393-399.', link: 'https://doi.org/10.1002/art.41986' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios de classificação publicados pelo ACR/EULAR; rótulos e textos escritos com palavras próprias.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'pesos', rotulo: 'Pesos dos critérios', descricao: 'Vieram do resumo; conferir na tabela do critério ACR/EULAR.' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { c_anca: true }, total: 5, faixa: 'Pré-requisito não atendido' },
        { valores: { vasculite: true, nasal: true, pulmao: true }, total: 5, faixa: 'Classificado como GPA (5 ou mais)' },
        { valores: { vasculite: true, c_anca: true, eosinofilos: true }, total: 1, faixa: 'Não classificado como GPA (abaixo de 5)' },
        { valores: { vasculite: true, c_anca: true, p_anca: true }, total: 4, faixa: 'Não classificado como GPA (abaixo de 5)' },
        { valores: { vasculite: true, c_anca: true, audicao: true }, total: 6, faixa: 'Classificado como GPA (5 ou mais)' },
    ],
};
