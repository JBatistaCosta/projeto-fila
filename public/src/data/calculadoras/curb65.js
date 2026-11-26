// CURB-65 (gravidade da pneumonia adquirida na comunidade). Texto próprio. Status: a conferir.
export default {
    id: 'curb65',
    nome: 'CURB-65',
    tipo: 'escore',
    especialidades: ['clinica_medica', 'urgencia'],
    finalidade: 'Estimar o risco de morte em 30 dias de quem tem pneumonia adquirida na comunidade, para apoiar a decisão sobre o local de tratamento.',
    populacao: 'Adultos com diagnóstico de pneumonia adquirida na comunidade.',
    naoUsarSe: ['Não vale para pneumonia hospitalar nem para quem já está em tratamento intensivo.', 'Não considera outras doenças, saturação, condição social ou capacidade de usar medicação oral: o julgamento clínico continua necessário.'],
    campos: [
        { id: 'confusao', rotulo: 'Confusão mental nova (desorientação)', tipo: 'sim_nao', pontos: 1 },
        { id: 'ureia', rotulo: 'Ureia acima de 7 mmol/L (cerca de 42 mg/dL de ureia, ou nitrogênio ureico acima de 19 mg/dL)', tipo: 'sim_nao', pontos: 1 },
        { id: 'fr', rotulo: 'Frequência respiratória', tipo: 'numero', unidade: 'irpm', min: 4, max: 80, regra: { cmp: '>=', valor: 30, pontos: 1 }, dica: 'Ponto se for 30 ou mais.' },
        { id: 'pa', rotulo: 'Pressão sistólica abaixo de 90 mmHg ou diastólica de 60 mmHg ou menos', tipo: 'sim_nao', pontos: 1 },
        { id: 'idade', rotulo: 'Idade', tipo: 'numero', unidade: 'anos', min: 0, max: 120, passo: 1, doPaciente: 'idade', regra: { cmp: '>=', valor: 65, pontos: 1 }, dica: 'Ponto se for 65 anos ou mais.' },
    ],
    pontuacaoMaxima: 5,
    faixas: [
        { de: 0, ate: 1, rotulo: 'Risco baixo', recomendacao: 'Em geral, tratamento ambulatorial pode ser considerado, conforme o quadro clínico e o contexto social do paciente.', interpretacao: 'Pontuação de 0 a 1: risco baixo de morte pelo escore.' },
        { de: 2, ate: 2, rotulo: 'Risco intermediário', recomendacao: 'Considerar internação hospitalar (observação ou tratamento internado de curta duração).', interpretacao: 'Pontuação 2: risco intermediário pelo escore.' },
        { de: 3, ate: 5, rotulo: 'Risco alto', recomendacao: 'Tratar como pneumonia grave: internação e avaliação de UTI, sobretudo com 4 ou 5 pontos.', interpretacao: 'Pontuação de 3 a 5: risco alto de morte pelo escore.' },
    ],
    recomendacoesFonte: 'Lim WS et al. Defining community acquired pneumonia severity on presentation to hospital: an international derivation and validation study. Thorax 2003;58(5):377-382; British Thoracic Society, Thorax 2009;64(Suppl 3).',
    cid10Sugeridos: ['J18'],
    fontes: [
        { citacao: 'Lim WS et al. Defining community acquired pneumonia severity on presentation to hospital: an international derivation and validation study. Thorax 2003;58(5):377-382.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Defining+community+acquired+pneumonia+severity+on+presentation+to+hospital+Lim+Thorax+2003' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios publicados no artigo original; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: {}, faltando: ['Frequência respiratória', 'Idade'] },
        { valores: { fr: '18', idade: '40' }, total: 0, faixa: 'Risco baixo' },
        { valores: { confusao: true, fr: '32', idade: '70' }, total: 3, faixa: 'Risco alto' },
        { valores: { ureia: true, fr: '30', idade: '64' }, total: 2, faixa: 'Risco intermediário' },
        { valores: { confusao: true, ureia: true, fr: '34', pa: true, idade: '80' }, total: 5, faixa: 'Risco alto' },
    ],
};
