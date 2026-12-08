// Classificação de Gustilo-Anderson para fraturas expostas. Texto próprio. Status: a conferir.
export default {
    id: 'gustilo-anderson',
    nome: 'Fratura exposta: classificação de Gustilo-Anderson',
    tipo: 'escore',
    especialidades: ['ortopedia', 'urgencia', 'cirurgia'],
    finalidade: 'Classificar a fratura exposta em tipos I, II, IIIA, IIIB ou IIIC pelo tamanho da ferida, lesão de partes moles, energia do trauma e lesão arterial.',
    populacao: 'Pacientes com fratura exposta de osso longo.',
    naoUsarSe: [
        'A classificação definitiva costuma ser feita no centro cirúrgico, após o desbridamento; a avaliação inicial pode mudar.',
        'A concordância entre examinadores é só de pobre a moderada (cerca de 60%).',
        'Tipo e grau não dizem a conduta: antibiótico, tempo até o desbridamento e cobertura seguem protocolo do serviço e decisão do médico (esta calculadora só classifica).',
    ],
    campos: [
        { id: 'arterial', rotulo: 'Lesão arterial que exige reparo', tipo: 'sim_nao', pontos: 0, dica: 'Define o tipo IIIC, independente do grau de lesão das partes moles.' },
        { id: 'perdaPartesMoles', rotulo: 'Perda extensa de partes moles com descolamento do periósteo e osso exposto (em geral com contaminação importante)', tipo: 'sim_nao', pontos: 0 },
        { id: 'altaEnergia', rotulo: 'Trauma de alta energia (por exemplo arma de fogo, lesão em fazenda) ou laceração extensa, retalhos ou descolamentos, com cobertura de partes moles ainda adequada', tipo: 'sim_nao', pontos: 0 },
        { id: 'ferida', rotulo: 'Tamanho da ferida', tipo: 'escolha', padrao: 'menor1', opcoes: [
            { valor: 'menor1', rotulo: 'Menor que 1 cm, ferida limpa', pontos: 0 },
            { valor: '1a10', rotulo: 'De 1 cm a menos de 10 cm, sem lesão extensa de partes moles, retalhos ou avulsões', pontos: 0 },
            { valor: 'maior10', rotulo: '10 cm ou mais, ou com lesão extensa de partes moles', pontos: 0 },
        ] },
    ],
    pontuacaoMaxima: 0,
    desvios: [
        { quando: (v) => !!v.arterial, ocultarTotal: true, faixa: { rotulo: 'Tipo IIIC', interpretacao: 'Fratura exposta com lesão arterial que exige reparo, qualquer que seja o dano às partes moles. Pior prognóstico: no estudo original, 42% de sepse da ferida e 42% de amputação.' } },
        { quando: (v) => !!v.perdaPartesMoles, ocultarTotal: true, faixa: { rotulo: 'Tipo IIIB', interpretacao: 'Perda extensa de partes moles com descolamento do periósteo e exposição óssea, em geral com contaminação maciça; costuma precisar de cobertura (retalho). No estudo original, 52% de sepse da ferida e 16% de amputação.' } },
        { quando: (v) => !!v.altaEnergia || v.ferida === 'maior10', ocultarTotal: true, faixa: { rotulo: 'Tipo IIIA', interpretacao: 'Laceração ou retalhos extensos, ou trauma de alta energia (qualquer tamanho de ferida), com cobertura óssea adequada. No estudo original, 4% de sepse da ferida e nenhuma amputação.' } },
        { quando: (v) => v.ferida === '1a10', ocultarTotal: true, faixa: { rotulo: 'Tipo II', interpretacao: 'Ferida de 1 cm a menos de 10 cm sem lesão extensa de partes moles.' } },
        { quando: () => true, ocultarTotal: true, faixa: { rotulo: 'Tipo I', interpretacao: 'Ferida limpa menor que 1 cm, em geral por perfuração de dentro para fora e baixa energia.' } },
    ],
    faixas: [
        { de: 0, rotulo: 'Tipo I', interpretacao: 'Ferida limpa menor que 1 cm.' },
    ],
    cid10Sugeridos: ['S72', 'S82', 'S42', 'S52'],
    fontes: [
        { citacao: 'Gustilo RB, Mendoza RM, Williams DN. Problems in the management of type III (severe) open fractures: a new classification of type III open fractures. J Trauma 1984;24(8):742-746.', link: 'https://pubmed.ncbi.nlm.nih.gov/6471139/' },
        { citacao: 'Gustilo open fracture classification (descrição dos tipos I e II e da confiabilidade entre examinadores).', link: 'https://en.wikipedia.org/wiki/Gustilo_open_fracture_classification' },
    ],
    versao: '1', atualizadoEm: '2026-12-08',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Classificação publicada; textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: {}, total: 0, faixa: 'Tipo I' },
        { valores: { ferida: '1a10' }, total: 0, faixa: 'Tipo II' },
        { valores: { ferida: '1a10', altaEnergia: true }, total: 0, faixa: 'Tipo IIIA' },
        { valores: { ferida: 'maior10' }, total: 0, faixa: 'Tipo IIIA' },
        { valores: { perdaPartesMoles: true, altaEnergia: true }, total: 0, faixa: 'Tipo IIIB' },
        { valores: { arterial: true, perdaPartesMoles: true }, total: 0, faixa: 'Tipo IIIC' },
    ],
};
