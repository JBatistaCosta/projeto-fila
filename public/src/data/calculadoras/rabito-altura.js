// Altura estimada em pacientes acamados (Rabito 2006). Texto próprio. Status: a conferir.
export default {
    id: 'rabito-altura',
    nome: 'Altura estimada em paciente acamado (Rabito 2006)',
    tipo: 'formula',
    especialidades: ['clinica_medica', 'endocrinologia'],
    finalidade: 'Estimar a altura de paciente hospitalizado que não consegue ficar em pé, por comprimento do braço, semi-envergadura, idade e sexo.',
    populacao: 'Adultos hospitalizados brasileiros (derivação com 368 pacientes). Sugerida pelos autores para pacientes acamados.',
    naoUsarSe: [
        'É estimativa (erro médio de cerca de 2% no estudo).',
        'Deformidade de coluna ou de membros superiores, amputação ou contratura podem invalidar as medidas.',
    ],
    campos: [
        { id: 'sexo', rotulo: 'Sexo', tipo: 'escolha', doPaciente: 'sexo', opcoes: [{ valor: 'M', rotulo: 'Masculino', pontos: 0 }, { valor: 'F', rotulo: 'Feminino', pontos: 0 }] },
        { id: 'idade', rotulo: 'Idade', tipo: 'numero', unidade: 'anos', min: 18, max: 110, passo: 1 },
        { id: 'cbr', rotulo: 'Comprimento do braço', tipo: 'numero', unidade: 'cm', min: 15, max: 60, passo: 0.1 },
        { id: 'se', rotulo: 'Semi-envergadura', tipo: 'numero', unidade: 'cm', min: 50, max: 120, passo: 0.1 },
    ],
    calcular: (v) => 58.6940 - 2.9740 * (v.sexo === 'F' ? 2 : 1) - 0.0736 * Number(v.idade) + 0.4958 * Number(v.cbr) + 1.1320 * Number(v.se),
    casasDecimais: 1,
    unidadeResultado: 'cm',
    faixas: [
        { de: 0, rotulo: 'Altura estimada', interpretacao: 'Valor estimado, não medido. Anote no prontuário que a altura é estimada (Rabito).' },
    ],
    notas: [
        'Precisão: no estudo original, erro médio de 2,1% da altura, r = 0,88 e média estimada semelhante à real (p = 0,89). Em outro estudo (Melo 2014, 142 adultos hospitalizados) a equação superestimou a altura em média cerca de 3 cm nos homens e 2 cm nas mulheres.',
        'Altura (cm) = 58,6940 − 2,9740 × sexo − 0,0736 × idade + 0,4958 × comprimento do braço + 1,1320 × semi-envergadura (sexo: masculino = 1, feminino = 2). r = 0,88.',
        'Semi-envergadura: da fúrcula esternal à ponta do dedo médio, braço estendido.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Rabito EI, Vannucchi GB, Suen VMM, Neto LLC, Marchini JS. Weight and height prediction of immobilized patients. Rev Nutr. 2006;19(6):655-61.', link: 'https://search.bvsalud.org/gim/resource/pt/lil-442904' },
        { citacao: 'Melo et al. Análise comparativa de fórmulas de estimativa de peso e altura em adultos hospitalizados (n = 142). Rev Bras Cineantropom Desempenho Hum. 2014 (quadro de fórmulas).', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Melo+estimativa+peso+altura+adultos+hospitalizados+Rev+Bras+Cineantropom+Desempenho+Hum+2014' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Equação publicada; textos próprios.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'coeficientes', rotulo: 'Coeficientes', descricao: 'Vieram de resumo colado; conferir no artigo (Rabito 2006).' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { sexo: 'M', idade: '60', cbr: '30', se: '85' }, valor: 162.4, faixa: 'Altura estimada' },
        { valores: { sexo: 'F', idade: '70', cbr: '28', se: '78' }, valor: 149.8, faixa: 'Altura estimada' },
    ],
};
