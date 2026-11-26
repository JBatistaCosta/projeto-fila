// Colesterol não-HDL e VLDL calculados. Texto próprio. Status: a conferir.
export default {
    id: 'nao-hdl',
    nome: 'Colesterol não-HDL',
    tipo: 'formula',
    especialidades: ['cardiologia', 'endocrinologia', 'clinica_medica'],
    finalidade: 'Calcular o colesterol não-HDL (colesterol total − HDL), que reúne todas as lipoproteínas aterogênicas e não depende de jejum nem de fórmula de LDL.',
    populacao: 'Adultos com colesterol total e HDL em mg/dL.',
    naoUsarSe: ['As faixas são de referência populacional; metas de tratamento dependem do risco cardiovascular.'],
    campos: [
        { id: 'ct', rotulo: 'Colesterol total', tipo: 'numero', unidade: 'mg/dL', min: 50, max: 1000, passo: 1 },
        { id: 'hdl', rotulo: 'HDL-colesterol', tipo: 'numero', unidade: 'mg/dL', min: 5, max: 200, passo: 1 },
    ],
    calcular: (v) => Number(v.ct) - Number(v.hdl),
    casasDecimais: 0,
    unidadeResultado: 'mg/dL',
    faixas: [
        { de: 220, rotulo: 'Muito alto (220 ou mais)', interpretacao: 'Não-HDL de 220 mg/dL ou mais.' },
        { de: 190, rotulo: 'Alto (190 a 219)', interpretacao: 'Não-HDL de 190 a 219 mg/dL.' },
        { de: 160, rotulo: 'Limítrofe (160 a 189)', interpretacao: 'Não-HDL de 160 a 189 mg/dL.' },
        { de: 130, rotulo: 'Desejável (130 a 159)', interpretacao: 'Não-HDL de 130 a 159 mg/dL.' },
        { de: 0, rotulo: 'Ótimo (abaixo de 130)', interpretacao: 'Não-HDL abaixo de 130 mg/dL.' },
    ],
    notas: ['As faixas equivalem às do LDL acrescidas de 30 mg/dL (NCEP ATP III), a conferir. O VLDL estimado é TG/5 (mg/dL, TG abaixo de 400).'],
    cid10Sugeridos: ['E78'],
    fontes: [
        { citacao: 'Expert Panel on Detection, Evaluation, and Treatment of High Blood Cholesterol in Adults (ATP III). JAMA 2001;285(19):2486-2497.', link: 'https://doi.org/10.1001/jama.285.19.2486' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Cálculo de domínio comum; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { ct: '200', hdl: '50' }, valor: 150, faixa: 'Desejável (130 a 159)' },
        { valores: { ct: '160', hdl: '60' }, valor: 100, faixa: 'Ótimo (abaixo de 130)' },
        { valores: { ct: '280', hdl: '40' }, valor: 240, faixa: 'Muito alto (220 ou mais)' },
    ],
};
