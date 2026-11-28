// Risco cardiovascular em 10 anos: equações PREVENT da AHA (modelo base). Texto próprio. Status: a conferir.
// Coeficientes do modelo base (Khan SS et al., Circulation 2024), conferidos contra o pacote aberto "preventr" (MIT)
// e contra o exemplo publicado dele (mulher 50 anos: DCV total 14,7%, DCVAS 9,2%, IC 8,1%).
const COEF = {
    F: {
        dcv: { idade: 0.7939329, naoHdl: 0.0305239, hdl: -0.1606857, pasMenor110: -0.2394003, pasMaior110: 0.3600781, dm: 0.8667604, fuma: 0.5360739, imcMenor30: 0.0, imcMaior30: 0.0, egfrMenor60: 0.6045917, egfrMaior60: 0.0433769, antiHas: 0.3151672, estatina: -0.1477655, tratPas: -0.0663612, tratNaoHdl: 0.1197879, idadeNaoHdl: -0.0819715, idadeHdl: 0.0306769, idadePas: -0.0946348, idadeDm: -0.27057, idadeFuma: -0.078715, idadeImc: 0.0, idadeEgfr: -0.1637806, const: -3.307728 },
        ascvd: { idade: 0.719883, naoHdl: 0.1176967, hdl: -0.151185, pasMenor110: -0.0835358, pasMaior110: 0.3592852, dm: 0.8348585, fuma: 0.4831078, imcMenor30: 0.0, imcMaior30: 0.0, egfrMenor60: 0.4864619, egfrMaior60: 0.0397779, antiHas: 0.2265309, estatina: -0.0592374, tratPas: -0.0395762, tratNaoHdl: 0.0844423, idadeNaoHdl: -0.0567839, idadeHdl: 0.0325692, idadePas: -0.1035985, idadeDm: -0.2417542, idadeFuma: -0.0791142, idadeImc: 0.0, idadeEgfr: -0.1671492, const: -3.819975 },
        ic: { idade: 0.8998235, naoHdl: 0.0, hdl: 0.0, pasMenor110: -0.4559771, pasMaior110: 0.3576505, dm: 1.038346, fuma: 0.583916, imcMenor30: -0.0072294, imcMaior30: 0.2997706, egfrMenor60: 0.7451638, egfrMaior60: 0.0557087, antiHas: 0.3534442, estatina: 0.0, tratPas: -0.0981511, tratNaoHdl: 0.0, idadeNaoHdl: 0.0, idadeHdl: 0.0, idadePas: -0.0946663, idadeDm: -0.3581041, idadeFuma: -0.1159453, idadeImc: -0.003878, idadeEgfr: -0.1884289, const: -4.310409 },
    },
    M: {
        dcv: { idade: 0.7688528, naoHdl: 0.0736174, hdl: -0.0954431, pasMenor110: -0.4347345, pasMaior110: 0.3362658, dm: 0.7692857, fuma: 0.4386871, imcMenor30: 0.0, imcMaior30: 0.0, egfrMenor60: 0.5378979, egfrMaior60: 0.0164827, antiHas: 0.288879, estatina: -0.1337349, tratPas: -0.0475924, tratNaoHdl: 0.150273, idadeNaoHdl: -0.0517874, idadeHdl: 0.0191169, idadePas: -0.1049477, idadeDm: -0.2251948, idadeFuma: -0.0895067, idadeImc: 0.0, idadeEgfr: -0.1543702, const: -3.031168 },
        ascvd: { idade: 0.7099847, naoHdl: 0.1658663, hdl: -0.1144285, pasMenor110: -0.2837212, pasMaior110: 0.3239977, dm: 0.7189597, fuma: 0.3956973, imcMenor30: 0.0, imcMaior30: 0.0, egfrMenor60: 0.3690075, egfrMaior60: 0.0203619, antiHas: 0.2036522, estatina: -0.0865581, tratPas: -0.0322916, tratNaoHdl: 0.114563, idadeNaoHdl: -0.0300005, idadeHdl: 0.0232747, idadePas: -0.0927024, idadeDm: -0.2018525, idadeFuma: -0.0970527, idadeImc: 0.0, idadeEgfr: -0.1217081, const: -3.500655 },
        ic: { idade: 0.8972642, naoHdl: 0.0, hdl: 0.0, pasMenor110: -0.6811466, pasMaior110: 0.3634461, dm: 0.923776, fuma: 0.5023736, imcMenor30: -0.0485841, imcMaior30: 0.3726929, egfrMenor60: 0.6926917, egfrMaior60: 0.0251827, antiHas: 0.2980922, estatina: 0.0, tratPas: -0.0497731, tratNaoHdl: 0.0, idadeNaoHdl: 0.0, idadeHdl: 0.0, idadePas: -0.1289201, idadeDm: -0.3040924, idadeFuma: -0.1401688, idadeImc: 0.0068126, idadeEgfr: -0.1797778, const: -3.946391 },
    },
};

const MMOL_POR_MGDL = 0.02586;

/** Probabilidade (0 a 1) de um desfecho em 10 anos. */
export function riscoPrevent10a(v, desfecho) {
    const b = COEF[v.sexo === 'F' ? 'F' : 'M'][desfecho];
    const naoHdl = (Number(v.col) - Number(v.hdl)) * MMOL_POR_MGDL - 3.5;
    const hdl = (Number(v.hdl) * MMOL_POR_MGDL - 1.3) / 0.3;
    const idade = (Number(v.idade) - 55) / 10;
    const pasM = (Math.min(Number(v.pas), 110) - 110) / 20;
    const pasM2 = (Math.max(Number(v.pas), 110) - 130) / 20;
    const imcM = (Math.min(Number(v.imc), 30) - 25) / 5;
    const imcM2 = (Math.max(Number(v.imc), 30) - 30) / 5;
    const egM = (Math.min(Number(v.egfr), 60) - 60) / -15;
    const egM2 = (Math.max(Number(v.egfr), 60) - 90) / -15;
    const dm = v.dm ? 1 : 0, fuma = v.fuma ? 1 : 0, has = v.antiHas ? 1 : 0, est = v.estatina ? 1 : 0;
    const z = b.const + b.idade * idade + b.naoHdl * naoHdl + b.hdl * hdl + b.pasMenor110 * pasM + b.pasMaior110 * pasM2
        + b.dm * dm + b.fuma * fuma + b.imcMenor30 * imcM + b.imcMaior30 * imcM2 + b.egfrMenor60 * egM + b.egfrMaior60 * egM2
        + b.antiHas * has + b.estatina * est + b.tratPas * has * pasM2 + b.tratNaoHdl * est * naoHdl
        + b.idadeNaoHdl * idade * naoHdl + b.idadeHdl * idade * hdl + b.idadePas * idade * pasM2 + b.idadeDm * idade * dm
        + b.idadeFuma * idade * fuma + b.idadeImc * idade * imcM2 + b.idadeEgfr * idade * egM;
    return Math.exp(z) / (1 + Math.exp(z));
}

export default {
    id: 'prevent-10a',
    nome: 'Risco cardiovascular em 10 anos (PREVENT, AHA)',
    tipo: 'formula',
    especialidades: ['cardiologia', 'clinica_medica', 'endocrinologia'],
    finalidade: 'Estimar a chance, em 10 anos, de evento cardiovascular aterosclerótico (morte coronária, infarto não fatal ou AVC), que é o resultado usado para estratificar o risco; mostra também o risco de doença cardiovascular total e de insuficiência cardíaca. Prevenção primária.',
    populacao: 'Adultos de 30 a 79 anos, sem doença cardiovascular conhecida (prevenção primária). A Diretriz Brasileira de Dislipidemias 2025 recomenda o PREVENT para estimar o risco aterosclerótico em 10 anos (indivíduos de 30 a 79 anos sem doença cardiovascular).',
    naoUsarSe: [
        'Não usar em quem já teve infarto, AVC, doença arterial periférica ou outra doença cardiovascular aterosclerótica (já é alto risco).',
        'Fora das faixas validadas: idade 30 a 79 anos, colesterol total 130 a 320, HDL 20 a 100 mg/dL, pressão sistólica 90 a 180 mmHg, IMC 18,5 a 39,9 e TFGe 15 a 140.',
        'Os pontos de corte (5% e 20%) são os da diretriz brasileira 2025 (Tabela 4.1, conferida no texto da diretriz); a categoria final também depende de diabetes tipo 2, LDL-colesterol, aterosclerose subclínica e agravantes. Não considera fatores que aumentam o risco (história familiar, lipoproteína(a), doenças inflamatórias, escore de cálcio, condição socioeconômica). Interpretar com o julgamento clínico.',
        'Não há validação em população brasileira; pode errar a calibração.',
    ],
    campos: [
        { id: 'sexo', rotulo: 'Sexo', tipo: 'escolha', doPaciente: 'sexo', opcoes: [{ valor: 'M', rotulo: 'Masculino', pontos: 0 }, { valor: 'F', rotulo: 'Feminino', pontos: 0 }] },
        { id: 'idade', rotulo: 'Idade', tipo: 'numero', unidade: 'anos', min: 30, max: 79, passo: 1, doPaciente: 'idade' },
        { id: 'col', rotulo: 'Colesterol total', tipo: 'numero', unidade: 'mg/dL', min: 130, max: 320, passo: 1 },
        { id: 'hdl', rotulo: 'HDL-colesterol', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 100, passo: 1 },
        { id: 'pas', rotulo: 'Pressão sistólica', tipo: 'numero', unidade: 'mmHg', min: 90, max: 180, passo: 1 },
        { id: 'imc', rotulo: 'IMC', tipo: 'numero', unidade: 'kg/m²', min: 18.5, max: 39.9, passo: 0.1 },
        { id: 'egfr', rotulo: 'Taxa de filtração glomerular estimada (TFGe)', tipo: 'numero', unidade: 'mL/min/1,73 m²', min: 15, max: 140, passo: 1 },
        { id: 'antiHas', rotulo: 'Usa anti-hipertensivo', tipo: 'sim_nao', pontos: 0 },
        { id: 'estatina', rotulo: 'Usa estatina', tipo: 'sim_nao', pontos: 0 },
        { id: 'dm', rotulo: 'Diabetes', tipo: 'sim_nao', pontos: 0 },
        { id: 'fuma', rotulo: 'Fumante atual', tipo: 'sim_nao', pontos: 0 },
    ],
    calcular: (v) => riscoPrevent10a(v, 'ascvd') * 100,
    extras: (v) => [
        { rotulo: 'Doença cardiovascular total em 10 anos', valor: riscoPrevent10a(v, 'dcv') * 100, unidade: '%' },
        { rotulo: 'Insuficiência cardíaca em 10 anos', valor: riscoPrevent10a(v, 'ic') * 100, unidade: '%' },
    ],
    casasDecimais: 1,
    unidadeResultado: '% (doença cardiovascular aterosclerótica em 10 anos)',
    faixas: [
        { de: 0, rotulo: 'Risco calculado baixo (menor que 5%)', interpretacao: 'Pela Diretriz Brasileira de Dislipidemias 2025, risco baixo exige também ausência de agravantes de risco e de diabetes tipo 2; com agravante, passa a intermediário.',
            recomendacao: 'Meta de LDL-c abaixo de 115 mg/dL e de não-HDL-c abaixo de 145 mg/dL; redução percentual do LDL-c de pelo menos 30%. Medidas de estilo de vida para todos. Com LDL-c ou não-HDL-c persistentemente 30 mg/dL ou mais acima da meta, iniciar ou intensificar terapia farmacológica. Agravantes de risco podem reclassificar (recomendação de força fraca nessa faixa).' },
        { de: 5, rotulo: 'Risco calculado intermediário (5% a menos de 20%)', interpretacao: 'Pela diretriz, procurar agravantes de risco (história familiar, síndrome metabólica, doenças inflamatórias crônicas, lipoproteína(a) de 50 mg/dL ou mais, PCR ultrassensível de 2,0 mg/L ou mais, entre outros) para reclassificar o risco.',
            recomendacao: 'Pesquisar agravantes de risco para reclassificar. Em risco intermediário com mais de 40 anos e LDL-c de 70 a 159 mg/dL, o escore de cálcio coronário pode ajudar a decidir a necessidade e a intensidade do tratamento. Meta de LDL-c abaixo de 100 mg/dL e de não-HDL-c abaixo de 130 mg/dL; redução do LDL-c de pelo menos 30%. Com LDL-c ou não-HDL-c persistentemente 30 mg/dL ou mais acima da meta, iniciar ou intensificar terapia farmacológica, sempre com medidas de estilo de vida.' },
        { de: 20, rotulo: 'Risco calculado alto (20% ou mais)', interpretacao: 'Pela diretriz, risco calculado de 20% ou mais em 10 anos já classifica como alto risco.',
            recomendacao: 'Meta de LDL-c abaixo de 70 mg/dL e de não-HDL-c abaixo de 100 mg/dL; redução do LDL-c de pelo menos 50%. Terapia farmacológica associada a medidas de estilo de vida; se persistir acima da meta, intensificar. Com LDL-c e não-HDL-c dentro da meta, considerar a meta de ApoB para decidir sobre intensificar.' },
    ],
    recomendacoesFonte: 'Diretriz Brasileira de Dislipidemias e Prevenção da Aterosclerose, 2025 (Arq Bras Cardiol 2025;122(9):e20250640): Tabela 4.1 e quadros de recomendações de estratificação e de metas terapêuticas.',
    avisosPopulacao: [
        { quando: (v) => riscoPrevent10a(v, 'ascvd') * 100 < 5 && (v.fuma || Number(v.imc) >= 30), texto: 'Risco calculado baixo, mas há fatores presentes (fumo ou obesidade). O PREVENT costuma dar valores menores que o escore antigo (Framingham/ER2020, que ainda aparece em calculadoras da SBC): avaliar os agravantes de risco e, se quiser comparar, usar a calculadora do Escore de Risco Global.' },
    ],
    notas: [
        'Modelo base do PREVENT: idade, colesterol não-HDL, HDL, pressão sistólica, diabetes, tabagismo, TFGe, uso de anti-hipertensivo e de estatina; o IMC entra no cálculo da insuficiência cardíaca. As variantes com albuminúria, HbA1c ou índice de privação social não foram incluídas.',
        'A TFGe do estudo original foi calculada com a equação CKD-EPI de creatinina de 2021. Use a calculadora CKD-EPI 2021 desta aba para obter o valor.',
        'Colesterol convertido para mmol/L (× 0,02586) dentro do cálculo. Não use para menores de 30 anos nem para quem tem doença cardiovascular.',
        'Coeficientes conferidos no pacote aberto "preventr" (licença MIT), que reproduz o exemplo publicado: mulher de 50 anos, colesterol 200, HDL 45, pressão 160 tratada, diabetes, TFGe 90, IMC 35 = 14,7%, 9,2% e 8,1%. A conferência contra o artigo original (suplemento) fica para o João.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Khan SS, Matsushita K, Sang Y, et al. Development and validation of the American Heart Association PREVENT equations. Circulation. 2024;149(6):430-449.', link: 'https://doi.org/10.1161/CIRCULATIONAHA.123.067626' },
        { citacao: 'Mayer MG. preventr: an implementation of the PREVENT and Pooled Cohort Equations (pacote R, licença MIT).', link: 'https://cran.r-project.org/package=preventr' },
        { citacao: 'Diretriz Brasileira de Dislipidemias e Prevenção da Aterosclerose, 2025. Arq Bras Cardiol. 2025;122(9):e20250640.', link: 'https://doi.org/10.36660/abc.20250640' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Equações publicadas; textos próprios.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'coeficientes', rotulo: 'Coeficientes do PREVENT', descricao: 'Do pacote preventr/MIT; comparar com o suplemento original (Khan 2024).' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { sexo: 'F', idade: '50', col: '200', hdl: '45', pas: '160', imc: '35', egfr: '90', antiHas: true, estatina: false, dm: true, fuma: false }, valor: 9.2, faixa: 'Risco calculado intermediário (5% a menos de 20%)' },
    ],
};
