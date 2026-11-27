// Critérios de diagnóstico de diabetes e pré-diabetes (Diretriz SBD 2026). Texto próprio. Status: a conferir.
// Classificação de cada exame pela Tabela 1 da diretriz; resultado: 1 normal, 2 pré-diabetes, 3 um exame em faixa de DM (repetir), 4 DM.
const categoria = (v, corte) => (v >= corte[1] ? 2 : v >= corte[0] ? 1 : 0);   // 0 normal, 1 pré-diabetes, 2 DM
const CORTES = { jejum: [100, 126], hba1c: [5.7, 6.5], tto1h: [155, 209], tto2h: [140, 200] };

export function classificarDiagnosticoDm(v) {
    const cats = Object.keys(CORTES).filter(k => v[k] !== undefined).map(k => categoria(v[k], CORTES[k]));
    const nDm = cats.filter(c => c === 2).length;
    const sintomaAcaso = !!v.sintomas && v.acaso !== undefined && v.acaso >= 200;
    if (sintomaAcaso) return 4;                                   // R2
    if (v.jejum !== undefined && v.hba1c !== undefined && v.jejum >= 126 && v.hba1c >= 6.5) return 4;   // R3
    if (nDm >= 2) return 4;                                       // dois exames diferentes em faixa de DM
    if (nDm === 1) return 3;                                      // R1: um exame alterado, repetir
    if (cats.some(c => c === 1)) return 2;
    return 1;
}

export default {
    id: 'dm-diagnostico-sbd',
    nome: 'Diagnóstico de diabetes e pré-diabetes (critérios da SBD)',
    tipo: 'formula',
    especialidades: ['endocrinologia', 'clinica_medica'],
    finalidade: 'Classificar os exames de glicose como normais, pré-diabetes ou diabetes mellitus (DM), pelos critérios da Diretriz da Sociedade Brasileira de Diabetes.',
    populacao: 'Adultos fora da gestação, com exames colhidos em condições adequadas. Preencha só os exames que tiver (ao menos um).',
    naoUsarSe: [
        'O diagnóstico de diabetes na gestação segue outros critérios (capítulo próprio da diretriz).',
        'Glicemia de jejum exige jejum de 8 a 12 horas. O TTGO usa 75 g de glicose e exige dieta com pelo menos 150 g de carboidratos por dia nos 3 dias anteriores.',
        'A HbA1c pode estar alterada em anemias, hemoglobinopatias e outras condições que mudam a vida das hemácias; afrodescendentes podem ter HbA1c mais alta que a esperada para a glicemia (falso-positivo). O método deve ser certificado pelo NGSP.',
        'Se somente um exame estiver alterado, o diagnóstico precisa de confirmação com repetição do exame.',
    ],
    campos: [
        { id: 'jejum', rotulo: 'Glicemia de jejum', tipo: 'numero', unidade: 'mg/dL', min: 30, max: 800, passo: 1, opcional: true },
        { id: 'hba1c', rotulo: 'HbA1c', tipo: 'numero', unidade: '%', min: 3, max: 20, passo: 0.1, opcional: true },
        { id: 'tto1h', rotulo: 'Glicemia 1 hora no TTGO (75 g)', tipo: 'numero', unidade: 'mg/dL', min: 30, max: 800, passo: 1, opcional: true },
        { id: 'tto2h', rotulo: 'Glicemia 2 horas no TTGO (75 g)', tipo: 'numero', unidade: 'mg/dL', min: 30, max: 800, passo: 1, opcional: true },
        { id: 'acaso', rotulo: 'Glicemia ao acaso', tipo: 'numero', unidade: 'mg/dL', min: 30, max: 1000, passo: 1, opcional: true },
        { id: 'sintomas', rotulo: 'Sintomas típicos de hiperglicemia (poliúria, polidipsia, perda de peso inexplicada)', tipo: 'sim_nao', pontos: 0 },
    ],
    minimoPreenchidos: 1,
    rotuloMinimo: 'pelo menos um exame (glicemia de jejum, HbA1c, TTGO ou glicemia ao acaso)',
    avisosPopulacao: [
        { quando: (v) => v.acaso !== undefined && v.acaso >= 200 && !v.sintomas, texto: 'Glicemia ao acaso de 200 mg/dL ou mais só vale como critério quando há sintomas típicos de hiperglicemia.' },
        { quando: (v) => v.tto1h === undefined && v.tto2h === undefined && v.jejum !== undefined && v.jejum < 100 && v.hba1c !== undefined && v.hba1c < 5.7, texto: 'Jejum e HbA1c normais não excluem alteração no TTGO. Em quem tem 3 ou mais fatores de risco ou FINDRISC alto/muito alto, a diretriz recomenda o TTGO de 1 hora.' },
    ],
    calcular: (v) => classificarDiagnosticoDm(v),
    ocultarValor: true,
    casasDecimais: 0,
    unidadeResultado: '',
    extras: (v) => {
        const nomes = { jejum: 'Glicemia de jejum', hba1c: 'HbA1c', tto1h: 'TTGO 1 hora', tto2h: 'TTGO 2 horas' };
        const rot = ['normal', 'pré-diabetes', 'faixa de DM'];
        return Object.keys(CORTES).filter(k => v[k] !== undefined).map(k => ({ rotulo: nomes[k], texto: rot[categoria(v[k], CORTES[k])] }));
    },
    faixas: [
        { de: 0, rotulo: 'Exames normais', interpretacao: 'Todos os exames informados estão na faixa normal (jejum menor que 100, HbA1c menor que 5,7%, TTGO 1 hora menor que 155 e 2 horas menor que 140 mg/dL).',
            recomendacao: 'Sem DM nem pré-diabetes pelos exames informados. Reavaliar o rastreamento: em 3 anos se houver menos de 3 fatores de risco e FINDRISC baixo a moderado; em 12 meses se houver 3 ou mais fatores de risco ou FINDRISC alto/muito alto.' },
        { de: 2, rotulo: 'Pré-diabetes', interpretacao: 'Pelo menos um exame na faixa de pré-diabetes (jejum 100 a 125, HbA1c 5,7 a 6,4%, TTGO 1 hora 155 a 208 ou 2 horas 140 a 199 mg/dL), e nenhum em faixa de diabetes.',
            recomendacao: 'Pré-diabetes confirmada: repetir o rastreamento a cada 12 meses. Em adulto com pré-diabetes definido por jejum e HbA1c, é recomendado o TTGO de 1 hora para achar diabetes não detectado (209 ou mais) ou prever risco futuro (155 a 208).' },
        { de: 3, rotulo: 'Um exame em faixa de diabetes: repetir para confirmar', interpretacao: 'Somente um exame preenche critério de DM. Pela diretriz, o diagnóstico exige confirmação com a repetição do exame.',
            recomendacao: 'Repetir o exame alterado para confirmar o diagnóstico. Enquanto não houver confirmação, a diretriz sugere repetir o rastreamento em 6 meses em pessoas sem sintomas e com apenas um exame em critério de DM.' },
        { de: 4, rotulo: 'Diabetes mellitus (critérios preenchidos)', interpretacao: 'Critérios de DM preenchidos: sintomas típicos com glicemia ao acaso de 200 mg/dL ou mais, ou jejum de 126 ou mais com HbA1c de 6,5% ou mais ao mesmo tempo, ou mais de um exame em faixa de DM.',
            recomendacao: 'Diagnóstico estabelecido pelos critérios da diretriz. Definir o tipo de diabetes e iniciar a avaliação e o tratamento conforme as demais diretrizes.' },
    ],
    recomendacoesFonte: 'Diretriz da SBD 2026, Diagnóstico de diabetes mellitus: recomendações R1 a R5, R8 a R12 e Tabela 3.',
    notas: [
        'Critérios (Tabela 1): jejum menor que 100 normal, 100 a 125 pré-diabetes, 126 ou mais DM; HbA1c menor que 5,7% normal, 5,7 a 6,4% pré-diabetes, 6,5% ou mais DM; TTGO 1 hora menor que 155 normal, 155 a 208 pré-diabetes, 209 ou mais DM; TTGO 2 horas menor que 140 normal, 140 a 199 pré-diabetes, 200 ou mais DM; glicemia ao acaso de 200 ou mais com sintomas = DM.',
        'A diretriz prefere o TTGO de 1 hora ao de 2 horas, que continua como alternativa.',
        'A calculadora aplica as regras R1 a R3 da diretriz: um exame alterado pede confirmação; jejum e HbA1c alterados na mesma amostra confirmam; sintomas típicos com glicemia ao acaso de 200 ou mais confirmam. Considerou-se também confirmado o caso com dois exames diferentes em faixa de DM.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Sociedade Brasileira de Diabetes. Diagnóstico de diabetes mellitus. Diretriz da SBD, edição 2026. DOI 10.29327/5412848.2024-1.', link: 'https://diretriz.diabetes.org.br/' },
    ],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios publicados; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { jejum: '92', hba1c: '5.4' }, valor: 1, faixa: 'Exames normais', avisos: 1 },
        { valores: { jejum: '110', hba1c: '5.5' }, valor: 2, faixa: 'Pré-diabetes' },
        { valores: { jejum: '130', hba1c: '5.9' }, valor: 3, faixa: 'Um exame em faixa de diabetes: repetir para confirmar' },
        { valores: { jejum: '130', hba1c: '6.6' }, valor: 4, faixa: 'Diabetes mellitus (critérios preenchidos)' },
        { valores: { acaso: '250', sintomas: true }, valor: 4, faixa: 'Diabetes mellitus (critérios preenchidos)' },
        { valores: { acaso: '250' }, valor: 1, faixa: 'Exames normais', avisos: 1 },
        { valores: {}, faltando: ['pelo menos um exame (glicemia de jejum, HbA1c, TTGO ou glicemia ao acaso)'] },
    ],
};
