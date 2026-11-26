// HOMA-beta (função da célula beta, modelo de homeostase). Texto próprio. Status: a conferir.
export default {
    id: 'homa-beta',
    nome: 'HOMA-beta (função da célula beta)',
    tipo: 'formula',
    especialidades: ['endocrinologia', 'clinica_medica'],
    finalidade: 'Estimar a função da célula beta pancreática por glicemia e insulina de jejum: HOMA-beta (%) = 360 × insulina (µU/mL) / (glicose (mg/dL) − 63).',
    populacao: 'Adultos em jejum de 8 a 12 horas, sem uso de insulina.',
    naoUsarSe: [
        'Só vale com glicemia de jejum acima de 63 mg/dL (abaixo disso a fórmula não se aplica).',
        'Não usar em quem usa insulina exógena.',
        'Os valores de referência dependem da população e do método da insulina; o 100% é a referência de jovens magros normais no modelo original.',
    ],
    campos: [
        { id: 'glicose', rotulo: 'Glicemia de jejum', tipo: 'numero', unidade: 'mg/dL', min: 64, max: 700, passo: 1, dica: 'Só vale acima de 63 mg/dL.' },
        { id: 'insulina', rotulo: 'Insulina de jejum', tipo: 'numero', unidade: 'µU/mL', min: 0.5, max: 500, passo: 0.1 },
    ],
    calcular: (v) => (360 * Number(v.insulina)) / (Number(v.glicose) - 63),
    casasDecimais: 0,
    unidadeResultado: '%',
    faixas: [
        { de: 100, rotulo: 'Igual ou acima de 100%', interpretacao: 'Acima da referência do modelo original (100% = jovem normal). Valores altos podem refletir compensação por resistência à insulina; interpretar junto do HOMA-IR.' },
        { de: 0, rotulo: 'Abaixo de 100%', interpretacao: 'Abaixo da referência do modelo original (100%). Valores baixos sugerem menor função da célula beta; não há corte universal.' },
    ],
    notas: ['Interpretar sempre junto do HOMA-IR e do quadro clínico.'],
    cid10Sugeridos: ['E11'],
    fontes: [
        { citacao: 'Matthews DR et al. Homeostasis model assessment: insulin resistance and beta-cell function from fasting plasma glucose and insulin concentrations in man. Diabetologia 1985;28(7):412-419.', link: 'https://doi.org/10.1007/BF00280883' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Fórmula publicada de domínio comum; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { glicose: '90', insulina: '10' }, valor: 133, faixa: 'Igual ou acima de 100%' },
        { valores: { glicose: '120', insulina: '5' }, valor: 32, faixa: 'Abaixo de 100%' },
        { valores: { glicose: '73', insulina: '10' }, valor: 360, faixa: 'Igual ou acima de 100%' },
    ],
};
