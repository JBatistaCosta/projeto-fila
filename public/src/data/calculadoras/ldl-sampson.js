// LDL-colesterol calculado pela equação de Sampson (NIH). Texto próprio. Status: a conferir.
export default {
    id: 'ldl-sampson',
    nome: 'LDL-colesterol calculado (Sampson / NIH)',
    tipo: 'formula',
    especialidades: ['cardiologia', 'endocrinologia', 'clinica_medica'],
    finalidade: 'Estimar o LDL-colesterol, inclusive com triglicerídeos mais altos, pela equação de Sampson (NIH 2020), em mg/dL.',
    populacao: 'Adultos com perfil lipídico em mg/dL.',
    naoUsarSe: [
        'Validada para triglicerídeos até 800 mg/dL; acima disso, usar LDL direto.',
        'Não vale na disbetalipoproteinemia nem na presença de quilomícrons.',
    ],
    campos: [
        { id: 'ct', rotulo: 'Colesterol total', tipo: 'numero', unidade: 'mg/dL', min: 50, max: 1000, passo: 1 },
        { id: 'hdl', rotulo: 'HDL-colesterol', tipo: 'numero', unidade: 'mg/dL', min: 5, max: 200, passo: 1 },
        { id: 'tg', rotulo: 'Triglicerídeos', tipo: 'numero', unidade: 'mg/dL', min: 10, max: 5000, passo: 1 },
    ],
    avisosPopulacao: [
        { quando: (v) => Number(v.tg) > 800, texto: 'Triglicerídeos acima de 800 mg/dL: a equação não foi validada. Considere LDL direto.' },
    ],
    calcular: (v) => {
        const ct = Number(v.ct), hdl = Number(v.hdl), tg = Number(v.tg);
        const naoHdl = ct - hdl;
        return ct / 0.948 - hdl / 0.971 - (tg / 8.56 + (tg * naoHdl) / 2140 - (tg * tg) / 16100) - 9.44;
    },
    casasDecimais: 0,
    unidadeResultado: 'mg/dL',
    faixas: [
        { de: 190, rotulo: 'Muito alto (190 ou mais)', interpretacao: 'LDL de 190 mg/dL ou mais. Faixa de referência populacional; a meta individual depende do risco cardiovascular.' },
        { de: 160, rotulo: 'Alto (160 a 189)', interpretacao: 'LDL de 160 a 189 mg/dL. Faixa de referência populacional; a meta depende do risco cardiovascular.' },
        { de: 130, rotulo: 'Limítrofe (130 a 159)', interpretacao: 'LDL de 130 a 159 mg/dL. Faixa de referência populacional; a meta depende do risco cardiovascular.' },
        { de: 100, rotulo: 'Desejável (100 a 129)', interpretacao: 'LDL de 100 a 129 mg/dL. Faixa de referência populacional; a meta depende do risco cardiovascular.' },
        { de: -1000, rotulo: 'Ótimo (abaixo de 100)', interpretacao: 'LDL abaixo de 100 mg/dL. Faixa de referência populacional; em pessoas de alto risco, as metas podem ser menores.' },
    ],
    notas: ['Equação: LDL = CT/0,948 − HDL/0,971 − (TG/8,56 + TG × não-HDL/2140 − TG²/16100) − 9,44. Conferir os coeficientes no artigo original.'],
    cid10Sugeridos: ['E78'],
    fontes: [
        { citacao: 'Sampson M et al. A new equation for calculation of low-density lipoprotein cholesterol in patients with normolipidemia and/or hypertriglyceridemia. JAMA Cardiol 2020;5(5):540-548.', link: 'https://doi.org/10.1001/jamacardio.2020.0013' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Equação publicada; textos próprios.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'coeficientes', rotulo: 'Coeficientes da equação de Sampson', descricao: 'Conferidos de memória; comparar com o artigo original (Sampson 2020).' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { ct: '200', hdl: '50', tg: '150' }, valor: 123, faixa: 'Desejável (100 a 129)' },
        { valores: { ct: '170', hdl: '60', tg: '100' }, valor: 92, faixa: 'Ótimo (abaixo de 100)' },
        { valores: { ct: '300', hdl: '40', tg: '900' }, valor: 102, faixa: 'Desejável (100 a 129)', avisos: 1 },
    ],
};
