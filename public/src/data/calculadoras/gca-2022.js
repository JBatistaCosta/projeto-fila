// Critérios de classificação da arterite de células gigantes ACR/EULAR 2022. Texto próprio. Status: a conferir.
export default {
    id: 'gca-2022',
    nome: 'Arterite de células gigantes: critérios ACR/EULAR 2022',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar arterite de células gigantes (arterite temporal) em quem tem 50 anos ou mais.',
    populacao: 'Pessoas com 50 anos ou mais com diagnóstico de vasculite de grandes ou médios vasos.',
    naoUsarSe: [
        'São critérios de classificação, não de diagnóstico.',
        'É preciso antes excluir outras vasculites e imitadores.',
        'Quando há suspeita clínica forte, o tratamento não deve esperar por critérios.',
    ],
    campos: [
        { id: 'idade', rotulo: 'Idade ao diagnóstico', tipo: 'numero', unidade: 'anos', min: 0, max: 120, passo: 1, doPaciente: 'idade', dica: 'Obrigatório: 50 anos ou mais.' },
        { id: 'rigidez', rotulo: 'Rigidez matinal nos ombros ou no pescoço', tipo: 'sim_nao', pontos: 2 },
        { id: 'visual', rotulo: 'Perda visual súbita', tipo: 'sim_nao', pontos: 3 },
        { id: 'claudicacao', rotulo: 'Claudicação de mandíbula ou língua', tipo: 'sim_nao', pontos: 2 },
        { id: 'cefaleia', rotulo: 'Cefaleia temporal nova', tipo: 'sim_nao', pontos: 2 },
        { id: 'couro', rotulo: 'Dor ao toque no couro cabeludo', tipo: 'sim_nao', pontos: 2 },
        { id: 'exame_art', rotulo: 'Alteração da artéria temporal ao exame (dor, ausência ou redução de pulso, nódulo)', tipo: 'sim_nao', pontos: 2 },
        { id: 'vhs_pcr', rotulo: 'VHS de 50 mm/h ou mais, ou PCR de 10 mg/L ou mais (maior valor)', tipo: 'sim_nao', pontos: 3 },
        { id: 'biopsia_us', rotulo: 'Biópsia de artéria temporal positiva ou sinal do halo no ultrassom da temporal', tipo: 'sim_nao', pontos: 5 },
        { id: 'axilar', rotulo: 'Acometimento bilateral das artérias axilares em imagem', tipo: 'sim_nao', pontos: 2 },
        { id: 'pet', rotulo: 'Atividade em toda a aorta no PET com FDG', tipo: 'sim_nao', pontos: 2 },
    ],
    pontuacaoMaxima: 25,
    desvios: [
        { quando: (v) => !(Number(v.idade) >= 50), ocultarTotal: true, faixa: { rotulo: 'Critério obrigatório ausente (50 anos ou mais)', interpretacao: 'Idade abaixo de 50 anos: os critérios não classificam como arterite de células gigantes.' } },
    ],
    faixas: [
        { de: 0, rotulo: 'Não classificado como arterite de células gigantes (abaixo de 6)', interpretacao: 'Pontuação abaixo de 6: não atinge o corte de classificação.' },
        { de: 6, rotulo: 'Classificado como arterite de células gigantes (6 ou mais)', interpretacao: 'Pontuação de 6 ou mais: atinge o corte de classificação.' },
    ],
    cid10Sugeridos: ['M31.6'],
    fontes: [
        { citacao: 'Ponte C et al. 2022 American College of Rheumatology/EULAR classification criteria for giant cell arteritis. Arthritis Rheumatol 2022;74(12):1881-1889.', link: 'https://doi.org/10.1002/art.42325' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios de classificação publicados pelo ACR/EULAR; rótulos e textos escritos com palavras próprias.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'pesos', rotulo: 'Pesos dos critérios', descricao: 'Vieram do resumo; conferir na tabela do critério ACR/EULAR.' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { idade: '45', biopsia_us: true, vhs_pcr: true }, total: 8, faixa: 'Critério obrigatório ausente (50 anos ou mais)' },
        { valores: { idade: '70', cefaleia: true, vhs_pcr: true }, total: 5, faixa: 'Não classificado como arterite de células gigantes (abaixo de 6)' },
        { valores: { idade: '70', cefaleia: true, couro: true, vhs_pcr: true }, total: 7, faixa: 'Classificado como arterite de células gigantes (6 ou mais)' },
        { valores: { idade: '50', biopsia_us: true, rigidez: true }, total: 7, faixa: 'Classificado como arterite de células gigantes (6 ou mais)' },
    ],
};
