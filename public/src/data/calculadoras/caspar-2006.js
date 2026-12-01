// Critérios CASPAR (ClASsification criteria for Psoriatic ARthritis, 2006) para artrite psoriásica. Texto próprio. Status: a conferir.
export default {
    id: 'caspar-2006',
    nome: 'Artrite psoriásica: critérios CASPAR 2006',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar artrite psoriásica em quem já tem doença inflamatória articular (articulação, coluna ou êntese): são necessários 3 ou mais pontos.',
    populacao: 'Pessoas com doença inflamatória articular, da coluna ou das êntese, avaliadas por reumatologista ou com suspeita de artrite psoriásica.',
    naoUsarSe: [
        'São critérios de classificação, não de diagnóstico.',
        'A doença inflamatória articular (articulação, coluna ou êntese) é condição de entrada: sem ela, os critérios não se aplicam.',
        'Foram validados em pessoas já avaliadas por reumatologista; em doença inicial a sensibilidade é menor.',
    ],
    campos: [
        { id: 'entrada', rotulo: 'Entrada: doença inflamatória articular (articulação periférica, coluna ou êntese), segundo o médico', tipo: 'sim_nao', pontos: 0 },
        { id: 'psoriase', rotulo: 'Psoríase (marque a situação que vale: só conta uma)', tipo: 'escolha', padrao: 'nenhuma', dica: 'Atual: lesão de pele ou couro cabeludo vista por reumatologista ou dermatologista. Passada: história referida pela pessoa, pelo médico de família, dermatologista ou reumatologista. Familiar: psoríase em parente de primeiro ou segundo grau, referida pela pessoa. Passada só vale se não há psoríase atual; familiar só vale se não há atual nem passada.', opcoes: [
            { valor: 'nenhuma', rotulo: 'Nenhuma destas', pontos: 0 },
            { valor: 'atual', rotulo: 'Psoríase atual', pontos: 2 },
            { valor: 'passada', rotulo: 'História pessoal de psoríase (sem lesão atual)', pontos: 1 },
            { valor: 'familiar', rotulo: 'História familiar de psoríase (sem psoríase atual nem passada)', pontos: 1 },
        ] },
        { id: 'unhas', rotulo: 'Distrofia ungueal típica de psoríase (onicólise, pontilhado, hiperceratose) no exame atual', tipo: 'sim_nao', pontos: 1 },
        { id: 'fr', rotulo: 'Fator reumatoide negativo (por qualquer método exceto látex; de preferência ELISA ou nefelometria)', tipo: 'sim_nao', pontos: 1 },
        { id: 'dactilite', rotulo: 'Dactilite: edema do dedo inteiro (atual) ou história de dactilite registrada por reumatologista', tipo: 'sim_nao', pontos: 1 },
        { id: 'osso', rotulo: 'Formação óssea justa-articular na radiografia de mão ou pé (ossificação mal definida perto da margem articular, exceto osteófito)', tipo: 'sim_nao', pontos: 1 },
    ],
    pontuacaoMaxima: 6,
    desvios: [
        { quando: (v) => !v.entrada, ocultarTotal: true, faixa: { rotulo: 'Entrada não atendida (doença inflamatória articular)', interpretacao: 'Sem doença inflamatória articular, da coluna ou das êntese, os critérios CASPAR não se aplicam.' } },
    ],
    faixas: [
        { de: 0, rotulo: 'Não classificado como artrite psoriásica (abaixo de 3)', interpretacao: 'Pontuação abaixo de 3: não atinge o corte do CASPAR.' },
        { de: 3, rotulo: 'Classificado como artrite psoriásica (3 ou mais)', interpretacao: 'Pontuação de 3 ou mais com doença inflamatória articular: atinge o corte do CASPAR (sensibilidade de 91,4% e especificidade de 98,7% no estudo original).' },
    ],
    cid10Sugeridos: ['L40.5', 'M07.3'],
    fontes: [
        { citacao: 'Taylor W et al. Classification criteria for psoriatic arthritis: development of new criteria from a large international study. Arthritis Rheum 2006;54(8):2665-2673.', link: 'https://doi.org/10.1002/art.21972' },
    ],
    versao: '1', atualizadoEm: '2026-12-01',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios de classificação publicados no artigo original; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { psoriase: 'atual', unhas: true, fr: true }, total: 4, faixa: 'Entrada não atendida (doença inflamatória articular)' },
        { valores: { entrada: true, psoriase: 'familiar', fr: true }, total: 2, faixa: 'Não classificado como artrite psoriásica (abaixo de 3)' },
        { valores: { entrada: true, psoriase: 'atual', fr: true }, total: 3, faixa: 'Classificado como artrite psoriásica (3 ou mais)' },
        { valores: { entrada: true, psoriase: 'passada', dactilite: true, osso: true }, total: 3, faixa: 'Classificado como artrite psoriásica (3 ou mais)' },
        { valores: { entrada: true, psoriase: 'atual', unhas: true, fr: true, dactilite: true, osso: true }, total: 6, faixa: 'Classificado como artrite psoriásica (3 ou mais)' },
    ],
};
