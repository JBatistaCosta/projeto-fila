// Critérios Internacionais da Doença de Behçet (ICBD 2014). Texto próprio. Status: a conferir.
export default {
    id: 'behcet-icbd',
    nome: 'Doença de Behçet: critérios ICBD 2014',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar a doença de Behçet somando manifestações com pesos diferentes (critérios internacionais de 2014).',
    populacao: 'Pessoas com suspeita de doença de Behçet (úlceras orais e outras manifestações sistêmicas).',
    naoUsarSe: [
        'São critérios de classificação, não de diagnóstico: o diagnóstico é clínico e exclui outras doenças parecidas.',
        'O teste de patergia é opcional: só marque se foi feito e deu positivo.',
        'Comparado ao critério do Grupo Internacional de 1990, o ICBD é mais sensível e um pouco menos específico.',
    ],
    campos: [
        { id: 'oral', rotulo: 'Aftose oral (úlceras orais recorrentes)', tipo: 'sim_nao', pontos: 2 },
        { id: 'genital', rotulo: 'Aftose genital (úlceras genitais)', tipo: 'sim_nao', pontos: 2 },
        { id: 'ocular', rotulo: 'Lesões oculares (por exemplo uveíte anterior ou posterior, vasculite retiniana)', tipo: 'sim_nao', pontos: 2 },
        { id: 'pele', rotulo: 'Lesões de pele (por exemplo eritema nodoso, pseudofoliculite, lesões papulopustulosas)', tipo: 'sim_nao', pontos: 1 },
        { id: 'neuro', rotulo: 'Manifestações neurológicas', tipo: 'sim_nao', pontos: 1 },
        { id: 'vascular', rotulo: 'Manifestações vasculares (por exemplo tromboflebite superficial, trombose venosa ou arterial, aneurisma)', tipo: 'sim_nao', pontos: 1 },
        { id: 'patergia', rotulo: 'Teste de patergia positivo (só se foi realizado)', tipo: 'sim_nao', pontos: 1 },
    ],
    pontuacaoMaxima: 10,
    faixas: [
        { de: 0, rotulo: 'Não classificada como doença de Behçet (abaixo de 4)', interpretacao: 'Pontuação abaixo de 4: não atinge o corte do ICBD.' },
        { de: 4, rotulo: 'Classificada como doença de Behçet (4 ou mais)', interpretacao: 'Pontuação de 4 ou mais: atinge o corte de classificação do ICBD.' },
    ],
    notas: ['Os exemplos entre parênteses de cada manifestação são orientações (a conferir contra o artigo original); o que vale é a definição do artigo.'],
    cid10Sugeridos: ['M35.2'],
    fontes: [
        { citacao: 'Davatchi F et al. The International Criteria for Behçet\'s Disease (ICBD): a collaborative study of 27 countries on the sensitivity and specificity of the new criteria. J Eur Acad Dermatol Venereol 2014;28(3):338-347.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=International+Criteria+for+Behcet%27s+Disease+ICBD+collaborative+study+of+27+countries+sensitivity+specificity' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios publicados no artigo original; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: {}, total: 0, faixa: 'Não classificada como doença de Behçet (abaixo de 4)' },
        { valores: { oral: true, pele: true }, total: 3, faixa: 'Não classificada como doença de Behçet (abaixo de 4)' },
        { valores: { oral: true, genital: true }, total: 4, faixa: 'Classificada como doença de Behçet (4 ou mais)' },
        { valores: { oral: true, pele: true, patergia: true }, total: 4, faixa: 'Classificada como doença de Behçet (4 ou mais)' },
        { valores: { oral: true, genital: true, ocular: true, pele: true, neuro: true, vascular: true, patergia: true }, total: 10, faixa: 'Classificada como doença de Behçet (4 ou mais)' },
    ],
};
