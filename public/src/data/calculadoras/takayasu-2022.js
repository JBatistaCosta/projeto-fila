// Critérios de classificação da arterite de Takayasu ACR/EULAR 2022. Texto próprio. Status: a conferir.
export default {
    id: 'takayasu-2022',
    nome: 'Arterite de Takayasu: critérios ACR/EULAR 2022',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar arterite de Takayasu em quem tem até 60 anos e vasculite de grandes vasos na imagem.',
    populacao: 'Pessoas com diagnóstico de vasculite de grandes vasos, até 60 anos ao diagnóstico.',
    naoUsarSe: [
        'São critérios de classificação, não de diagnóstico.',
        'É preciso antes excluir outras vasculites e imitadores.',
        'Exigem evidência de vasculite de grandes vasos em exame de imagem.',
    ],
    campos: [
        { id: 'idade', rotulo: 'Idade ao diagnóstico', tipo: 'numero', unidade: 'anos', min: 0, max: 120, passo: 1, doPaciente: 'idade', dica: 'Obrigatório: 60 anos ou menos.' },
        { id: 'imagem', rotulo: 'Evidência de vasculite de grandes vasos na imagem (obrigatório)', tipo: 'sim_nao', pontos: 0 },
        { id: 'feminino', rotulo: 'Sexo feminino', tipo: 'sim_nao', pontos: 1 },
        { id: 'angina', rotulo: 'Angina ou dor cardíaca isquêmica', tipo: 'sim_nao', pontos: 2 },
        { id: 'claudicacao', rotulo: 'Claudicação de membro superior ou inferior', tipo: 'sim_nao', pontos: 2 },
        { id: 'sopro', rotulo: 'Sopro arterial', tipo: 'sim_nao', pontos: 2 },
        { id: 'pulso_ms', rotulo: 'Pulso reduzido em membro superior', tipo: 'sim_nao', pontos: 2 },
        { id: 'carotida', rotulo: 'Pulso reduzido ou dor à palpação de artéria carótida', tipo: 'sim_nao', pontos: 2 },
        { id: 'pa_dif', rotulo: 'Diferença de pressão sistólica entre os braços de 20 mmHg ou mais', tipo: 'sim_nao', pontos: 1 },
        { id: 'territorios', rotulo: 'Número de territórios arteriais acometidos na imagem', tipo: 'escolha', padrao: '0', opcoes: [{ valor: '0', rotulo: 'Nenhum', pontos: 0 }, { valor: '1', rotulo: '1 território', pontos: 1 }, { valor: '2', rotulo: '2 territórios', pontos: 2 }, { valor: '3', rotulo: '3 ou mais territórios', pontos: 3 }] },
        { id: 'pareadas', rotulo: 'Acometimento simétrico de artérias pareadas', tipo: 'sim_nao', pontos: 1 },
        { id: 'aorta_renal', rotulo: 'Aorta abdominal com acometimento renal ou mesentérico', tipo: 'sim_nao', pontos: 3 },
    ],
    pontuacaoMaxima: 19,
    desvios: [
        { quando: (v) => !(Number(v.idade) <= 60) || !v.imagem || v.idade === '' || v.idade == null, ocultarTotal: true, faixa: { rotulo: 'Critérios obrigatórios ausentes', interpretacao: 'É preciso ter 60 anos ou menos e vasculite de grandes vasos na imagem para aplicar os critérios.' } },
    ],
    faixas: [
        { de: 0, rotulo: 'Não classificado como arterite de Takayasu (abaixo de 5)', interpretacao: 'Pontuação abaixo de 5: não atinge o corte de classificação.' },
        { de: 5, rotulo: 'Classificado como arterite de Takayasu (5 ou mais)', interpretacao: 'Pontuação de 5 ou mais: atinge o corte de classificação.' },
    ],
    notas: [
        'Os 9 territórios considerados são: aorta torácica, aorta abdominal, carótidas direita e esquerda, subclávias direita e esquerda, artéria mesentérica e artérias renais direita e esquerda.',
        'A correspondência 1, 2 e 3 ou mais territórios = 1, 2 e 3 pontos precisa ser conferida na tabela do artigo (o resumo diz "+1 a +3").',
    ],
    cid10Sugeridos: ['M31.4'],
    fontes: [
        { citacao: 'Grayson PC et al. 2022 American College of Rheumatology/EULAR classification criteria for Takayasu arteritis. Arthritis Rheumatol 2022;74(12):1872-1880.', link: 'https://doi.org/10.1002/art.42324' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios de classificação publicados pelo ACR/EULAR; rótulos e textos escritos com palavras próprias.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'territorios', rotulo: 'Territórios vasculares (+1/+2/+3)', descricao: 'Pesos vieram do resumo; as tabelas do critério são imagens.' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { idade: '65', imagem: true, sopro: true }, total: 2, faixa: 'Critérios obrigatórios ausentes' },
        { valores: { idade: '30', sopro: true, feminino: true }, total: 3, faixa: 'Critérios obrigatórios ausentes' },
        { valores: { idade: '30', imagem: true, feminino: true, sopro: true }, total: 3, faixa: 'Não classificado como arterite de Takayasu (abaixo de 5)' },
        { valores: { idade: '30', imagem: true, feminino: true, sopro: true, territorios: '2' }, total: 5, faixa: 'Classificado como arterite de Takayasu (5 ou mais)' },
        { valores: { idade: '40', imagem: true, aorta_renal: true, territorios: '3', pareadas: true }, total: 7, faixa: 'Classificado como arterite de Takayasu (5 ou mais)' },
    ],
};
