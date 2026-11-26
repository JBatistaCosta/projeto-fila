// LDL-colesterol calculado pela fórmula de Friedewald. Texto próprio. Status: a conferir.
export default {
    id: 'ldl-friedewald',
    nome: 'LDL-colesterol calculado (Friedewald)',
    tipo: 'formula',
    especialidades: ['cardiologia', 'endocrinologia', 'clinica_medica'],
    finalidade: 'Estimar o LDL-colesterol a partir do colesterol total, HDL e triglicerídeos (LDL = CT − HDL − TG/5, em mg/dL).',
    populacao: 'Adultos com perfil lipídico em mg/dL.',
    naoUsarSe: [
        'Não usar com triglicerídeos de 400 mg/dL ou mais: a fórmula perde a validade (pedir LDL direto ou usar outra fórmula).',
        'Subestima o LDL quando os triglicerídeos são altos e quando o LDL é muito baixo.',
        'Não vale na presença de quilomícrons nem na disbetalipoproteinemia.',
    ],
    campos: [
        { id: 'ct', rotulo: 'Colesterol total', tipo: 'numero', unidade: 'mg/dL', min: 50, max: 1000, passo: 1 },
        { id: 'hdl', rotulo: 'HDL-colesterol', tipo: 'numero', unidade: 'mg/dL', min: 5, max: 200, passo: 1 },
        { id: 'tg', rotulo: 'Triglicerídeos', tipo: 'numero', unidade: 'mg/dL', min: 10, max: 5000, passo: 1 },
    ],
    avisosPopulacao: [
        { quando: (v) => Number(v.tg) >= 400, texto: 'Triglicerídeos de 400 mg/dL ou mais: a fórmula de Friedewald não é válida. Considere LDL direto ou outra fórmula.' },
    ],
    calcular: (v) => Number(v.ct) - Number(v.hdl) - Number(v.tg) / 5,
    casasDecimais: 0,
    unidadeResultado: 'mg/dL',
    faixas: [
        { de: 190, rotulo: 'Muito alto (190 ou mais)', interpretacao: 'LDL de 190 mg/dL ou mais. Faixa de referência populacional; a meta individual depende do risco cardiovascular.' },
        { de: 160, rotulo: 'Alto (160 a 189)', interpretacao: 'LDL de 160 a 189 mg/dL. Faixa de referência populacional; a meta depende do risco cardiovascular.' },
        { de: 130, rotulo: 'Limítrofe (130 a 159)', interpretacao: 'LDL de 130 a 159 mg/dL. Faixa de referência populacional; a meta depende do risco cardiovascular.' },
        { de: 100, rotulo: 'Desejável (100 a 129)', interpretacao: 'LDL de 100 a 129 mg/dL. Faixa de referência populacional; a meta depende do risco cardiovascular.' },
        { de: -1000, rotulo: 'Ótimo (abaixo de 100)', interpretacao: 'LDL abaixo de 100 mg/dL. Faixa de referência populacional; em pessoas de alto risco, as metas podem ser menores.' },
    ],
    notas: ['As faixas são as de referência populacional (NCEP ATP III, adotadas por diretrizes brasileiras). Metas de tratamento dependem do risco cardiovascular e não são calculadas aqui.'],
    cid10Sugeridos: ['E78'],
    fontes: [
        { citacao: 'Friedewald WT, Levy RI, Fredrickson DS. Estimation of the concentration of low-density lipoprotein cholesterol in plasma, without use of the preparative ultracentrifuge. Clin Chem 1972;18(6):499-502.', link: 'https://doi.org/10.1093/clinchem/18.6.499' },
        { citacao: 'Expert Panel on Detection, Evaluation, and Treatment of High Blood Cholesterol in Adults (ATP III). JAMA 2001;285(19):2486-2497.', link: 'https://doi.org/10.1001/jama.285.19.2486' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Fórmula publicada de domínio comum; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { ct: '200', hdl: '50', tg: '150' }, valor: 120, faixa: 'Desejável (100 a 129)' },
        { valores: { ct: '180', hdl: '60', tg: '100' }, valor: 100, faixa: 'Desejável (100 a 129)' },
        { valores: { ct: '170', hdl: '60', tg: '100' }, valor: 90, faixa: 'Ótimo (abaixo de 100)' },
        { valores: { ct: '250', hdl: '40', tg: '200' }, valor: 170, faixa: 'Alto (160 a 189)' },
        { valores: { ct: '300', hdl: '40', tg: '450' }, valor: 170, faixa: 'Alto (160 a 189)', avisos: 1 },
    ],
};
