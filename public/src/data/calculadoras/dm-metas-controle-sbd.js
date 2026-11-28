// Metas de controle glicêmico por situação clínica (Diretriz SBD 2026, Tabela 1). Texto próprio. Status: a conferir.
// Resultado: número de valores fora da meta. Cada meta: lt (menor que), gt (maior que), faixa [min, max] (inclusive) ou zero.
const METAS = {
    adulto:   { hba1c: { lt: 7.0 }, jejum: { faixa: [80, 130] }, pre: { faixa: [80, 130] }, pos2h: { lt: 180 }, deitar: { faixa: [90, 150] }, tir: { gt: 70 }, tbr70: { lt: 4 }, tbr54: { lt: 1 } },
    idosoSaudavel: { hba1c: { lt: 7.5 }, jejum: { faixa: [80, 130] }, pre: { faixa: [80, 130] }, pos2h: { lt: 180 }, deitar: { faixa: [90, 150] }, tir: { gt: 70 }, tbr70: { lt: 4 }, tbr54: { lt: 1 } },
    idosoComprometido: { hba1c: { lt: 8.5 }, jejum: { faixa: [90, 150] }, pre: { faixa: [90, 150] }, pos2h: { lt: 180 }, deitar: { faixa: [100, 180] }, tir: { gt: 50 }, tbr70: { lt: 1 }, tbr54: { zero: true } },
    idosoMuito: { hba1c: null, jejum: { faixa: [100, 180] }, pre: { faixa: [100, 180] }, pos2h: null, deitar: { faixa: [110, 200] }, tir: null, tbr70: { zero: true }, tbr54: { zero: true } },
    crianca:  { hba1c: { lt: 7.0 }, jejum: { faixa: [70, 130] }, pre: { faixa: [70, 130] }, pos2h: { lt: 180 }, deitar: { faixa: [90, 150] }, tir: { gt: 70 }, tbr70: { lt: 4 }, tbr54: { lt: 1 } },
};
const ITENS = [
    ['hba1c', 'HbA1c', '%'], ['jejum', 'Glicemia de jejum', 'mg/dL'], ['pre', 'Glicemia pré-prandial', 'mg/dL'], ['pos2h', 'Glicemia 2 h após refeição', 'mg/dL'],
    ['deitar', 'Glicemia ao deitar', 'mg/dL'], ['tir', 'Tempo na meta (70 a 180 mg/dL)', '%'], ['tbr70', 'Tempo abaixo de 70 mg/dL', '%'], ['tbr54', 'Tempo abaixo de 54 mg/dL', '%'],
];
const nf = (n) => String(n).replace('.', ',');
const textoMeta = (m, un) => (m.lt !== undefined ? `meta menor que ${nf(m.lt)}${un === '%' ? '%' : ' ' + un}` : m.gt !== undefined ? `meta maior que ${nf(m.gt)}%` : m.zero ? 'meta 0%' : `meta ${m.faixa[0]} a ${m.faixa[1]} ${un}`);
const dentro = (m, v) => (m.lt !== undefined ? v < m.lt : m.gt !== undefined ? v > m.gt : m.zero ? v === 0 : v >= m.faixa[0] && v <= m.faixa[1]);

function avaliar(v) {
    const tabela = METAS[v.perfil] || METAS.adulto;
    const itens = [];
    for (const [id, rot, un] of ITENS) {
        if (v[id] === undefined) continue;
        const m = tabela[id];
        itens.push(m ? { rotulo: rot, texto: `${nf(v[id])}${un === '%' ? '%' : ' ' + un}: ${dentro(m, v[id]) ? 'dentro da' : 'fora da'} ${textoMeta(m, un)}`, ok: dentro(m, v[id]) }
                     : { rotulo: rot, texto: `${nf(v[id])}${un === '%' ? '%' : ' ' + un}: a diretriz não define meta para este perfil`, ok: null });
    }
    if (v.cv !== undefined) itens.push({ rotulo: 'Coeficiente de variação', texto: `${nf(v.cv)}%: ${v.cv < 36 ? 'dentro da' : 'fora da'} meta (menor que 36%)`, ok: v.cv < 36 });
    return itens;
}

export default {
    id: 'dm-metas-controle-sbd',
    nome: 'Metas de controle glicêmico no diabetes (SBD)',
    tipo: 'formula',
    especialidades: ['endocrinologia', 'clinica_medica'],
    finalidade: 'Conferir se HbA1c, glicemias capilares e métricas do sensor (CGM) estão dentro das metas da Diretriz da SBD para o perfil do paciente (adulto, idoso por estado clínico, criança ou adolescente).',
    populacao: 'Pessoas com diabetes, fora da gestação (a gestação tem capítulo e calculadora próprios).',
    naoUsarSe: [
        'A meta é individualizada: o próprio texto da diretriz diz que o controle deve ser ajustado à situação clínica. Hipoglicemia grave e frequente é motivo para relaxar a meta.',
        'HbA1c pode destoar da glicemia média em anemias, hemólise, doença renal, hemoglobinopatias e uso de fármacos que aumentam a eritropoiese. A variabilidade glicêmica não aparece na HbA1c.',
        'Idoso saudável: sem comorbidades crônicas e com função e cognição preservadas. Comprometido: várias comorbidades crônicas e comprometimento funcional ou cognitivo leve a moderado. Muito comprometido: doença crônica terminal ou comprometimento funcional ou cognitivo grave.',
        'Os valores de tempo no alvo (CGM) só valem para quem usa sensor.',
    ],
    campos: [
        { id: 'perfil', rotulo: 'Perfil do paciente', tipo: 'escolha', padrao: 'adulto', opcoes: [
            { valor: 'adulto', rotulo: 'Adulto', pontos: 0 }, { valor: 'idosoSaudavel', rotulo: 'Idoso saudável', pontos: 0 }, { valor: 'idosoComprometido', rotulo: 'Idoso comprometido (frágil)', pontos: 0 },
            { valor: 'idosoMuito', rotulo: 'Idoso muito comprometido', pontos: 0 }, { valor: 'crianca', rotulo: 'Criança ou adolescente', pontos: 0 }] },
        { id: 'hba1c', rotulo: 'HbA1c', tipo: 'numero', unidade: '%', min: 3, max: 20, passo: 0.1, opcional: true },
        { id: 'jejum', rotulo: 'Glicemia de jejum', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 800, passo: 1, opcional: true },
        { id: 'pre', rotulo: 'Glicemia pré-prandial', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 800, passo: 1, opcional: true },
        { id: 'pos2h', rotulo: 'Glicemia 2 horas após o início da refeição', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 800, passo: 1, opcional: true },
        { id: 'deitar', rotulo: 'Glicemia ao deitar', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 800, passo: 1, opcional: true },
        { id: 'tir', rotulo: 'Tempo na meta, 70 a 180 mg/dL (sensor)', tipo: 'numero', unidade: '%', min: 0, max: 100, passo: 1, opcional: true },
        { id: 'tbr70', rotulo: 'Tempo abaixo de 70 mg/dL (sensor)', tipo: 'numero', unidade: '%', min: 0, max: 100, passo: 0.1, opcional: true },
        { id: 'tbr54', rotulo: 'Tempo abaixo de 54 mg/dL (sensor)', tipo: 'numero', unidade: '%', min: 0, max: 100, passo: 0.1, opcional: true },
        { id: 'cv', rotulo: 'Coeficiente de variação da glicose', tipo: 'numero', unidade: '%', min: 0, max: 100, passo: 1, opcional: true },
    ],
    minimoPreenchidos: 1,
    rotuloMinimo: 'pelo menos um valor (HbA1c, glicemia ou métrica do sensor)',
    calcular: (v) => avaliar(v).filter(i => i.ok === false).length,
    ocultarValor: true,
    casasDecimais: 0,
    unidadeResultado: '',
    extras: (v) => avaliar(v).map(i => ({ rotulo: i.rotulo, texto: i.texto })),
    faixas: [
        { de: 0, rotulo: 'Valores informados dentro das metas', interpretacao: 'Nenhum dos valores informados está fora da meta do perfil escolhido.',
            recomendacao: 'Manter o seguimento. A meta geral de HbA1c é menor que 7,0% para prevenir complicações micro e macrovasculares, desde que sem hipoglicemias graves e frequentes. Combinar HbA1c com glicemia capilar ou dados de sensor.' },
        { de: 1, rotulo: 'Pelo menos um valor fora da meta', interpretacao: 'Um ou mais valores estão fora da meta do perfil escolhido. Avaliar o conjunto dos dados e o risco de hipoglicemia antes de intensificar o tratamento.',
            recomendacao: 'Reavaliar o tratamento considerando o conjunto glicêmico e o risco de hipoglicemia. Em idosos com estado funcional comprometido, fragilidade ou comorbidades que limitam a expectativa de vida, a meta menos rígida visa evitar hipoglicemia. Em criança ou adolescente com DM1 e hipoglicemia assintomática, hipoglicemia grave prévia, sem acesso a análogos de insulina ou a monitorização, considerar HbA1c menor que 7,5%.' },
    ],
    recomendacoesFonte: 'Diretriz da SBD 2026, Metas de controle glicêmico: Tabela 1 e recomendações R1 a R8.',
    notas: [
        'Tabela 1 da diretriz. HbA1c: adulto menor que 7,0%; idoso saudável menor que 7,5%; idoso comprometido menor que 8,0% (a tabela; o texto diz 8,5%, ver nota abaixo); idoso muito comprometido sem meta; criança e adolescente menor que 7,0%. Jejum e pré-prandial: 80 a 130 (adulto e idoso saudável), 90 a 150 (idoso comprometido), 100 a 180 (idoso muito comprometido), 70 a 130 (criança). 2 h pós-prandial: menor que 180 (sem meta no idoso muito comprometido). Ao deitar: 90 a 150, 90 a 150, 100 a 180, 110 a 200 e 90 a 150, respectivamente.',
        'Sensor: tempo na meta (70 a 180) maior que 70% (adulto, idoso saudável, criança), maior que 50% (idoso comprometido); tempo abaixo de 70 menor que 4% (menor que 1% no idoso comprometido, 0 no muito comprometido); tempo abaixo de 54 menor que 1% (0 nos idosos comprometidos). Coeficiente de variação menor que 36% (R8, DM1 não gestantes).',
        'Atenção: a recomendação R4 do texto cita meta de HbA1c menor que 8,5% para idosos com comprometimento, enquanto a Tabela 1 traz menor que 8,0%. Esta calculadora usa 8,5% (o texto). Conferir com a SBD.',
        'R3: idosos com DM2 e estado funcional e cognitivo preservados, sem comorbidades limitantes, têm alvo de HbA1c entre 7,0 e 7,5%.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Sociedade Brasileira de Diabetes. Metas de controle glicêmico. Diretriz da SBD, edição 2026 (revisão de 04/09/2026). DOI 10.29327/5881296.2026-1.', link: 'https://diretriz.diabetes.org.br/' },
    ],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Metas publicadas; textos próprios.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'hba1c_idoso', rotulo: 'HbA1c do idoso comprometido (8,5% x 8,0%)', descricao: 'Texto da diretriz diz 8,5% e a Tabela 1 diz 8,0%; usado 8,5% com nota.' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { perfil: 'adulto', hba1c: '6.8', jejum: '110' }, valor: 0, faixa: 'Valores informados dentro das metas' },
        { valores: { perfil: 'adulto', hba1c: '7.4', jejum: '140', tir: '60' }, valor: 3, faixa: 'Pelo menos um valor fora da meta' },
        { valores: { perfil: 'idosoSaudavel', hba1c: '7.4' }, valor: 0, faixa: 'Valores informados dentro das metas' },
        { valores: { perfil: 'idosoMuito', hba1c: '9', jejum: '170' }, valor: 0, faixa: 'Valores informados dentro das metas' },
        { valores: { perfil: 'idosoComprometido', tbr54: '0', tbr70: '1' }, valor: 1, faixa: 'Pelo menos um valor fora da meta' },
        { valores: { perfil: 'adulto' }, faltando: ['pelo menos um valor (HbA1c, glicemia ou métrica do sensor)'] },
    ],
};
