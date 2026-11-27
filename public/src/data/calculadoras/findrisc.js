// FINDRISC: risco de diabetes tipo 2 em 10 anos (questionário da Diretriz SBD 2026, Figura 1). Texto próprio. Status: a conferir.
export function pontosFindrisc(v) {
    const idade = Number(v.idade), imc = Number(v.imc), cintura = Number(v.cintura);
    const pIdade = idade < 45 ? 0 : idade <= 54 ? 2 : idade <= 64 ? 3 : 4;
    const pImc = imc < 25 ? 0 : imc <= 30 ? 1 : 3;
    const pCintura = v.sexo === 'F' ? (cintura < 80 ? 0 : cintura <= 88 ? 3 : 4) : (cintura < 94 ? 0 : cintura <= 102 ? 3 : 4);
    const pAtiv = v.ativ === 'sim' ? 0 : 2;
    const pDieta = v.dieta === 'todos' ? 0 : 1;
    const pHas = v.has ? 2 : 0;
    const pGlic = v.glicemiaAlta ? 5 : 0;
    const pFam = v.familia === 'primeiro' ? 5 : v.familia === 'outro' ? 3 : 0;
    return pIdade + pImc + pCintura + pAtiv + pDieta + pHas + pGlic + pFam;
}

export default {
    id: 'findrisc',
    nome: 'FINDRISC (risco de diabetes tipo 2 em 10 anos)',
    tipo: 'formula',
    especialidades: ['endocrinologia', 'clinica_medica'],
    finalidade: 'Estimar o risco de desenvolver diabetes tipo 2 em 10 anos por um questionário de 8 perguntas (pontuação de 0 a 26).',
    populacao: 'Adultos sem diagnóstico de diabetes. A diretriz da SBD usa o FINDRISC para decidir o rastreamento de diabetes tipo 2.',
    naoUsarSe: [
        'Não usar em quem já tem diabetes.',
        'Circunferência da cintura medida abaixo das costelas, geralmente na altura do umbigo.',
        'O risco em 10 anos vem do estudo original finlandês; pode não refletir a população brasileira.',
    ],
    campos: [
        { id: 'idade', rotulo: 'Idade', tipo: 'numero', unidade: 'anos', min: 18, max: 110, passo: 1, doPaciente: 'idade' },
        { id: 'sexo', rotulo: 'Sexo', tipo: 'escolha', doPaciente: 'sexo', opcoes: [{ valor: 'M', rotulo: 'Masculino', pontos: 0 }, { valor: 'F', rotulo: 'Feminino', pontos: 0 }] },
        { id: 'imc', rotulo: 'IMC', tipo: 'numero', unidade: 'kg/m²', min: 12, max: 80, passo: 0.1 },
        { id: 'cintura', rotulo: 'Circunferência da cintura', tipo: 'numero', unidade: 'cm', min: 40, max: 200, passo: 1 },
        { id: 'ativ', rotulo: 'Pratica pelo menos 30 minutos de atividade física por dia?', tipo: 'escolha', opcoes: [{ valor: 'sim', rotulo: 'Sim', pontos: 0 }, { valor: 'nao', rotulo: 'Não', pontos: 0 }] },
        { id: 'dieta', rotulo: 'Com que frequência come legumes, verduras, frutas ou grãos?', tipo: 'escolha', opcoes: [{ valor: 'todos', rotulo: 'Todos os dias', pontos: 0 }, { valor: 'nem', rotulo: 'Não todos os dias', pontos: 0 }] },
        { id: 'has', rotulo: 'Já tomou regularmente remédio para pressão alta', tipo: 'sim_nao', pontos: 0 },
        { id: 'glicemiaAlta', rotulo: 'Já teve glicose alta no sangue (exame de rotina, doença, gravidez)', tipo: 'sim_nao', pontos: 0 },
        { id: 'familia', rotulo: 'Familiar diagnosticado com diabetes (tipo 1 ou 2)', tipo: 'escolha', padrao: 'nao', opcoes: [{ valor: 'nao', rotulo: 'Não', pontos: 0 }, { valor: 'outro', rotulo: 'Sim: avós, tia, tio ou primo de 1º grau', pontos: 0 }, { valor: 'primeiro', rotulo: 'Sim: pai, mãe, irmão, irmã ou filho', pontos: 0 }] },
    ],
    calcular: (v) => pontosFindrisc(v),
    casasDecimais: 0,
    unidadeResultado: 'pontos (de 26)',
    faixas: [
        { de: 0, rotulo: 'Risco baixo', interpretacao: 'Menos de 7 pontos: cerca de 1 em cada 100 pessoas desenvolverá diabetes em 10 anos.',
            recomendacao: 'Se glicemia de jejum menor que 100 mg/dL e HbA1c menor que 5,7%, com menos de 3 fatores de risco, não são recomendados testes adicionais; reavaliar o rastreamento em 3 anos.' },
        { de: 7, rotulo: 'Risco levemente elevado', interpretacao: '7 a 11 pontos: cerca de 1 em cada 25 pessoas desenvolverá diabetes em 10 anos.',
            recomendacao: 'Se glicemia de jejum menor que 100 mg/dL e HbA1c menor que 5,7%, com menos de 3 fatores de risco, não são recomendados testes adicionais; reavaliar o rastreamento em 3 anos.' },
        { de: 12, rotulo: 'Risco moderado', interpretacao: '12 a 14 pontos: cerca de 1 em cada 6 pessoas desenvolverá diabetes em 10 anos.',
            recomendacao: 'Se glicemia de jejum menor que 100 mg/dL e HbA1c menor que 5,7%, com menos de 3 fatores de risco, não são recomendados testes adicionais; reavaliar o rastreamento em 3 anos.' },
        { de: 15, rotulo: 'Risco alto', interpretacao: '15 a 20 pontos: cerca de 1 em cada 3 pessoas desenvolverá diabetes em 10 anos.',
            recomendacao: 'FINDRISC alto indica rastreamento de diabetes tipo 2 (glicemia de jejum e/ou HbA1c). Com jejum menor que 100 mg/dL e HbA1c menor que 5,7%, realizar TTGO de 1 hora; com exames normais, reavaliar em 12 meses.' },
        { de: 21, rotulo: 'Risco muito alto', interpretacao: 'Mais de 20 pontos: cerca de 1 em cada 2 pessoas desenvolverá diabetes em 10 anos.',
            recomendacao: 'FINDRISC muito alto indica rastreamento de diabetes tipo 2 (glicemia de jejum e/ou HbA1c). Com jejum menor que 100 mg/dL e HbA1c menor que 5,7%, realizar TTGO de 1 hora; com exames normais, reavaliar em 12 meses.' },
    ],
    recomendacoesFonte: 'Diretriz da SBD 2026, Diagnóstico de diabetes mellitus: recomendações R6, R9 a R12 e Tabela 3.',
    notas: [
        'Pontuação (Figura 1 da diretriz): idade 0 (menos de 45), 2 (45 a 54), 3 (55 a 64), 4 (65 ou mais); IMC 0 (menos de 25), 1 (25 a 30), 3 (mais de 30); cintura, homens 0 (menos de 94), 3 (94 a 102), 4 (mais de 102), mulheres 0 (menos de 80), 3 (80 a 88), 4 (mais de 88); sem atividade física diária 2; não come vegetais, frutas ou grãos todo dia 1; remédio para pressão 2; glicose alta já relatada 5; familiar de 1º grau 5 ou outro familiar 3.',
        'Classificação da diretriz: menor que 7 baixo, 7 a 11 levemente elevado, 12 a 14 moderado, 15 a 20 alto, mais de 20 muito alto.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Sociedade Brasileira de Diabetes. Diagnóstico de diabetes mellitus. Diretriz da SBD, edição 2026. DOI 10.29327/5412848.2024-1.', link: 'https://diretriz.diabetes.org.br/' },
        { citacao: 'Lindström J, Tuomilehto J. The Diabetes Risk Score: a practical tool to predict type 2 diabetes risk. Diabetes Care. 2003;26(3):725-731.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=The+Diabetes+Risk+Score+a+practical+tool+to+predict+type+2+diabetes+risk+Lindstrom' },
    ],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Questionário publicado; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { idade: '40', sexo: 'F', imc: '22', cintura: '70', ativ: 'sim', dieta: 'todos', has: false, glicemiaAlta: false, familia: 'nao' }, valor: 0, faixa: 'Risco baixo' },
        { valores: { idade: '66', sexo: 'M', imc: '31', cintura: '104', ativ: 'nao', dieta: 'nem', has: true, glicemiaAlta: true, familia: 'primeiro' }, valor: 26, faixa: 'Risco muito alto' },
        { valores: { idade: '50', sexo: 'F', imc: '27', cintura: '85', ativ: 'nao', dieta: 'todos', has: false, glicemiaAlta: false, familia: 'outro' }, valor: 11, faixa: 'Risco levemente elevado' },
    ],
};
