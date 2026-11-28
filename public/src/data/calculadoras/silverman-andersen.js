// Boletim de Silverman-Andersen. Texto próprio. Status: a conferir.
const opcoes = (lista) => lista.map(([valor, rotulo, pontos]) => ({ valor, rotulo, pontos }));
export default {
    id: 'silverman-andersen',
    nome: 'Boletim de Silverman-Andersen',
    tipo: 'escore',
    especialidades: ['pediatria', 'urgencia'],
    finalidade: 'Avaliar o desconforto respiratório do recém-nascido por cinco sinais.',
    populacao: 'Recém-nascidos, principalmente prematuros.',
    naoUsarSe: [
        'Os pontos de corte variam entre serviços; usar o protocolo local quando existir.',
        'Avaliar em intervalos e comparar a evolução, não só um valor isolado.',
    ],
    campos: [
        { id: 'mov', rotulo: 'Movimento toracoabdominal', tipo: 'escolha', opcoes: opcoes([['0', 'Sincronizado, regular', 0], ['1', 'Retardo da expansão do tórax na inspiração', 1], ['2', 'Gangorra (tórax e abdome em sentidos opostos)', 2]]) },
        { id: 'intercostal', rotulo: 'Tiragem intercostal', tipo: 'escolha', opcoes: opcoes([['0', 'Ausente', 0], ['1', 'Discreta', 1], ['2', 'Acentuada', 2]]) },
        { id: 'xifoide', rotulo: 'Retração do apêndice xifoide', tipo: 'escolha', opcoes: opcoes([['0', 'Ausente', 0], ['1', 'Discreta', 1], ['2', 'Acentuada', 2]]) },
        { id: 'asa', rotulo: 'Batimento de asa de nariz', tipo: 'escolha', opcoes: opcoes([['0', 'Ausente', 0], ['1', 'Discreto', 1], ['2', 'Acentuado', 2]]) },
        { id: 'gemido', rotulo: 'Gemido expiratório', tipo: 'escolha', opcoes: opcoes([['0', 'Ausente', 0], ['1', 'Audível só com estetoscópio', 1], ['2', 'Audível sem estetoscópio', 2]]) },
    ],
    pontuacaoMinima: 0,
    pontuacaoMaxima: 10,
    faixas: [
        { de: 0, rotulo: 'Sem desconforto respiratório (0)', interpretacao: 'Nenhum sinal de desconforto.' },
        { de: 1, rotulo: 'Desconforto leve (1 a 3)', interpretacao: 'Soma de 1 a 3.' },
        { de: 4, rotulo: 'Desconforto moderado (4 a 6)', interpretacao: 'Soma de 4 a 6.' },
        { de: 7, rotulo: 'Desconforto grave (7 a 10)', interpretacao: 'Soma de 7 a 10: desconforto respiratório importante.' },
    ],
    notas: [
        'Pontos de corte usados: 0 sem desconforto; 1 a 3 leve; 4 a 6 moderado; 7 a 10 grave. Conferir com o protocolo do serviço.',
    ],
    cid10Sugeridos: [],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'cortes', rotulo: 'Pontos de corte', descricao: 'Variam entre fontes; conferir o corte usado.' }],
    status: 'a_conferir',
    fontes: [
        { citacao: 'Silverman WA, Andersen DH. A controlled clinical trial of effects of water mist on obstructive respiratory signs, death rate and necropsy findings among premature infants. Pediatrics 1956;17(1):1-10.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Silverman+Andersen+controlled+clinical+trial+water+mist+premature+infants+1956' },
    ],
    licenca: 'Escala publicada; rótulos e textos escritos com palavras próprias.',
    casosTeste: [
        { valores: { mov: '0', intercostal: '0', xifoide: '0', asa: '0', gemido: '0' }, total: 0, faixa: 'Sem desconforto respiratório (0)' },
        { valores: { mov: '1', intercostal: '1', xifoide: '0', asa: '1', gemido: '0' }, total: 3, faixa: 'Desconforto leve (1 a 3)' },
        { valores: { mov: '1', intercostal: '2', xifoide: '1', asa: '1', gemido: '1' }, total: 6, faixa: 'Desconforto moderado (4 a 6)' },
        { valores: { mov: '2', intercostal: '2', xifoide: '2', asa: '2', gemido: '2' }, total: 10, faixa: 'Desconforto grave (7 a 10)' },
    ],
};
