// Regra de Ottawa para joelho: quando a radiografia é necessária após trauma agudo. Texto próprio. Status: a conferir.
export default {
    id: 'ottawa-joelho',
    nome: 'Regra de Ottawa para joelho',
    tipo: 'escore',
    especialidades: ['ortopedia', 'urgencia'],
    finalidade: 'Indicar se a radiografia do joelho é necessária após trauma agudo, para excluir fratura com alta sensibilidade.',
    populacao: 'Adultos com trauma agudo de joelho.',
    naoUsarSe: [
        'Regra para EXCLUIR fratura: sensibilidade de cerca de 98,5% e especificidade de cerca de 49% (revisão sistemática). Um resultado positivo não confirma fratura.',
        'Foi derivada em adultos; alguns estudos sugerem uso em crianças, mas isso não está validado aqui.',
        'Em lesões com exame pouco confiável (outras lesões dolorosas, alteração de consciência, déficit sensitivo), a regra perde valor; o julgamento do médico prevalece.',
        'A Pittsburgh knee rule teve maior especificidade em um estudo comparativo; não está incluída aqui.',
    ],
    campos: [
        { id: 'agudo', rotulo: 'Lesão aguda do joelho', tipo: 'sim_nao', pontos: 0 },
        { id: 'idade55', rotulo: 'Idade de 55 anos ou mais', tipo: 'sim_nao', pontos: 1 },
        { id: 'fibula', rotulo: 'Dor à palpação da cabeça da fíbula', tipo: 'sim_nao', pontos: 1 },
        { id: 'patela', rotulo: 'Dor isolada à palpação da patela (sem outra dor óssea no joelho)', tipo: 'sim_nao', pontos: 1 },
        { id: 'flexao', rotulo: 'Incapaz de flexionar o joelho além de 90°', tipo: 'sim_nao', pontos: 1 },
        { id: 'passos', rotulo: 'Incapaz de dar 4 passos com apoio, tanto logo após a lesão quanto no atendimento (mesmo mancando)', tipo: 'sim_nao', pontos: 1 },
    ],
    pontuacaoMaxima: 5,
    desvios: [
        { quando: (v) => !v.agudo, ocultarTotal: true, faixa: { rotulo: 'Sem lesão aguda do joelho: regra não se aplica', interpretacao: 'A regra só vale para trauma agudo do joelho.' } },
    ],
    faixas: [
        { de: 0, rotulo: 'Regra negativa: radiografia não indicada por esta regra', interpretacao: 'Nenhum critério positivo. Alta sensibilidade para fratura; ainda assim, o médico pode pedir a imagem se a suspeita clínica for forte.' },
        { de: 1, rotulo: 'Radiografia do joelho indicada', interpretacao: 'Pelo menos um critério positivo (qualquer um dos cinco indica a radiografia).' },
    ],
    cid10Sugeridos: ['S83', 'S82.0', 'S82.1'],
    fontes: [
        { citacao: 'Stiell IG et al. Implementation of the Ottawa Knee Rule for the use of radiography in acute knee injuries. JAMA 1997;278(27):2075-2079.', link: 'https://doi.org/10.1001/jama.1997.03550230051036' },
        { citacao: 'Bachmann LM et al. The accuracy of the Ottawa knee rule to rule out knee fractures: a systematic review. Ann Intern Med 2004;140(2):121-124.', link: 'https://pubmed.ncbi.nlm.nih.gov/14734335/' },
        { citacao: 'Yao K, Haque T. The Ottawa knee rules: a useful clinical decision tool. Aust Fam Physician 2012;41(4):223-224.', link: 'https://pubmed.ncbi.nlm.nih.gov/22472684/' },
    ],
    versao: '1', atualizadoEm: '2026-12-08',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Regra clínica publicada; textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { idade55: true }, total: 1, faixa: 'Sem lesão aguda do joelho: regra não se aplica' },
        { valores: { agudo: true }, total: 0, faixa: 'Regra negativa: radiografia não indicada por esta regra' },
        { valores: { agudo: true, patela: true }, total: 1, faixa: 'Radiografia do joelho indicada' },
        { valores: { agudo: true, idade55: true, passos: true }, total: 2, faixa: 'Radiografia do joelho indicada' },
    ],
};
