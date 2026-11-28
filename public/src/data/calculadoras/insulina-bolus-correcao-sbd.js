// Insulina rápida pré-prandial com fator de correção (Diretriz SBD, Tratamento do DM2 no SUS). Texto próprio. Status: a conferir.
const ajuste = (g) => g < 50 ? -2 : g < 70 ? -1 : g <= 130 ? 0 : g <= 180 ? 1 : g <= 230 ? 2 : g <= 280 ? 3 : g <= 330 ? 4 : 5;
export default {
    id: 'insulina-bolus-correcao-sbd',
    nome: 'Insulina rápida na refeição com correção (SBD)',
    tipo: 'formula',
    especialidades: ['endocrinologia', 'clinica_medica'],
    finalidade: 'Somar à dose prescrita da refeição a correção pela glicemia atual: 1 U para cada 50 mg/dL acima da meta (ou fator 1800 dividido pela dose total diária).',
    populacao: 'Pessoas com diabetes em uso de insulina rápida ou ultrarrápida nas refeições.',
    naoUsarSe: ['Não corrigir sem conferir o risco de hipoglicemia (jejum prolongado, exercício, insuficiência renal).'],
    campos: [
        { id: 'prescrita', rotulo: 'Dose prescrita para a refeição', tipo: 'numero', unidade: 'U', min: 0, max: 100, passo: 1 },
        { id: 'glicemia', rotulo: 'Glicemia atual', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 700, passo: 1 },
        { id: 'meta', rotulo: 'Glicemia-alvo (se vazio, 130)', tipo: 'numero', unidade: 'mg/dL', min: 70, max: 200, passo: 1, opcional: true },
        { id: 'dtd', rotulo: 'Dose total diária de insulina (se informada, o fator é 1800 / dose total)', tipo: 'numero', unidade: 'U', min: 1, max: 400, passo: 1, opcional: true },
    ],
    calcular: (v) => {
        const meta = v.meta ? Number(v.meta) : 130;
        const fc = v.dtd ? 1800 / Number(v.dtd) : 50;
        const corr = Math.max(0, (Number(v.glicemia) - meta) / fc);
        return Number(v.prescrita) + corr;
    },
    extras: (v) => {
        const fc = v.dtd ? 1800 / Number(v.dtd) : 50;
        const a = ajuste(Number(v.glicemia));
        return [{ rotulo: 'Fator de correção', texto: '1 U para cada ' + Math.round(fc) + ' mg/dL acima da meta' },
            { rotulo: 'Ajuste da dose prescrita pela glicemia pré-prandial (Tabela 3 da diretriz)', texto: (a > 0 ? '+' : '') + a + ' U' }];
    },
    casasDecimais: 0,
    unidadeResultado: 'U de insulina rápida',
    faixas: [],
    notas: ['Exemplo da diretriz: glicemia 190, meta 130, dose prescrita 7 U: 7 + 60/50 = 8,2, arredondado para 8 U.'],
    fontes: [{ citacao: 'Sociedade Brasileira de Diabetes. Tratamento do diabetes mellitus tipo 2 no SUS. Diretriz da SBD, edição 2026. DOI 10.29327/5937204.2026-1.', link: 'https://diretriz.diabetes.org.br/' }],
    licenca: 'Regra publicada na diretriz; textos próprios.',
    cid10Sugeridos: [],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir; a dose final é decisão do médico.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'conduta', rotulo: 'Fator de correção (conduta)', descricao: 'Calculadora de conduta: exige revisão clínica cuidadosa.' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { prescrita: '7', glicemia: '190' }, valor: 8 },
        { valores: { prescrita: '7', glicemia: '110' }, valor: 7 },
        { valores: { prescrita: '6', glicemia: '230', dtd: '36' }, valor: 8 },
    ],
};
