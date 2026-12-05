// Critérios ACR/EULAR 2023 para doença por deposição de pirofosfato de cálcio (CPPD). Pesos conferidos na Tabela 2 do artigo oficial (PDF do ACR). Texto próprio. Status: a conferir.
const op = (valor, rotulo, pontos) => ({ valor, rotulo, pontos });
export default {
    id: 'cppd-2023',
    nome: 'Doença por deposição de pirofosfato de cálcio (CPPD): critérios ACR/EULAR 2023',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar CPPD: entrada (dor, edema ou sensibilidade articular), exclusão, critérios suficientes (síndrome do dente coroado ou cristais de CPP no líquido sinovial) ou soma de pontos acima de 56.',
    populacao: 'Pessoas que já tiveram pelo menos um episódio de dor, edema ou sensibilidade articular e cujos sintomas não são mais bem explicados por outra doença.',
    naoUsarSe: [
        'São critérios de classificação, não de diagnóstico.',
        'Se todos os sintomas são mais bem explicados por outra condição (artrite reumatoide, gota, artrite psoriásica, artrose etc.), o caso é excluído.',
        'Sem critério suficiente, é preciso ter imagem (radiografia, ultrassom, TC ou TC de dupla energia) de pelo menos uma articulação periférica sintomática.',
        'Só pontua o que ocorreu em algum momento da vida; em cada domínio conta apenas o item de maior peso.',
    ],
    campos: [
        { id: 'entrada', rotulo: 'Entrada: já teve pelo menos um episódio de dor, edema ou sensibilidade articular', tipo: 'sim_nao', pontos: 0, dica: 'Em articulação periférica ou, na síndrome do dente coroado, em articulação axial (C1/C2).' },
        { id: 'exclusao', rotulo: 'Exclusão: todos os sintomas são mais bem explicados por outra condição (artrite reumatoide, gota, artrite psoriásica, artrose etc.)', tipo: 'sim_nao', pontos: 0 },
        { id: 'coroado', rotulo: 'Suficiente: síndrome do dente coroado (quadro clínico e imagem típicos, os dois juntos)', tipo: 'sim_nao', pontos: 0, dica: 'Clínico: dor cervical alta intensa de início agudo ou subagudo, inflamação elevada, rotação limitada, muitas vezes febre (afastar polimialgia reumática e meningite). Imagem: calcificações lineares retro-odontoides na TC (ou índice de dupla energia entre 0,016 e 0,036).' },
        { id: 'cristais', rotulo: 'Suficiente: cristais de CPP no líquido sinovial de articulação com dor, edema ou sensibilidade', tipo: 'sim_nao', pontos: 0, dica: 'Também vale a demonstração de cristais de CPP em biópsia do tecido articular, desde que o caso não seja excluído (por exemplo, condrocalcinose em artrose terminal não conta se a artrose explica tudo).' },
        { id: 'imagem', rotulo: 'Fez imagem (radiografia, ultrassom, TC ou TC de dupla energia) de pelo menos uma articulação periférica sintomática', tipo: 'sim_nao', pontos: 0 },
        { id: 'idade', rotulo: 'A. Idade de início dos sintomas articulares', tipo: 'escolha', padrao: 'ate60', opcoes: [
            op('ate60', '60 anos ou menos', 0), op('mais60', 'Mais de 60 anos', 4),
        ] },
        { id: 'curso', rotulo: 'B. Curso e tipo de artrite inflamatória', tipo: 'escolha', padrao: 'nenhuma', dica: 'Artrite persistente: edema com dor e/ou calor em 1 ou mais articulações, em curso. Episódio típico: início agudo ou piora aguda de dor com edema e/ou calor, que resolve com ou sem tratamento.', opcoes: [
            op('nenhuma', 'Sem artrite persistente nem episódio típico', 0),
            op('persistente', 'Artrite inflamatória persistente', 9),
            op('um', 'Um episódio típico de artrite aguda', 12),
            op('varios', 'Mais de um episódio típico de artrite aguda', 16),
        ] },
        { id: 'sitio', rotulo: 'C. Articulações dos episódios típicos (conta só o maior item)', tipo: 'escolha', padrao: 'nenhum', opcoes: [
            op('nenhum', 'Nenhum episódio típico', 0),
            op('mtp1', 'Primeira metatarsofalângica', -6),
            op('outras', 'Articulação periférica que não seja punho, joelho nem primeira metatarsofalângica', 5),
            op('punho', 'Punho', 8),
            op('joelho', 'Joelho', 9),
        ] },
        { id: 'metab', rotulo: 'D. Doença metabólica associada', tipo: 'escolha', padrao: 'nao', dica: 'Hemocromatose hereditária, hiperparatireoidismo primário, hipomagnesemia, síndrome de Gitelman, hipofosfatasia ou história familiar de CPPD.', opcoes: [
            op('nao', 'Nenhuma', 0), op('sim', 'Presente', 6),
        ] },
        { id: 'liquido', rotulo: 'E. Análise de cristais no líquido sinovial de articulação sintomática', tipo: 'escolha', padrao: 'naofeito', dica: 'A análise deve ser feita por pessoa treinada em microscopia de luz polarizada compensada.', opcoes: [
            op('naofeito', 'Não realizada', 0),
            op('aus1', 'Cristais de CPP ausentes em 1 ocasião', -1),
            op('aus2', 'Cristais de CPP ausentes em 2 ou mais ocasiões', -7),
        ] },
        { id: 'artrose', rotulo: 'F. Artrose de mão/punho na imagem (presente se Kellgren/Lawrence 2 ou mais)', tipo: 'escolha', padrao: 'nada', opcoes: [
            op('nada', 'Nenhum dos achados abaixo ou sem imagem de mão/punho', 0),
            op('radiocarpica', 'Artrose radiocárpica bilateral', 2),
            op('mcf', '2 ou mais destes: artrose escafo-trapézio-trapezoide sem artrose da 1ª carpometacarpal; 2ª MCF; 3ª MCF', 7),
        ] },
        { id: 'imgsint', rotulo: 'G. Imagem com CPPD em articulação periférica sintomática (calcificação de fibrocartilagem ou cartilagem hialina; não vale sinóvia, cápsula nem tendão)', tipo: 'escolha', padrao: 'nada_rx', opcoes: [
            op('nada_rx', 'Nenhuma na radiografia (e ultrassom, TC e dupla energia não feitos)', 0),
            op('nada_outras', 'Nenhuma em ultrassom, TC ou dupla energia (e ausente na radiografia ou radiografia não feita)', -4),
            op('presente', 'Presente em radiografia, ultrassom, TC ou dupla energia', 16),
        ] },
        { id: 'numart', rotulo: 'H. Número de articulações periféricas com CPPD em qualquer imagem, com ou sem sintomas', tipo: 'escolha', padrao: 'nenhuma', opcoes: [
            op('nenhuma', 'Nenhuma', 0), op('uma', '1', 16), op('duas', '2 a 3', 23), op('quatro', '4 ou mais', 25),
        ] },
    ],
    pontuacaoMaxima: 83,
    pontuacaoMinima: -17,
    desvios: [
        { quando: (v) => !v.entrada, ocultarTotal: true, faixa: { rotulo: 'Entrada não atendida', interpretacao: 'É preciso ter tido pelo menos um episódio de dor, edema ou sensibilidade articular.' } },
        { quando: (v) => !!v.exclusao, ocultarTotal: true, faixa: { rotulo: 'Excluído: sintomas mais bem explicados por outra condição', interpretacao: 'Se todos os sintomas são mais bem explicados por outra doença, o caso não é classificado como CPPD.' } },
        { quando: (v) => !!v.coroado || !!v.cristais, ocultarTotal: true, faixa: { rotulo: 'Classificado como CPPD por critério suficiente', interpretacao: 'Síndrome do dente coroado ou cristais de CPP no líquido sinovial classificam como CPPD sem somar pontos.' } },
        { quando: (v) => !v.imagem, ocultarTotal: true, faixa: { rotulo: 'Sem imagem de articulação periférica sintomática', interpretacao: 'Sem critério suficiente, os critérios exigem imagem (radiografia, ultrassom, TC ou dupla energia) de pelo menos uma articulação periférica sintomática. Não é possível classificar.' } },
        { quando: (v, p, t) => t > 56, faixa: { rotulo: 'Classificado como CPPD (mais de 56 pontos)', interpretacao: 'Soma acima de 56 pontos. No artigo, os critérios tiveram sensibilidade de 92,2% e especificidade de 87,9% na derivação, e de 99,2% e 92,5% na validação.' } },
        { quando: () => true, faixa: { rotulo: 'Não classificado como CPPD (56 pontos ou menos)', interpretacao: 'A soma não passa de 56 pontos e não há critério suficiente.' } },
    ],
    faixas: [
        { de: -17, rotulo: 'Não classificado (56 pontos ou menos)', interpretacao: 'A soma não passa de 56 pontos.' },
        { de: 57, rotulo: 'Classificado (mais de 56 pontos)', interpretacao: 'A soma passa de 56 pontos.' },
    ],
    cid10Sugeridos: ['M11.2', 'M11.1'],
    fontes: [
        { citacao: 'Abhishek A et al. 2023 ACR/EULAR classification criteria for calcium pyrophosphate deposition disease. Arthritis Rheumatol 2023;75(10):1703-1713.', link: 'https://doi.org/10.1002/art.42619' },
    ],
    versao: '1', atualizadoEm: '2026-12-04',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios de classificação publicados pelo ACR/EULAR; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    revisao: [
        { id: 'pesos', rotulo: 'Pesos dos domínios A a H', descricao: 'Pesos lidos na Tabela 2 do artigo oficial (PDF do ACR). Conferir cada nível contra a tabela.' },
        { id: 'suficientes', rotulo: 'Critérios suficientes e imagem exigida', descricao: 'Os critérios suficientes e a exigência de imagem seguem as notas da Tabela 2; conferir o texto das notas (síndrome do dente coroado, biópsia).' },
    ],
    casosTeste: [
        { valores: { exclusao: true }, total: 0, faixa: 'Entrada não atendida' },
        { valores: { entrada: true, exclusao: true }, total: 0, faixa: 'Excluído: sintomas mais bem explicados por outra condição' },
        { valores: { entrada: true, cristais: true }, total: 0, faixa: 'Classificado como CPPD por critério suficiente' },
        { valores: { entrada: true, coroado: true }, total: 0, faixa: 'Classificado como CPPD por critério suficiente' },
        { valores: { entrada: true, curso: 'varios', sitio: 'joelho' }, total: 25, faixa: 'Sem imagem de articulação periférica sintomática' },
        { valores: { entrada: true, imagem: true, idade: 'mais60', curso: 'varios', sitio: 'joelho', imgsint: 'presente', numart: 'duas' }, total: 68, faixa: 'Classificado como CPPD (mais de 56 pontos)' },
        { valores: { entrada: true, imagem: true, curso: 'um', sitio: 'mtp1', imgsint: 'presente', numart: 'uma' }, total: 38, faixa: 'Não classificado como CPPD (56 pontos ou menos)' },
        { valores: { entrada: true, imagem: true, curso: 'um', sitio: 'punho', metab: 'sim', imgsint: 'presente', numart: 'uma' }, total: 58, faixa: 'Classificado como CPPD (mais de 56 pontos)' },
        { valores: { entrada: true, imagem: true, idade: 'mais60', curso: 'varios', sitio: 'joelho', metab: 'sim', liquido: 'aus2', imgsint: 'presente', numart: 'duas' }, total: 67, faixa: 'Classificado como CPPD (mais de 56 pontos)' },
    ],
};
