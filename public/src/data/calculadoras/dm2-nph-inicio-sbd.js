// Início da insulina NPH no DM2 (Diretriz SBD, Tratamento do DM2 no SUS). Texto próprio. Status: a conferir.
export default {
    id: 'dm2-nph-inicio-sbd',
    nome: 'Início da insulina NPH no DM2 (SBD)',
    tipo: 'formula',
    especialidades: ['endocrinologia', 'clinica_medica'],
    finalidade: 'Calcular a dose inicial de insulina NPH à noite no DM2: 10 unidades ou 0,2 U/kg.',
    populacao: 'Adultos com DM2 em que a insulina basal foi indicada.',
    naoUsarSe: ['Não substitui a avaliação do risco de hipoglicemia, da função renal e do esquema de titulação.'],
    campos: [
        { id: 'peso', rotulo: 'Peso', tipo: 'numero', unidade: 'kg', min: 20, max: 300, passo: 0.1, doPaciente: 'peso' },
    ],
    calcular: (v) => Number(v.peso) * 0.2,
    extras: () => [{ rotulo: 'Alternativa fixa', texto: '10 unidades' }, { rotulo: 'Depois', texto: 'ajustar pela glicemia de jejum (calculadora de titulação da NPH)' }],
    casasDecimais: 0,
    unidadeResultado: 'U à noite (0,2 U/kg)',
    faixas: [],
    fontes: [{ citacao: 'Sociedade Brasileira de Diabetes. Tratamento do diabetes mellitus tipo 2 no SUS. Diretriz da SBD, edição 2026. DOI 10.29327/5937204.2026-1.', link: 'https://diretriz.diabetes.org.br/' }],
    licenca: 'Regra publicada na diretriz; textos próprios.',
    cid10Sugeridos: [],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir; a dose final é decisão do médico.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'conduta', rotulo: 'Doses de insulina (conduta)', descricao: 'Calculadora de conduta: exige revisão clínica cuidadosa.' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { peso: '80' }, valor: 16 },
        { valores: { peso: '60' }, valor: 12 },
    ],
};
