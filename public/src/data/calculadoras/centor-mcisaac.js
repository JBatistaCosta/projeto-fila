// Escore de Centor modificado por McIsaac (faringoamigdalite estreptocócica). Texto próprio. Status: a conferir.
export default {
    id: 'centor-mcisaac',
    nome: 'Centor / McIsaac (dor de garganta)',
    tipo: 'escore',
    especialidades: ['orl', 'clinica_medica', 'pediatria'],
    finalidade: 'Estimar a probabilidade de faringoamigdalite por estreptococo do grupo A em quem tem dor de garganta.',
    populacao: 'Pessoas a partir de 3 anos com dor de garganta aguda.',
    naoUsarSe: [
        'Não foi validado em menores de 3 anos.',
        'Não substitui o teste rápido ou a cultura quando indicados; serve para estimar a probabilidade antes deles.',
        'Pouco útil em quem já tem outros diagnósticos evidentes ou sinais de complicação.',
    ],
    campos: [
        { id: 'exsudato', rotulo: 'Exsudato ou edema nas amígdalas', tipo: 'sim_nao', pontos: 1 },
        { id: 'linfonodo', rotulo: 'Linfonodos cervicais anteriores aumentados e dolorosos', tipo: 'sim_nao', pontos: 1 },
        { id: 'febre', rotulo: 'Febre (temperatura acima de 38 °C, medida ou referida)', tipo: 'sim_nao', pontos: 1 },
        { id: 'sem_tosse', rotulo: 'Ausência de tosse', tipo: 'sim_nao', pontos: 1 },
        { id: 'idade', rotulo: 'Idade', tipo: 'numero', unidade: 'anos', min: 0, max: 120, passo: 1, doPaciente: 'idade', regras: [{ cmp: '>=', valor: 45, pontos: -1 }, { cmp: '>=', valor: 15, pontos: 0 }, { cmp: '>=', valor: 3, pontos: 1 }], dica: '3 a 14 anos = +1; 15 a 44 anos = 0; 45 anos ou mais = -1.' },
    ],
    avisosPopulacao: [
        { quando: (v) => Number(v.idade) < 3, texto: 'Idade abaixo de 3 anos: o escore não foi validado nessa faixa.' },
    ],
    pontuacaoMinima: -1,
    pontuacaoMaxima: 5,
    faixas: [
        { de: -1, rotulo: 'Probabilidade baixa', interpretacao: 'Pontuação de -1 a 1: probabilidade baixa de estreptococo do grupo A.' },
        { de: 2, rotulo: 'Probabilidade intermediária', interpretacao: 'Pontuação de 2 a 3: probabilidade intermediária.' },
        { de: 4, rotulo: 'Probabilidade alta', interpretacao: 'Pontuação de 4 ou mais: probabilidade alta.' },
    ],
    cid10Sugeridos: ['J03'],
    fontes: [
        { citacao: 'Centor RM et al. The diagnosis of strep throat in adults in the emergency room. Med Decis Making 1981;1(3):239-246.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=The+diagnosis+of+strep+throat+in+adults+in+the+emergency+room+Centor' },
        { citacao: 'McIsaac WJ et al. A clinical score to reduce unnecessary antibiotic use in patients with sore throat. CMAJ 1998;158(1):75-83.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=A+clinical+score+to+reduce+unnecessary+antibiotic+use+in+patients+with+sore+throat+McIsaac' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios publicados nos artigos originais; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { idade: '30' }, total: 0, faixa: 'Probabilidade baixa' },
        { valores: { idade: '60', sem_tosse: true }, total: 0, faixa: 'Probabilidade baixa' },
        { valores: { idade: '60' }, total: -1, faixa: 'Probabilidade baixa' },
        { valores: { idade: '8', exsudato: true, febre: true }, total: 3, faixa: 'Probabilidade intermediária' },
        { valores: { idade: '8', exsudato: true, linfonodo: true, febre: true, sem_tosse: true }, total: 5, faixa: 'Probabilidade alta' },
        { valores: { idade: '30', exsudato: true, linfonodo: true, febre: true, sem_tosse: true }, total: 4, faixa: 'Probabilidade alta' },
        { valores: { idade: '2', exsudato: true }, total: 1, avisos: 1 },
    ],
};
