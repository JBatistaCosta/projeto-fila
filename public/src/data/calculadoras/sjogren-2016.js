// Critérios de classificação da síndrome de Sjögren primária ACR/EULAR 2016. Texto próprio. Status: a conferir.
export default {
    id: 'sjogren-2016',
    nome: 'Síndrome de Sjögren primária: critérios ACR/EULAR 2016',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar a síndrome de Sjögren primária somando 5 itens (biópsia, anti-SSA e três testes de secura).',
    populacao: 'Pessoas com pelo menos um sintoma de olho ou boca seca, ou com suspeita de Sjögren por manifestação sistêmica.',
    naoUsarSe: [
        'São critérios de classificação, não de diagnóstico.',
        'Não se aplicam a quem tem diagnóstico prévio de radioterapia de cabeça e pescoço, hepatite C ativa, AIDS, sarcoidose, amiloidose, doença do enxerto contra o hospedeiro ou doença relacionada ao IgG4.',
        'Quem usa medicamento anticolinérgico deve ser avaliado para secura depois de um intervalo sem ele.',
    ],
    campos: [
        { id: 'entrada', rotulo: 'Entrada: sintoma de olho ou boca seca (ex.: olho seco diário por mais de 3 meses, areia nos olhos, boca seca diária) ou suspeita por manifestação sistêmica', tipo: 'sim_nao', pontos: 0 },
        { id: 'exclusao', rotulo: 'Exclusão: radioterapia de cabeça e pescoço, hepatite C ativa, AIDS, sarcoidose, amiloidose, doença do enxerto contra o hospedeiro ou doença relacionada ao IgG4', tipo: 'sim_nao', pontos: 0 },
        { id: 'biopsia', rotulo: 'Biópsia de glândula salivar labial com sialadenite linfocítica focal e escore de foco de 1 ou mais por 4 mm²', tipo: 'sim_nao', pontos: 3 },
        { id: 'ssa', rotulo: 'Anti-SSA/Ro positivo', tipo: 'sim_nao', pontos: 3 },
        { id: 'oss', rotulo: 'Escore de coloração ocular (OSS) de 5 ou mais (ou van Bijsterveld de 4 ou mais) em pelo menos um olho', tipo: 'sim_nao', pontos: 1 },
        { id: 'schirmer', rotulo: 'Teste de Schirmer de 5 mm ou menos em 5 minutos, em pelo menos um olho', tipo: 'sim_nao', pontos: 1 },
        { id: 'saliva', rotulo: 'Fluxo salivar total sem estímulo de 0,1 ml/min ou menos', tipo: 'sim_nao', pontos: 1 },
    ],
    pontuacaoMaxima: 9,
    desvios: [
        { quando: (v) => !v.entrada, ocultarTotal: true, faixa: { rotulo: 'Critério de entrada não atendido', interpretacao: 'Sem sintoma de olho ou boca seca (ou suspeita sistêmica), os critérios não se aplicam.' } },
        { quando: (v) => !!v.exclusao, ocultarTotal: true, faixa: { rotulo: 'Critério de exclusão presente', interpretacao: 'Condição de exclusão presente: os critérios não se aplicam.' } },
    ],
    faixas: [
        { de: 0, rotulo: 'Não classificado como Sjögren primária (abaixo de 4)', interpretacao: 'Pontuação abaixo de 4: não atinge o corte de classificação.' },
        { de: 4, rotulo: 'Classificado como Sjögren primária (4 ou mais)', interpretacao: 'Pontuação de 4 ou mais: atinge o corte de classificação.' },
    ],
    cid10Sugeridos: ['M35.0'],
    fontes: [
        { citacao: 'Shiboski CH et al. 2016 ACR-EULAR classification criteria for primary Sjögren\'s syndrome. Arthritis Rheumatol 2017;69(1):35-45.', link: 'https://doi.org/10.1002/art.39859' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios de classificação publicados pelo ACR/EULAR; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { biopsia: true, ssa: true }, total: 6, faixa: 'Critério de entrada não atendido' },
        { valores: { entrada: true, exclusao: true, ssa: true }, total: 3, faixa: 'Critério de exclusão presente' },
        { valores: { entrada: true, oss: true, schirmer: true, saliva: true }, total: 3, faixa: 'Não classificado como Sjögren primária (abaixo de 4)' },
        { valores: { entrada: true, ssa: true, schirmer: true }, total: 4, faixa: 'Classificado como Sjögren primária (4 ou mais)' },
        { valores: { entrada: true, biopsia: true, ssa: true, oss: true, schirmer: true, saliva: true }, total: 9, faixa: 'Classificado como Sjögren primária (4 ou mais)' },
    ],
};
