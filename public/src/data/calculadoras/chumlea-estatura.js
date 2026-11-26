// Estimativa indireta de estatura pela altura do joelho (Chumlea). Texto próprio. Status: a conferir.
export default {
    id: 'chumlea-estatura',
    nome: 'Estatura estimada pela altura do joelho (Chumlea)',
    tipo: 'formula',
    especialidades: ['clinica_medica', 'endocrinologia'],
    finalidade: 'Estimar a estatura de quem não consegue ficar em pé (acamado, idoso com deformidade de coluna) a partir da altura do joelho e da idade.',
    populacao: 'Idosos (equações derivadas em pessoas de 60 a 90 anos).',
    naoUsarSe: [
        'É estimativa: tem erro, principalmente em quem tem deformidade de membro inferior, amputação ou edema no joelho.',
        'Fora da idade de derivação (menos de 60 anos), o erro pode ser maior.',
        'Medir a altura do joelho com o paciente sentado ou deitado, joelho e tornozelo a 90°, do calcanhar ao topo da coxa, com paquímetro ou régua apropriada.',
    ],
    campos: [
        { id: 'sexo', rotulo: 'Sexo', tipo: 'escolha', doPaciente: 'sexo', opcoes: [{ valor: 'M', rotulo: 'Masculino', pontos: 0 }, { valor: 'F', rotulo: 'Feminino', pontos: 0 }] },
        { id: 'idade', rotulo: 'Idade', tipo: 'numero', unidade: 'anos', min: 0, max: 120, passo: 1, doPaciente: 'idade' },
        { id: 'aj', rotulo: 'Altura do joelho', tipo: 'numero', unidade: 'cm', min: 20, max: 80, passo: 0.1 },
    ],
    avisosPopulacao: [
        { quando: (v) => Number(v.idade) < 60, texto: 'Idade abaixo de 60 anos: a equação foi derivada em idosos e o erro pode ser maior.' },
    ],
    calcular: (v) => (v.sexo === 'F'
        ? 84.88 - 0.24 * Number(v.idade) + 1.83 * Number(v.aj)
        : 64.19 - 0.04 * Number(v.idade) + 2.02 * Number(v.aj)),
    casasDecimais: 1,
    unidadeResultado: 'cm',
    faixas: [
        { de: 0, rotulo: 'Estatura estimada', interpretacao: 'Valor estimado, não medido. Anote no prontuário que a estatura é estimada (altura do joelho, Chumlea).' },
    ],
    notas: [
        'Homens: 64,19 − (0,04 × idade) + (2,02 × altura do joelho). Mulheres: 84,88 − (0,24 × idade) + (1,83 × altura do joelho). Estatura em cm.',
        'Os coeficientes masculinos foram conferidos em literatura aberta; os femininos e a faixa etária de derivação precisam ser conferidos no artigo original.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Chumlea WC, Roche AF, Steinbaugh ML. Estimating stature from knee height for persons 60 to 90 years of age. J Am Geriatr Soc 1985;33(2):116-120.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Estimating+stature+from+knee+height+for+persons+60+to+90+years+of+age+Chumlea' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Equação publicada de domínio comum; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { sexo: 'M', idade: '70', aj: '50' }, valor: 162.4, faixa: 'Estatura estimada' },
        { valores: { sexo: 'F', idade: '70', aj: '48' }, valor: 155.9, faixa: 'Estatura estimada' },
        { valores: { sexo: 'F', idade: '50', aj: '48' }, valor: 160.7, avisos: 1 },
    ],
};
