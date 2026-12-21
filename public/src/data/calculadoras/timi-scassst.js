// Escore de risco TIMI para angina instável e infarto sem supradesnível do ST (SCASSST). Texto próprio. Status: a conferir.
// Fonte lida no texto original (XML): Diretrizes da SBC sobre Angina Instável e IAM sem Supradesnível do ST, 2021, seção 5.3.1 (escore do grupo TIMI,
// Antman et al., estudo TIMI 11B): 7 marcadores, 1 ponto cada; baixo risco 0 a 2, intermediário 3 a 4, alto 5 a 7.
export default {
    id: 'timi-scassst',
    nome: 'Escore de risco TIMI (angina instável / IAM sem supra de ST)',
    tipo: 'escore',
    especialidades: ['cardiologia', 'clinica_medica', 'urgencia'],
    finalidade: 'Estratificar o risco de eventos (óbito, reinfarto, isquemia recorrente com revascularização) em quem tem síndrome coronariana aguda sem supradesnível do ST.',
    populacao: 'Adultos com angina instável ou infarto sem supradesnível persistente do ST.',
    naoUsarSe: [
        'Não vale para infarto com supradesnível persistente do ST.',
        'A própria diretriz recomenda usar mais de um método de estratificação e considerar o pior cenário; o escore não substitui a avaliação clínica.',
    ],
    campos: [
        { id: 'idade', rotulo: 'Idade', tipo: 'numero', unidade: 'anos', min: 0, max: 120, passo: 1, doPaciente: 'idade', regras: [{ cmp: '>=', valor: 65, pontos: 1 }], dica: '65 anos ou mais = 1 ponto.' },
        { id: 'fatores', rotulo: 'Três ou mais fatores de risco tradicionais para doença coronariana (hipertensão, colesterol elevado, diabetes, tabagismo, história familiar)', tipo: 'sim_nao', pontos: 1 },
        { id: 'dac', rotulo: 'Doença arterial coronariana já conhecida', tipo: 'sim_nao', pontos: 1 },
        { id: 'aas', rotulo: 'Uso de AAS nos 7 dias anteriores aos sintomas', tipo: 'sim_nao', pontos: 1 },
        { id: 'angina', rotulo: 'Angina grave recente (menos de 24 horas)', tipo: 'sim_nao', pontos: 1 },
        { id: 'marcadores', rotulo: 'Elevação de marcadores bioquímicos de necrose', tipo: 'sim_nao', pontos: 1 },
        { id: 'st', rotulo: 'Depressão do segmento ST de 0,5 mm ou mais', tipo: 'sim_nao', pontos: 1 },
    ],
    pontuacaoMaxima: 7,
    faixas: [
        { de: 0, rotulo: 'Risco baixo', interpretacao: 'Pontuação de 0 a 2: risco baixo pelo escore TIMI.' },
        { de: 3, rotulo: 'Risco intermediário', interpretacao: 'Pontuação de 3 a 4: risco intermediário pelo escore TIMI.' },
        { de: 5, rotulo: 'Risco alto', interpretacao: 'Pontuação de 5 a 7: risco alto pelo escore TIMI.' },
    ],
    notas: ['Cada marcador vale 1 ponto, como descrito na diretriz. A diretriz recomenda classificar por mais de um método e considerar o pior cenário nas decisões.'],
    cid10Sugeridos: ['I20.0', 'I21.4'],
    fontes: [
        { citacao: 'Sociedade Brasileira de Cardiologia. Diretrizes sobre Angina Instável e Infarto Agudo do Miocárdio sem Supradesnível do Segmento ST, 2021. Arq Bras Cardiol 2021;117(1):181-264, seção 5.3.1.', link: 'https://doi.org/10.36660/abc.20210180' },
        { citacao: 'Antman EM et al. The TIMI risk score for unstable angina/non-ST elevation MI. JAMA 2000;284(7):835-842.', link: 'https://doi.org/10.1001/jama.284.7.835' },
    ],
    versao: '1', atualizadoEm: '2026-12-21',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios publicados na diretriz e no artigo original; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { idade: '50' }, total: 0, faixa: 'Risco baixo' },
        { valores: { idade: '65', aas: true }, total: 2, faixa: 'Risco baixo' },
        { valores: { idade: '70', dac: true, st: true }, total: 3, faixa: 'Risco intermediário' },
        { valores: { idade: '64', fatores: true, dac: true, angina: true, marcadores: true }, total: 4, faixa: 'Risco intermediário' },
        { valores: { idade: '66', fatores: true, dac: true, angina: true }, total: 4, faixa: 'Risco intermediário' },
        { valores: { idade: '66', fatores: true, dac: true, aas: true, angina: true, marcadores: true, st: true }, total: 7, faixa: 'Risco alto' },
    ],
};
