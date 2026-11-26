// Critérios de classificação de lúpus eritematoso sistêmico EULAR/ACR 2019. Texto próprio, a partir do artigo original. Status: a conferir.
// Em cada domínio conta só o achado de MAIOR peso: por isso cada domínio com mais de um item é uma escolha ("o mais alto presente").
const NENHUM = { valor: 'nenhum', rotulo: 'Nenhum destes', pontos: 0 };
const CLINICOS = ['febre', 'hematologico', 'neuro', 'mucocutaneo', 'serosa', 'articular', 'renal'];

export default {
    id: 'les-2019',
    nome: 'Lúpus eritematoso sistêmico: critérios EULAR/ACR 2019',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar lúpus eritematoso sistêmico (LES) somando domínios clínicos e imunológicos com pesos diferentes.',
    populacao: 'Adultos e crianças com suspeita de LES e fator antinuclear (FAN) positivo.',
    naoUsarSe: [
        'São critérios de CLASSIFICAÇÃO (estudos e padronização), não de diagnóstico: o diagnóstico é clínico.',
        'Só conte um achado se não houver explicação mais provável (infecção, medicamento, outra doença). Os achados não precisam ocorrer ao mesmo tempo; basta terem ocorrido uma vez.',
        'Em cada domínio conta apenas o achado de maior peso (marque o mais alto presente).',
    ],
    campos: [
        { id: 'ana', rotulo: 'FAN positivo pelo menos uma vez, em título de 1:80 ou mais em células HEp-2 (ou teste equivalente) (critério de entrada)', tipo: 'sim_nao', pontos: 0 },
        { id: 'febre', rotulo: 'Constitucional: febre acima de 38,3 °C', tipo: 'sim_nao', pontos: 2 },
        { id: 'hematologico', rotulo: 'Hematológico (marque o mais alto presente)', tipo: 'escolha', padrao: 'nenhum', dica: 'Leucopenia: leucócitos abaixo de 4.000/mm³. Plaquetopenia: abaixo de 100.000/mm³. Hemólise autoimune: sinais de hemólise (reticulócitos altos, haptoglobina baixa, bilirrubina indireta ou LDH altas) com Coombs direto positivo.', opcoes: [
            NENHUM,
            { valor: 'leucopenia', rotulo: 'Leucopenia', pontos: 3 },
            { valor: 'plaquetopenia', rotulo: 'Plaquetopenia', pontos: 4 },
            { valor: 'hemolise', rotulo: 'Hemólise autoimune', pontos: 4 },
        ] },
        { id: 'neuro', rotulo: 'Neuropsiquiátrico (marque o mais alto presente)', tipo: 'escolha', padrao: 'nenhum', dica: 'Delirium: alteração aguda (horas a menos de 2 dias) e flutuante de consciência e atenção, com mudança cognitiva ou de comportamento. Psicose: delírios ou alucinações sem crítica, sem delirium. Convulsão: crise generalizada ou focal.', opcoes: [
            NENHUM,
            { valor: 'delirium', rotulo: 'Delirium', pontos: 2 },
            { valor: 'psicose', rotulo: 'Psicose', pontos: 3 },
            { valor: 'convulsao', rotulo: 'Convulsão', pontos: 5 },
        ] },
        { id: 'mucocutaneo', rotulo: 'Mucocutâneo (marque o mais alto presente)', tipo: 'escolha', padrao: 'nenhum', dica: 'Lesões observadas por profissional de saúde. Lúpus cutâneo subagudo (anular ou psoriasiforme) ou discoide (cicatricial); agudo: eritema malar ou erupção maculopapular generalizada. Se houver biópsia, a histologia deve ser típica.', opcoes: [
            NENHUM,
            { valor: 'alopecia', rotulo: 'Alopecia não cicatricial', pontos: 2 },
            { valor: 'oral', rotulo: 'Úlceras orais', pontos: 2 },
            { valor: 'subagudo', rotulo: 'Lúpus cutâneo subagudo ou discoide', pontos: 4 },
            { valor: 'agudo', rotulo: 'Lúpus cutâneo agudo', pontos: 6 },
        ] },
        { id: 'serosa', rotulo: 'Serosite (marque o mais alto presente)', tipo: 'escolha', padrao: 'nenhum', dica: 'Derrame: pleural ou pericárdico em imagem. Pericardite aguda: 2 ou mais entre dor pericárdica típica, atrito, ECG com supradesnivelamento de ST difuso ou infradesnivelamento de PR novos, derrame pericárdico novo ou piorado.', opcoes: [
            NENHUM,
            { valor: 'derrame', rotulo: 'Derrame pleural ou pericárdico', pontos: 5 },
            { valor: 'pericardite', rotulo: 'Pericardite aguda', pontos: 6 },
        ] },
        { id: 'articular', rotulo: 'Musculoesquelético: sinovite (inchaço ou derrame) em 2 ou mais articulações, ou dor à palpação em 2 ou mais articulações com rigidez matinal de pelo menos 30 minutos', tipo: 'sim_nao', pontos: 6 },
        { id: 'renal', rotulo: 'Renal (marque o mais alto presente)', tipo: 'escolha', padrao: 'nenhum', dica: 'Proteinúria acima de 0,5 g em 24 horas (ou relação proteína/creatinina equivalente). Nefrite lúpica por biópsia, classificação ISN/RPS 2003.', opcoes: [
            NENHUM,
            { valor: 'proteinuria', rotulo: 'Proteinúria acima de 0,5 g/24 h', pontos: 4 },
            { valor: 'classe25', rotulo: 'Nefrite lúpica classe II ou V', pontos: 8 },
            { valor: 'classe34', rotulo: 'Nefrite lúpica classe III ou IV', pontos: 10 },
        ] },
        { id: 'antifosfolipide', rotulo: 'Anticorpos antifosfolípide positivos (anticardiolipina em título médio ou alto, anti-beta-2 glicoproteína I ou anticoagulante lúpico)', tipo: 'sim_nao', pontos: 2 },
        { id: 'complemento', rotulo: 'Complemento (marque o mais alto presente)', tipo: 'escolha', padrao: 'nenhum', opcoes: [
            NENHUM,
            { valor: 'um', rotulo: 'C3 baixo ou C4 baixo', pontos: 3 },
            { valor: 'dois', rotulo: 'C3 baixo e C4 baixo', pontos: 4 },
        ] },
        { id: 'especificos', rotulo: 'Anticorpo específico de LES: anti-dsDNA (método com especificidade de pelo menos 90%) ou anti-Sm', tipo: 'sim_nao', pontos: 6 },
    ],
    pontuacaoMaxima: 51,
    desvios: [
        { quando: (v) => !v.ana, ocultarTotal: true, faixa: { rotulo: 'Critério de entrada não atendido (FAN)', interpretacao: 'Sem FAN positivo (1:80 ou mais) ao menos uma vez, os critérios não se aplicam.' } },
        { quando: (v, pts, total) => total >= 10 && CLINICOS.every(id => !pts[id]), faixa: { rotulo: 'Pontuação de 10 ou mais, mas sem critério clínico', interpretacao: 'A classificação exige pelo menos 1 critério clínico além dos 10 pontos (a conferir contra o artigo original).' } },
    ],
    faixas: [
        { de: 0, rotulo: 'Não classificado como LES (abaixo de 10)', interpretacao: 'Pontuação abaixo de 10: não atinge o corte de classificação como LES.' },
        { de: 10, rotulo: 'Classificado como LES (10 ou mais)', interpretacao: 'Pontuação de 10 ou mais, com FAN positivo e pelo menos 1 critério clínico: atinge o corte de classificação como LES.' },
    ],
    notas: ['Exigência de pelo menos 1 critério clínico além dos 10 pontos: confirmar no texto do artigo (a extração automática da fonte não mostrou essa frase, mas ela consta no resumo oficial dos critérios).'],
    cid10Sugeridos: ['M32'],
    fontes: [
        { citacao: 'Aringer M et al. 2019 European League Against Rheumatism/American College of Rheumatology classification criteria for systemic lupus erythematosus. Arthritis Rheumatol 2019;71(9):1400-1412 (também Ann Rheum Dis 2019;78(9):1151-1159).', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=2019+European+League+Against+Rheumatism+American+College+of+Rheumatology+classification+criteria+for+systemic+lupus+erythematosus' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios publicados nos artigos originais; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { febre: true }, faixa: 'Critério de entrada não atendido (FAN)' },
        { valores: { ana: true }, total: 0, faixa: 'Não classificado como LES (abaixo de 10)' },
        { valores: { ana: true, mucocutaneo: 'agudo', especificos: true }, total: 12, faixa: 'Classificado como LES (10 ou mais)' },
        { valores: { ana: true, mucocutaneo: 'agudo', oral: true, alopecia: true }, total: 6, faixa: 'Não classificado como LES (abaixo de 10)' },
        { valores: { ana: true, renal: 'classe34' }, total: 10, faixa: 'Classificado como LES (10 ou mais)' },
        { valores: { ana: true, especificos: true, complemento: 'dois' }, total: 10, faixa: 'Pontuação de 10 ou mais, mas sem critério clínico' },
        { valores: { ana: true, febre: true, hematologico: 'plaquetopenia', neuro: 'convulsao', mucocutaneo: 'agudo', serosa: 'pericardite', articular: true, renal: 'classe34', antifosfolipide: true, complemento: 'dois', especificos: true }, total: 51, faixa: 'Classificado como LES (10 ou mais)' },
    ],
};
