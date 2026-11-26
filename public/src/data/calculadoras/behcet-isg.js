// Critérios do Grupo Internacional de Estudo da Doença de Behçet (ISG, 1990). Texto próprio. Status: a conferir.
export default {
    id: 'behcet-isg',
    nome: 'Doença de Behçet: critérios ISG 1990',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar a doença de Behçet pelo critério clássico: úlcera oral recorrente mais 2 outras manifestações.',
    populacao: 'Pessoas com suspeita de doença de Behçet.',
    naoUsarSe: [
        'São critérios de classificação, não de diagnóstico.',
        'A úlcera oral recorrente é obrigatória. O critério é menos sensível que o ICBD 2014 (pode deixar de classificar casos sem úlcera oral típica).',
    ],
    campos: [
        { id: 'oral', rotulo: 'Úlcera oral recorrente (aftosa, de qualquer forma ou tamanho), pelo menos 3 vezes em 12 meses (obrigatório)', tipo: 'sim_nao', pontos: 0 },
        { id: 'genital', rotulo: 'Úlcera genital recorrente ou cicatriz de úlcera, observada pelo médico ou referida de forma confiável', tipo: 'sim_nao', pontos: 1 },
        { id: 'olho', rotulo: 'Lesão ocular (uveíte anterior ou posterior, células no vítreo ou vasculite retiniana)', tipo: 'sim_nao', pontos: 1 },
        { id: 'pele', rotulo: 'Lesão de pele (eritema nodoso, pseudofoliculite, lesão papulopustulosa ou acneiforme em pós-adolescente sem corticoide)', tipo: 'sim_nao', pontos: 1 },
        { id: 'patergia', rotulo: 'Teste de patergia positivo (pápula maior que 2 mm lida por médico, 24 a 48 horas após a picada)', tipo: 'sim_nao', pontos: 1 },
    ],
    pontuacaoMaxima: 4,
    desvios: [
        { quando: (v) => !v.oral, ocultarTotal: true, faixa: { rotulo: 'Critério obrigatório ausente (úlcera oral recorrente)', interpretacao: 'Sem úlcera oral recorrente, o critério ISG não classifica como doença de Behçet.' } },
    ],
    faixas: [
        { de: 0, rotulo: 'Não preenche os critérios ISG (menos de 2 manifestações)', interpretacao: 'Úlcera oral recorrente com menos de 2 das outras 4 manifestações: não preenche.' },
        { de: 2, rotulo: 'Preenche os critérios ISG (2 ou mais manifestações)', interpretacao: 'Úlcera oral recorrente mais 2 ou mais das outras 4 manifestações: preenche os critérios.' },
    ],
    cid10Sugeridos: ['M35.2'],
    fontes: [
        { citacao: 'International Study Group for Behçet\'s Disease. Criteria for diagnosis of Behçet\'s disease. Lancet 1990;335(8697):1078-1080.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Criteria+for+diagnosis+of+Behcet%27s+disease+International+Study+Group+Lancet+1990' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios publicados no artigo original; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { genital: true, pele: true }, total: 2, faixa: 'Critério obrigatório ausente (úlcera oral recorrente)' },
        { valores: { oral: true, genital: true }, total: 1, faixa: 'Não preenche os critérios ISG (menos de 2 manifestações)' },
        { valores: { oral: true, genital: true, olho: true }, total: 2, faixa: 'Preenche os critérios ISG (2 ou mais manifestações)' },
        { valores: { oral: true, genital: true, olho: true, pele: true, patergia: true }, total: 4, faixa: 'Preenche os critérios ISG (2 ou mais manifestações)' },
    ],
};
