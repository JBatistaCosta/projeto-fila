// Critérios de classificação da esclerose sistêmica ACR/EULAR 2013. Texto próprio. Status: a conferir.
const OP = (arr) => arr.map(([valor, rotulo, pontos]) => ({ valor, rotulo, pontos }));
export default {
    id: 'ssc-2013',
    nome: 'Esclerose sistêmica: critérios ACR/EULAR 2013',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar esclerose sistêmica (esclerodermia) para pesquisa e uniformização, somando a maior pontuação de cada categoria.',
    populacao: 'Pessoas consideradas para um estudo de esclerose sistêmica.',
    naoUsarSe: [
        'São critérios de classificação, não de diagnóstico.',
        'Não se aplicam a quem tem pele espessada poupando os dedos, nem a quem tem outra doença esclerodermiforme que explique melhor o quadro.',
    ],
    campos: [
        { id: 'excluida', rotulo: 'Pele espessada poupando os dedos, ou outra doença esclerodermiforme explica melhor (fasciíte eosinofílica, morfeia generalizada, escleromixedema, fibrose sistêmica nefrogênica etc.)', tipo: 'sim_nao', pontos: 0 },
        { id: 'proximal', rotulo: 'Espessamento da pele dos dedos das duas mãos que se estende além das articulações metacarpofalangeanas (critério suficiente)', tipo: 'sim_nao', pontos: 9 },
        { id: 'dedos', rotulo: 'Espessamento da pele dos dedos (vale o mais alto)', tipo: 'escolha', padrao: '0', opcoes: OP([['0', 'Ausente', 0], ['2', 'Dedos "em salsicha" (inchaço difuso)', 2], ['4', 'Esclerodactilia (além das metacarpofalangeanas, antes das interfalangeanas proximais)', 4]]) },
        { id: 'pontas', rotulo: 'Lesões nas pontas dos dedos (vale o mais alto)', tipo: 'escolha', padrao: '0', opcoes: OP([['0', 'Ausentes', 0], ['2', 'Úlceras digitais', 2], ['3', 'Cicatrizes puntiformes (pitting)', 3]]) },
        { id: 'telang', rotulo: 'Telangiectasias', tipo: 'sim_nao', pontos: 2 },
        { id: 'capilar', rotulo: 'Alteração típica dos capilares da prega ungueal', tipo: 'sim_nao', pontos: 2 },
        { id: 'pulmao', rotulo: 'Hipertensão arterial pulmonar e/ou doença pulmonar intersticial (soma no máximo 2)', tipo: 'escolha', padrao: '0', opcoes: OP([['0', 'Nenhuma', 0], ['2', 'Hipertensão arterial pulmonar', 2], ['2b', 'Doença pulmonar intersticial', 2], ['2c', 'As duas', 2]]) },
        { id: 'raynaud', rotulo: 'Fenômeno de Raynaud', tipo: 'sim_nao', pontos: 3 },
        { id: 'anticorpos', rotulo: 'Autoanticorpos da esclerose sistêmica: anticentrômero, anti-topoisomerase I (anti-Scl-70) ou anti-RNA polimerase III (soma no máximo 3)', tipo: 'sim_nao', pontos: 3 },
    ],
    pontuacaoMaxima: 28,
    desvios: [
        { quando: (v) => !!v.excluida, ocultarTotal: true, faixa: { rotulo: 'Critérios não se aplicam', interpretacao: 'Pele espessada poupando os dedos, ou outra doença esclerodermiforme que explique melhor: os critérios não se aplicam.' } },
    ],
    faixas: [
        { de: 0, rotulo: 'Não classificado como esclerose sistêmica (abaixo de 9)', interpretacao: 'Pontuação abaixo de 9: não atinge o corte de classificação.' },
        { de: 9, rotulo: 'Classificado como esclerose sistêmica (9 ou mais)', interpretacao: 'Pontuação de 9 ou mais: atinge o corte de classificação como esclerose sistêmica definida.' },
    ],
    notas: ['Cada categoria conta só o maior valor presente. O espessamento além das metacarpofalangeanas, sozinho, já basta (9 pontos).'],
    cid10Sugeridos: ['M34'],
    fontes: [
        { citacao: 'van den Hoogen F et al. 2013 classification criteria for systemic sclerosis: an ACR/EULAR collaborative initiative. Arthritis Rheum 2013;65(11):2737-2747.', link: 'https://doi.org/10.1002/art.38098' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios de classificação publicados pelo ACR/EULAR; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { excluida: true, proximal: true }, total: 9, faixa: 'Critérios não se aplicam' },
        { valores: { proximal: true }, total: 9, faixa: 'Classificado como esclerose sistêmica (9 ou mais)' },
        { valores: { dedos: '2', raynaud: true, anticorpos: true }, total: 8, faixa: 'Não classificado como esclerose sistêmica (abaixo de 9)' },
        { valores: { dedos: '4', pontas: '3', raynaud: true }, total: 10, faixa: 'Classificado como esclerose sistêmica (9 ou mais)' },
        { valores: { pulmao: '2c', telang: true, capilar: true, raynaud: true }, total: 9, faixa: 'Classificado como esclerose sistêmica (9 ou mais)' },
    ],
};
