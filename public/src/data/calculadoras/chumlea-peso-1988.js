// Peso estimado por panturrilha, joelho, braço e dobra subescapular (Chumlea 1988). Texto próprio. Status: a conferir.
export default {
    id: 'chumlea-peso-1988',
    nome: 'Peso estimado com dobra subescapular (Chumlea 1988)',
    tipo: 'formula',
    especialidades: ['clinica_medica', 'endocrinologia'],
    finalidade: 'Estimar o peso de idoso acamado usando circunferência da panturrilha, altura do joelho, circunferência do braço e dobra cutânea subescapular.',
    populacao: 'Idosos que não podem ser pesados (derivação em adultos mais velhos).',
    naoUsarSe: [
        'É estimativa; no estudo brasileiro de comparação (adultos hospitalizados) subestimou o peso em parte dos grupos.',
        'Exige adipômetro e técnica padronizada para a dobra subescapular.',
    ],
    campos: [
        { id: 'sexo', rotulo: 'Sexo', tipo: 'escolha', doPaciente: 'sexo', opcoes: [{ valor: 'M', rotulo: 'Masculino', pontos: 0 }, { valor: 'F', rotulo: 'Feminino', pontos: 0 }] },
        { id: 'cp', rotulo: 'Circunferência da panturrilha', tipo: 'numero', unidade: 'cm', min: 15, max: 70, passo: 0.1 },
        { id: 'aj', rotulo: 'Altura do joelho', tipo: 'numero', unidade: 'cm', min: 20, max: 80, passo: 0.1 },
        { id: 'cb', rotulo: 'Circunferência do braço', tipo: 'numero', unidade: 'cm', min: 10, max: 70, passo: 0.1 },
        { id: 'dcse', rotulo: 'Dobra cutânea subescapular', tipo: 'numero', unidade: 'mm', min: 2, max: 60, passo: 0.1 },
    ],
    calcular: (v) => (v.sexo === 'F'
        ? 1.27 * Number(v.cp) + 0.87 * Number(v.aj) + 0.98 * Number(v.cb) + 0.4 * Number(v.dcse) - 62.35
        : 0.98 * Number(v.cp) + 1.16 * Number(v.aj) + 1.73 * Number(v.cb) + 0.37 * Number(v.dcse) - 81.69),
    casasDecimais: 1,
    unidadeResultado: 'kg',
    faixas: [
        { de: -1000, rotulo: 'Peso estimado', interpretacao: 'Valor estimado, não medido. Anote no prontuário que o peso é estimado (Chumlea 1988).' },
    ],
    notas: [
        'Precisão (Melo 2014, 142 adultos hospitalizados): diferença média em relação ao peso real de +4,4 kg nos homens (superestimou) e −2,1 kg nas mulheres (subestimou); o erro individual pode ser maior.',
        'Mulheres: 1,27 × panturrilha + 0,87 × altura do joelho + 0,98 × braço + 0,4 × dobra subescapular − 62,35. Homens: 0,98 × panturrilha + 1,16 × altura do joelho + 1,73 × braço + 0,37 × dobra subescapular − 81,69.',
        'Coeficientes conferidos no quadro de fórmulas de um artigo brasileiro de comparação (fonte secundária); conferir no artigo original de Chumlea.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Chumlea WC, Guo SS, Steinbaugh ML. Prediction of body weight for the nonambulatory elderly from anthropometry. J Am Diet Assoc. 1988;88(5):564-8.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Prediction+of+body+weight+for+the+nonambulatory+elderly+from+anthropometry+Chumlea+1988' },
        { citacao: 'Melo et al. Análise comparativa de fórmulas de estimativa de peso e altura em adultos hospitalizados (n = 142). Rev Bras Cineantropom Desempenho Hum. 2014 (quadro de fórmulas).', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Melo+estimativa+peso+altura+adultos+hospitalizados+Rev+Bras+Cineantropom+Desempenho+Hum+2014' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Equação publicada; textos próprios.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'coeficientes', rotulo: 'Coeficientes', descricao: 'Fonte secundária (Melo 2014); conferir no artigo original.' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { sexo: 'M', cp: '35', aj: '50', cb: '28', dcse: '15' }, valor: 64.6, faixa: 'Peso estimado' },
        { valores: { sexo: 'F', cp: '33', aj: '48', cb: '26', dcse: '18' }, valor: 54.0, faixa: 'Peso estimado' },
    ],
};
