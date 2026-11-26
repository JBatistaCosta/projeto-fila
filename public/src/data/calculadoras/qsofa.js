// qSOFA (triagem rápida de risco na suspeita de sepse). Texto próprio. Status: a conferir.
export default {
    id: 'qsofa',
    nome: 'qSOFA (suspeita de sepse)',
    tipo: 'escore',
    especialidades: ['urgencia', 'clinica_medica'],
    finalidade: 'Identificar à beira do leito quem, com suspeita de infecção, tem maior risco de evolução ruim (morte ou internação prolongada em UTI).',
    populacao: 'Adultos fora da UTI com suspeita de infecção.',
    naoUsarSe: [
        'Não diagnostica sepse e não a exclui: pontuação baixa não afasta o risco. É um alerta, não um critério diagnóstico.',
        'Não substitui o escore SOFA completo, que usa exames de laboratório.',
    ],
    campos: [
        { id: 'fr', rotulo: 'Frequência respiratória', tipo: 'numero', unidade: 'irpm', min: 4, max: 80, passo: 1, regra: { cmp: '>=', valor: 22, pontos: 1 }, dica: 'Ponto se for 22 ou mais.' },
        { id: 'mental', rotulo: 'Alteração do nível de consciência (Glasgow abaixo de 15)', tipo: 'sim_nao', pontos: 1 },
        { id: 'pas', rotulo: 'Pressão arterial sistólica', tipo: 'numero', unidade: 'mmHg', min: 30, max: 300, passo: 1, regra: { cmp: '<=', valor: 100, pontos: 1 }, dica: 'Ponto se for 100 ou menos.' },
    ],
    pontuacaoMaxima: 3,
    faixas: [
        { de: 0, rotulo: 'Menos de 2 critérios', recomendacao: 'Reavaliar periodicamente; o resultado não afasta sepse.', interpretacao: 'Pontuação 0 ou 1: não atinge o alerta do qSOFA, o que não afasta sepse.' },
        { de: 2, rotulo: 'Dois ou mais critérios: maior risco', recomendacao: 'Avaliar disfunção de órgãos (SOFA, lactato) e acionar o protocolo de sepse do serviço.', interpretacao: 'Pontuação 2 ou 3: maior risco de evolução ruim; indica avaliar disfunção de órgãos.' },
    ],
    recomendacoesFonte: 'Singer M et al. The Third International Consensus Definitions for Sepsis and Septic Shock (Sepsis-3). JAMA 2016;315(8):801-810.',
    cid10Sugeridos: ['A41'],
    fontes: [
        { citacao: 'Singer M et al. The Third International Consensus Definitions for Sepsis and Septic Shock (Sepsis-3). JAMA 2016;315(8):801-810.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Third+International+Consensus+Definitions+Sepsis+Septic+Shock+Sepsis-3' },
        { citacao: 'Seymour CW et al. Assessment of clinical criteria for sepsis: for the Third International Consensus Definitions for Sepsis and Septic Shock (Sepsis-3). JAMA 2016;315(8):762-774.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Assessment+of+Clinical+Criteria+for+Sepsis+Third+International+Consensus+Definitions' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios publicados nos artigos originais; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: {}, faltando: ['Frequência respiratória', 'Pressão arterial sistólica'] },
        { valores: { fr: '16', pas: '120' }, total: 0, faixa: 'Menos de 2 critérios' },
        { valores: { fr: '22', pas: '120' }, total: 1, faixa: 'Menos de 2 critérios' },
        { valores: { fr: '24', pas: '100' }, total: 2, faixa: 'Dois ou mais critérios: maior risco' },
        { valores: { fr: '30', pas: '85', mental: true }, total: 3, faixa: 'Dois ou mais critérios: maior risco' },
    ],
};
