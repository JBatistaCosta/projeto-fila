// Fontes das referências internas (data/referenciasLab.js). Cada linha da tabela aponta para uma fonte por `fonteId`.
// Regra: só entra valor que foi LIDO numa fonte aberta; o que a fonte não permitiu abrir fica documentado como lacuna
// (docs/resultados-referencias-internas.md). Tudo "a conferir" até o João revisar.
export const FONTES_REFERENCIA = {
    'rosenfeld-2019': {
        titulo: 'Valores de referência para exames laboratoriais de hemograma na população adulta brasileira, Pesquisa Nacional de Saúde',
        citacao: 'Rosenfeld LG, Malta DC, Szwarcwald CL, et al. Rev Bras Epidemiol. 2019;22(Supl 2):E190003.SUPL.2.',
        doi: '10.1590/1980-549720190003.supl.2',
        url: 'https://scielo.br/j/rbepid/a/79JFJqJnBqcpgFL4CHVGdxS/?lang=en',
        populacao: 'PNS 2014-2015, 8.952 adultos (18 anos ou mais); sem doenças prévias; por sexo e idade (18-59 e 60 ou mais)',
        metodo: 'média ± 1,96 desvio-padrão (não são percentis); valores atípicos removidos',
        observacao: 'Nacional e populacional, mas a coleta e o equipamento não são os do seu laboratório. Limite inferior de zero nos eosinófilos e basófilos veio da fórmula (média - 1,96 DP < 0).',
        leitura: 'Tabelas lidas em 2026-12-13 por leitura automática da página da SciELO (a versão em PDF bloqueou o acesso e não foi contornada). Conferir cada número com as Tabelas 3 e 4 do artigo.',
    },
};
