// Estimativa indireta de peso pela altura do joelho e circunferência do braço (Chumlea, Ross). Texto próprio. Status: a conferir.
export default {
    id: 'chumlea-peso',
    nome: 'Peso estimado pela altura do joelho e circunferência do braço (Chumlea)',
    tipo: 'formula',
    especialidades: ['clinica_medica', 'endocrinologia'],
    finalidade: 'Estimar o peso de quem não pode ser pesado (acamado) a partir da altura do joelho e da circunferência do braço.',
    populacao: 'Adultos e idosos que não conseguem ser pesados. Os coeficientes publicados são para homens e mulheres brancos.',
    naoUsarSe: [
        'É estimativa: pode errar vários quilos. Não usar para dosar medicamento que exija peso medido quando houver como pesar.',
        'Os coeficientes são os de adultos brancos; para outras populações o erro pode ser maior (existem equações específicas).',
        'Circunferência do braço medida no ponto médio entre o acrômio e o olécrano, no braço não dominante.',
    ],
    campos: [
        { id: 'sexo', rotulo: 'Sexo', tipo: 'escolha', doPaciente: 'sexo', opcoes: [{ valor: 'M', rotulo: 'Masculino', pontos: 0 }, { valor: 'F', rotulo: 'Feminino', pontos: 0 }] },
        { id: 'aj', rotulo: 'Altura do joelho', tipo: 'numero', unidade: 'cm', min: 20, max: 80, passo: 0.1 },
        { id: 'cb', rotulo: 'Circunferência do braço', tipo: 'numero', unidade: 'cm', min: 10, max: 70, passo: 0.1 },
    ],
    calcular: (v) => (v.sexo === 'F'
        ? 1.01 * Number(v.aj) + 2.81 * Number(v.cb) - 66.04
        : 1.19 * Number(v.aj) + 3.21 * Number(v.cb) - 86.82),
    casasDecimais: 1,
    unidadeResultado: 'kg',
    faixas: [
        { de: -1000, rotulo: 'Peso estimado', interpretacao: 'Valor estimado, não medido. Anote no prontuário que o peso é estimado (Chumlea).' },
    ],
    notas: [
        'Precisão (equação Ross/Chumlea em Melo 2014, 142 adultos hospitalizados brasileiros): superestimou o peso em média 4,5 kg nos homens e 3,3 kg nas mulheres; o erro individual pode ser maior.',
        'Homens: 1,19 × altura do joelho + 3,21 × circunferência do braço − 86,82. Mulheres: 1,01 × altura do joelho + 2,81 × circunferência do braço − 66,04. Peso em kg.',
        'Esses coeficientes são os de adultos brancos (conferidos em literatura aberta); a faixa etária e a população de derivação precisam ser conferidas no artigo original. Resultado muito baixo ou negativo indica medida errada.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Chumlea WC, Roche AF, Mukherjee D. Nutritional assessment of the elderly through anthropometry. Columbus, OH: Ross Laboratories; 1984/1987.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Prediction+of+body+weight+for+the+nonambulatory+elderly+from+anthropometry+Chumlea' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Equação publicada de domínio comum; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { sexo: 'M', aj: '50', cb: '28' }, valor: 62.6, faixa: 'Peso estimado' },
        { valores: { sexo: 'F', aj: '48', cb: '26' }, valor: 55.5, faixa: 'Peso estimado' },
    ],
};
