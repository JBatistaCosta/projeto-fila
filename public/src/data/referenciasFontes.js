// Fontes das referências internas (data/referenciasLab.js). Cada linha da tabela aponta para uma fonte por `fonteId`.
// Regra: só entra valor que foi LIDO numa fonte aberta; o que a fonte não permitiu abrir fica documentado como lacuna
// (docs/resultados-referencias-internas.md). Tudo "a conferir" até o João revisar.
export const FONTES_REFERENCIA = {
    'rosenfeld-2019': {
        curta: 'Rosenfeld et al., 2019 (PNS, hemograma)',
        titulo: 'Valores de referência para exames laboratoriais de hemograma na população adulta brasileira, Pesquisa Nacional de Saúde',
        citacao: 'Rosenfeld LG, Malta DC, Szwarcwald CL, et al. Rev Bras Epidemiol. 2019;22(Supl 2):E190003.SUPL.2.',
        doi: '10.1590/1980-549720190003.supl.2',
        url: 'https://scielo.br/j/rbepid/a/79JFJqJnBqcpgFL4CHVGdxS/?lang=en',
        populacao: 'PNS 2014-2015, 8.952 adultos (18 anos ou mais); sem doenças prévias; por sexo e idade (18-59 e 60 ou mais)',
        metodo: 'média ± 1,96 desvio-padrão (não são percentis); valores atípicos removidos',
        observacao: 'Nacional e populacional, mas a coleta e o equipamento não são os do seu laboratório. Limite inferior de zero nos eosinófilos e basófilos veio da fórmula (média - 1,96 DP < 0).',
        leitura: 'Tabelas lidas em 2026-12-13 por leitura automática da página da SciELO (a versão em PDF bloqueou o acesso e não foi contornada). Conferir cada número com as Tabelas 3 e 4 do artigo.',
    },
    'szwarcwald-2019': {
        curta: 'Szwarcwald et al., 2019 (PNS, creatinina)',
        titulo: 'Valores de referência para exames laboratoriais de colesterol, hemoglobina glicosilada e creatinina da população adulta brasileira',
        citacao: 'Szwarcwald CL, Malta DC, Pereira CA, Figueiredo AW, Almeida WS, Machado IE, Bacal NS, Silva AG, Silva Júnior JB, Rosenfeld LG. Rev Bras Epidemiol. 2019;22(Supl 2).',
        doi: '10.1590/1980-549720190002.supl.2',
        url: 'https://www.scielo.br/j/rbepid/a/5RWwMfBG49PCWdNyWsHGRQs/?lang=en',
        populacao: 'PNS 2014-2015, adultos de 18 anos ou mais; para creatinina, excluídos insuficiência renal referida e TFG estimada abaixo de 60; por sexo e idade (18-59 e 60 ou mais)',
        metodo: 'média ± 1,96 desvio-padrão; creatinina pelo método de Jaffé sem desproteinização (não rastreável a IDMS), com uma casa decimal',
        observacao: 'Limites arredondados em 0,1 mg/dL pela própria fonte. A creatinina por Jaffé difere da enzimática usada em muitos laboratórios: a referência do laboratório é preferida. Os valores de colesterol, HDL, LDL e HbA1c do mesmo artigo foram lidos mas NÃO entram na tabela (faixa populacional não é meta clínica).',
        leitura: 'Tabelas 1 a 3 lidas em 2026-12-13 por leitura automática da página da SciELO. Conferir com o artigo.',
    },
    'kdigo-2024': {
        curta: 'KDIGO 2024 (Tabela 3)',
        titulo: 'KDIGO 2024 Clinical Practice Guideline for the Evaluation and Management of Chronic Kidney Disease',
        citacao: 'KDIGO CKD Work Group. Kidney Int. 2024;105(4S):S117-S314. Tabela 3 (categorias de albuminúria), p. S137.',
        doi: '10.1016/j.kint.2023.10.018',
        url: 'https://kdigo.org/wp-content/uploads/2024/03/KDIGO-2024-CKD-Guideline.pdf',
        populacao: 'adultos com doença renal crônica ou em risco; categorias A1 a A3',
        metodo: 'limite de decisão de diretriz (não é intervalo de referência populacional): A1 abaixo de 30 mg/g de relação albumina/creatinina',
        observacao: 'Texto do PDF oficial lido (pdftotext). Categoria A2: 30-300 mg/g; A3: acima de 300 mg/g. Albuminúria isolada não define doença renal sem confirmação em 3 meses.',
        leitura: 'Lido direto do PDF oficial do KDIGO em 2026-12-13.',
    },
};
