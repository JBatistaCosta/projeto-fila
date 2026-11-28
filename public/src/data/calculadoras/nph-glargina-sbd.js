// Conversão de NPH para glargina (Diretriz SBD, Tratamento do DM2 no SUS, Nota Técnica 169/2026). Texto próprio. Status: a conferir.
export default {
    id: 'nph-glargina-sbd',
    nome: 'Conversão de NPH para glargina (SBD)',
    tipo: 'formula',
    especialidades: ['endocrinologia', 'clinica_medica', 'pediatria'],
    finalidade: 'Calcular a dose inicial de glargina uma vez ao dia: 1 para 1 se a NPH era de uma dose diária; reduzir 20% da dose total se eram duas ou mais.',
    populacao: 'Pessoas com DM2 ou DM1 com NPH em uso e indicação de glargina.',
    naoUsarSe: ['Conferir a indicação no SUS (idade de 70 anos ou mais com DM1 ou DM2, ou crianças e adolescentes de 2 a menos de 18 anos com DM1).'],
    campos: [
        { id: 'total', rotulo: 'Dose total diária de NPH', tipo: 'numero', unidade: 'U', min: 1, max: 400, passo: 1 },
        { id: 'doses', rotulo: 'Doses de NPH por dia', tipo: 'escolha', padrao: '1', opcoes: [{ valor: '1', rotulo: 'Uma por dia', pontos: 0 }, { valor: '2', rotulo: 'Duas ou mais por dia', pontos: 0 }] },
        { id: 'peso', rotulo: 'Peso', tipo: 'numero', unidade: 'kg', min: 2, max: 300, passo: 0.1, opcional: true, doPaciente: 'peso' },
    ],
    calcular: (v) => (v.doses === '2' ? Number(v.total) * 0.8 : Number(v.total)),
    avisosPopulacao: [
        { quando: (v) => v.peso && (v.doses === '2' ? Number(v.total) * 0.8 : Number(v.total)) / Number(v.peso) > 0.5, texto: 'A dose passa de 0,5 U/kg: a diretriz orienta evitar glargina acima disso; rever o esquema.' },
    ],
    extras: () => [{ rotulo: 'Titulação', texto: 'ajustar a cada 3 a 4 dias até a glicemia de jejum de 80 a 130 mg/dL' }],
    casasDecimais: 0,
    unidadeResultado: 'U de glargina uma vez ao dia',
    faixas: [],
    fontes: [{ citacao: 'Sociedade Brasileira de Diabetes. Tratamento do diabetes mellitus tipo 2 no SUS. Diretriz da SBD, edição 2026. DOI 10.29327/5937204.2026-1.', link: 'https://diretriz.diabetes.org.br/' }],
    licenca: 'Regra publicada na diretriz; textos próprios.',
    cid10Sugeridos: [],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir; a dose final é decisão do médico.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'conduta', rotulo: 'Conversão de insulina (conduta)', descricao: 'Calculadora de conduta: exige revisão clínica cuidadosa.' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { total: '30', doses: '1' }, valor: 30 },
        { valores: { total: '50', doses: '2' }, valor: 40 },
        { valores: { total: '50', doses: '1', peso: '60' }, valor: 50, avisos: 1 },
        { valores: { total: '30', doses: '1', peso: '80' }, valor: 30, avisos: 0 },
    ],
};
