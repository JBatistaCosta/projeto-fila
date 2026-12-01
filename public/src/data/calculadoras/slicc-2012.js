// Critérios SLICC 2012 para lúpus eritematoso sistêmico. Texto próprio. Status: a conferir.
const C = (id, rotulo, dica) => ({ id, rotulo, tipo: 'sim_nao', pontos: 1, ...(dica ? { dica } : {}) });
const CLINICOS = ['cutaneoAgudo', 'cutaneoCronico', 'ulceras', 'alopecia', 'sinovite', 'serosite', 'renal', 'neuro', 'hemolitica', 'leucopenia', 'plaquetopenia'];
const IMUNOLOGICOS = ['ana', 'dsdna', 'sm', 'aps', 'complemento', 'coombs'];
const contar = (v, ids) => ids.filter(i => v[i]).length;
export default {
    id: 'slicc-2012',
    nome: 'Lúpus eritematoso sistêmico: critérios SLICC 2012',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar lúpus contando critérios clínicos e imunológicos: 4 ou mais, com pelo menos 1 clínico e 1 imunológico, ou nefrite lúpica na biópsia com ANA ou anti-DNA nativo.',
    populacao: 'Pessoas com suspeita de lúpus eritematoso sistêmico.',
    naoUsarSe: [
        'São critérios de classificação, não de diagnóstico.',
        'Os critérios não precisam ocorrer ao mesmo tempo, mas cada um deve ter explicação diferente de outra causa.',
        'Para comparar com os critérios EULAR/ACR 2019, use a calculadora própria: são sistemas diferentes.',
    ],
    campos: [
        { id: 'nefriteBiopsia', rotulo: 'Nefrite lúpica comprovada por biópsia (compatível com lúpus)', tipo: 'sim_nao', pontos: 0 },
        C('cutaneoAgudo', 'Clínico: lúpus cutâneo agudo (eritema malar, lúpus bolhoso, necrólise epidérmica tóxica-símile, erupção maculopapular, fotossensível) na ausência de dermatomiosite', 'Também vale lúpus cutâneo subagudo (lesão psoriasiforme ou anular não endurecida que cura sem cicatriz).'),
        C('cutaneoCronico', 'Clínico: lúpus cutâneo crônico (discoide clássico, hipertrófico, paniculite lúpica, lúpus tumidus, perniose, lúpus discoide/líquen plano sobreposto)'),
        C('ulceras', 'Clínico: úlceras orais (palato, bochecha, língua) ou nasais, sem outra causa (vasculite, Behçet, herpes, doença inflamatória intestinal, artrite reativa, alimentos ácidos)'),
        C('alopecia', 'Clínico: alopecia não cicatricial difusa (afinamento ou fragilidade do cabelo com fios quebrados), sem outra causa'),
        C('sinovite', 'Clínico: sinovite em 2 ou mais articulações (edema ou derrame), ou dor em 2 ou mais articulações com rigidez matinal de 30 minutos ou mais'),
        C('serosite', 'Clínico: serosite (pleurisia típica por mais de 1 dia, derrame pleural, atrito pleural; dor pericárdica típica, derrame pericárdico, atrito ou pericardite no ECG), sem outra causa'),
        C('renal', 'Clínico: renal (relação proteína/creatinina ou proteinúria de 24 horas acima de 500 mg/24 h) ou cilindros hemáticos'),
        C('neuro', 'Clínico: neurológico (convulsão, psicose, mononeurite múltipla, mielite, neuropatia periférica ou craniana, estado confusional agudo), sem outra causa'),
        C('hemolitica', 'Clínico: anemia hemolítica'),
        C('leucopenia', 'Clínico: leucopenia (abaixo de 4.000/mm³ pelo menos uma vez) ou linfopenia (abaixo de 1.000/mm³ pelo menos uma vez), sem outra causa'),
        C('plaquetopenia', 'Clínico: plaquetopenia (abaixo de 100.000/mm³ pelo menos uma vez), sem outra causa'),
        C('ana', 'Imunológico: ANA acima do valor de referência do laboratório'),
        C('dsdna', 'Imunológico: anti-DNA nativo (anti-dsDNA) acima do valor de referência (ou mais de 2 vezes se por ELISA)'),
        C('sm', 'Imunológico: anti-Sm positivo'),
        C('aps', 'Imunológico: anticorpo antifosfolípide (anticoagulante lúpico, VDRL falso-positivo, anticardiolipina ou anti-beta-2-glicoproteína I em título médio ou alto)'),
        C('complemento', 'Imunológico: complemento baixo (C3, C4 ou CH50)'),
        C('coombs', 'Imunológico: Coombs direto positivo (na ausência de anemia hemolítica)'),
    ],
    pontuacaoMaxima: 17,
    desvios: [
        { quando: (v) => !!v.nefriteBiopsia && !!(v.ana || v.dsdna), ocultarTotal: true, faixa: { rotulo: 'Classificado como lúpus (nefrite lúpica na biópsia com ANA ou anti-dsDNA)', interpretacao: 'Nefrite compatível com lúpus na biópsia mais ANA ou anti-DNA nativo positivo: classifica sem precisar de mais critérios.' } },
        { quando: (v, p, t) => t >= 4 && contar(v, CLINICOS) >= 1 && contar(v, IMUNOLOGICOS) >= 1, faixa: { rotulo: 'Classificado como lúpus (4 ou mais critérios, com 1 clínico e 1 imunológico)', interpretacao: 'Pelo menos 4 critérios no total, incluindo pelo menos 1 clínico e 1 imunológico: atinge o critério SLICC.' } },
        { quando: (v, p, t) => t >= 4, faixa: { rotulo: 'Não classificado (faltam critério clínico ou imunológico)', interpretacao: 'Há 4 ou mais critérios, mas todos do mesmo grupo: é preciso pelo menos 1 clínico e 1 imunológico.' } },
    ],
    faixas: [
        { de: 0, rotulo: 'Não classificado como lúpus (menos de 4 critérios)', interpretacao: 'Menos de 4 critérios e sem nefrite lúpica na biópsia com ANA ou anti-dsDNA: não atinge o critério SLICC.' },
    ],
    cid10Sugeridos: ['M32'],
    fontes: [
        { citacao: 'Petri M et al. Derivation and validation of the Systemic Lupus International Collaborating Clinics classification criteria for systemic lupus erythematosus. Arthritis Rheum 2012;64(8):2677-2686.', link: 'https://doi.org/10.1002/art.34473' },
    ],
    versao: '1', atualizadoEm: '2026-12-01',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios de classificação publicados no artigo original; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    revisao: [{ id: 'descricoes', rotulo: 'Definições resumidas de cada critério', descricao: 'Os textos de cada critério foram resumidos de memória; comparar com a Tabela 1 do artigo de Petri 2012.' }],
    casosTeste: [
        { valores: { cutaneoAgudo: true, ulceras: true, alopecia: true }, total: 3, faixa: 'Não classificado como lúpus (menos de 4 critérios)' },
        { valores: { nefriteBiopsia: true, ana: true }, total: 1, faixa: 'Classificado como lúpus (nefrite lúpica na biópsia com ANA ou anti-dsDNA)' },
        { valores: { nefriteBiopsia: true, sm: true }, total: 1, faixa: 'Não classificado como lúpus (menos de 4 critérios)' },
        { valores: { cutaneoAgudo: true, ulceras: true, ana: true, dsdna: true }, total: 4, faixa: 'Classificado como lúpus (4 ou mais critérios, com 1 clínico e 1 imunológico)' },
        { valores: { cutaneoAgudo: true, ulceras: true, alopecia: true, sinovite: true }, total: 4, faixa: 'Não classificado (faltam critério clínico ou imunológico)' },
        { valores: { ana: true, dsdna: true, sm: true, complemento: true }, total: 4, faixa: 'Não classificado (faltam critério clínico ou imunológico)' },
    ],
};
