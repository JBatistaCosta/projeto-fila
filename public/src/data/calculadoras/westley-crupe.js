// Escore de Westley para crupe. Texto próprio. Status: a conferir.
const opcoes = (lista) => lista.map(([valor, rotulo, pontos]) => ({ valor, rotulo, pontos }));
export default {
    id: 'westley-crupe',
    nome: 'Escore de Westley (crupe)',
    tipo: 'escore',
    especialidades: ['pediatria', 'urgencia'],
    finalidade: 'Classificar a gravidade do crupe (laringotraqueobronquite viral).',
    populacao: 'Crianças com crupe.',
    naoUsarSe: [
        'Reavaliar depois do tratamento: a nota muda rápido.',
        'Cianose, alteração de consciência ou estridor em repouso com retração importante indicam gravidade independentemente da soma.',
    ],
    campos: [
        { id: 'estridor', rotulo: 'Estridor', tipo: 'escolha', opcoes: opcoes([['0', 'Ausente', 0], ['1', 'Só com agitação', 1], ['2', 'Em repouso', 2]]) },
        { id: 'retracao', rotulo: 'Retração (tiragem)', tipo: 'escolha', opcoes: opcoes([['0', 'Ausente', 0], ['1', 'Leve', 1], ['2', 'Moderada', 2], ['3', 'Grave', 3]]) },
        { id: 'entrada', rotulo: 'Entrada de ar', tipo: 'escolha', opcoes: opcoes([['0', 'Normal', 0], ['1', 'Diminuída', 1], ['2', 'Muito diminuída', 2]]) },
        { id: 'cianose', rotulo: 'Cianose', tipo: 'escolha', opcoes: opcoes([['0', 'Ausente', 0], ['4', 'Com agitação', 4], ['5', 'Em repouso', 5]]) },
        { id: 'consciencia', rotulo: 'Nível de consciência', tipo: 'escolha', opcoes: opcoes([['0', 'Normal (inclusive dormindo)', 0], ['5', 'Alterado, desorientado', 5]]) },
    ],
    pontuacaoMinima: 0,
    pontuacaoMaxima: 17,
    faixas: [
        { de: 0, rotulo: 'Crupe leve (0 a 2)', interpretacao: 'Soma de 0 a 2.' },
        { de: 3, rotulo: 'Crupe moderado (3 a 5)', interpretacao: 'Soma de 3 a 5.' },
        { de: 6, rotulo: 'Crupe grave (6 a 11)', interpretacao: 'Soma de 6 a 11.' },
        { de: 12, rotulo: 'Insuficiência respiratória iminente (12 ou mais)', interpretacao: 'Soma de 12 ou mais: risco de falência respiratória.' },
    ],
    cid10Sugeridos: [],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    status: 'a_conferir',
    fontes: [
        { citacao: 'Westley CR, Cotton EK, Brooks JG. Nebulized racemic epinephrine by IPPB for the treatment of croup. Am J Dis Child 1978;132(5):484-487.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Westley+Cotton+Brooks+Nebulized+racemic+epinephrine+IPPB+croup+1978' },
    ],
    licenca: 'Escala publicada; rótulos e textos escritos com palavras próprias.',
    casosTeste: [
        { valores: { estridor: '0', retracao: '0', entrada: '0', cianose: '0', consciencia: '0' }, total: 0, faixa: 'Crupe leve (0 a 2)' },
        { valores: { estridor: '1', retracao: '1', entrada: '1', cianose: '0', consciencia: '0' }, total: 3, faixa: 'Crupe moderado (3 a 5)' },
        { valores: { estridor: '2', retracao: '3', entrada: '2', cianose: '0', consciencia: '0' }, total: 7, faixa: 'Crupe grave (6 a 11)' },
        { valores: { estridor: '2', retracao: '3', entrada: '2', cianose: '5', consciencia: '5' }, total: 17, faixa: 'Insuficiência respiratória iminente (12 ou mais)' },
    ],
};
