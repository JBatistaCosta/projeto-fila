// Escore de Downes: desconforto respiratório do recém-nascido. Texto próprio. Status: a conferir.
const opcoes = (lista) => lista.map(([valor, rotulo, pontos]) => ({ valor, rotulo, pontos }));
export default {
    id: 'downes',
    nome: 'Escore de Downes (desconforto respiratório do recém-nascido)',
    tipo: 'escore',
    especialidades: ['pediatria', 'urgencia'],
    finalidade: 'Medir a gravidade do desconforto respiratório do recém-nascido e acompanhar a evolução.',
    populacao: 'Recém-nascidos com desconforto respiratório.',
    naoUsarSe: [
        'Os cortes variam entre serviços: confirme com o protocolo da unidade.',
        'Apneia ou piora rápida indicam gravidade independente da soma.',
        'Reavaliar em intervalos curtos: a nota muda com o tratamento.',
    ],
    campos: [
        { id: 'fr', rotulo: 'Frequência respiratória', tipo: 'escolha', opcoes: opcoes([['0', 'Menos de 60 irpm', 0], ['1', '60 a 80 irpm', 1], ['2', 'Mais de 80 irpm ou apneia', 2]]) },
        { id: 'cianose', rotulo: 'Cianose', tipo: 'escolha', opcoes: opcoes([['0', 'Ausente em ar ambiente', 0], ['1', 'Presente em ar ambiente e some com oxigênio', 1], ['2', 'Persiste mesmo com oxigênio', 2]]) },
        { id: 'entrada', rotulo: 'Entrada de ar na ausculta', tipo: 'escolha', opcoes: opcoes([['0', 'Murmúrio vesicular bem audível, simétrico', 0], ['1', 'Diminuição leve', 1], ['2', 'Diminuição acentuada', 2]]) },
        { id: 'gemido', rotulo: 'Gemido expiratório', tipo: 'escolha', opcoes: opcoes([['0', 'Ausente', 0], ['1', 'Audível só com estetoscópio', 1], ['2', 'Audível sem estetoscópio', 2]]) },
        { id: 'retracao', rotulo: 'Retração (tiragem)', tipo: 'escolha', opcoes: opcoes([['0', 'Ausente', 0], ['1', 'Leve a moderada', 1], ['2', 'Intensa', 2]]) },
    ],
    pontuacaoMinima: 0,
    pontuacaoMaxima: 10,
    faixas: [
        { de: 0, rotulo: 'Desconforto leve ou ausente (0 a 3)', interpretacao: 'Soma de 0 a 3.' },
        { de: 4, rotulo: 'Desconforto moderado (4 a 6)', interpretacao: 'Soma de 4 a 6. O corte de 4 é muito usado para considerar suporte respiratório, conforme o protocolo do serviço.' },
        { de: 7, rotulo: 'Desconforto grave, risco de insuficiência respiratória (7 ou mais)', interpretacao: 'Soma de 7 ou mais: risco de falência respiratória.' },
    ],
    cid10Sugeridos: ['P22'],
    fontes: [
        { citacao: 'Downes score as a clinical assessment for hypoxemia in neonates with respiratory distress. Paediatr Indones (resumo dos itens e do desempenho).', link: 'https://paediatricaindonesiana.org/index.php/paediatrica-indonesiana/article/view/626' },
        { citacao: 'Downes score como preditor de falha do CPAP nasal em prematuros. Iran J Pediatr (resumo dos itens e cortes).', link: 'https://brieflands.com/articles/ijp-134539' },
    ],
    versao: '1', atualizadoEm: '2026-12-01',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Escala publicada; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    revisao: [{ id: 'cortes', rotulo: 'Itens e cortes', descricao: 'Itens e cortes (leve até 3, moderado 4 a 6, grave 7 ou mais) conferidos só em fontes secundárias; as fontes divergem. Comparar com o protocolo do serviço.' }],
    casosTeste: [
        { valores: { fr: '0', cianose: '0', entrada: '0', gemido: '0', retracao: '0' }, total: 0, faixa: 'Desconforto leve ou ausente (0 a 3)' },
        { valores: { fr: '1', cianose: '1', entrada: '1', gemido: '0', retracao: '0' }, total: 3, faixa: 'Desconforto leve ou ausente (0 a 3)' },
        { valores: { fr: '1', cianose: '1', entrada: '1', gemido: '1', retracao: '0' }, total: 4, faixa: 'Desconforto moderado (4 a 6)' },
        { valores: { fr: '2', cianose: '2', entrada: '1', gemido: '1', retracao: '1' }, total: 7, faixa: 'Desconforto grave, risco de insuficiência respiratória (7 ou mais)' },
        { valores: { fr: '2', cianose: '2', entrada: '2', gemido: '2', retracao: '2' }, total: 10, faixa: 'Desconforto grave, risco de insuficiência respiratória (7 ou mais)' },
    ],
};
