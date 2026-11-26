// Escala de coma de Glasgow. Texto próprio. Status: a conferir.
const opcoes = (lista) => lista.map(([valor, rotulo, pontos]) => ({ valor, rotulo, pontos }));

export default {
    id: 'glasgow',
    nome: 'Escala de coma de Glasgow',
    tipo: 'escore',
    especialidades: ['urgencia', 'neurologia'],
    finalidade: 'Medir o nível de consciência pela abertura ocular, resposta verbal e resposta motora.',
    populacao: 'Adultos e crianças com alteração de consciência, especialmente após trauma craniano. Para crianças pequenas, a resposta verbal é adaptada (escala própria).',
    naoUsarSe: [
        'Resposta verbal não pode ser avaliada em quem está intubado ou com trauma de face importante: registrar o componente como não testável em vez de dar nota.',
        'Sedação, intoxicação e afasia alteram o resultado.',
        'Registrar também cada componente (ex.: O3 V4 M5), não só a soma.',
    ],
    campos: [
        { id: 'ocular', rotulo: 'Abertura ocular', tipo: 'escolha', opcoes: opcoes([['4', 'Espontânea', 4], ['3', 'Ao comando de voz', 3], ['2', 'À dor (pressão)', 2], ['1', 'Nenhuma', 1]]) },
        { id: 'verbal', rotulo: 'Resposta verbal', tipo: 'escolha', opcoes: opcoes([['5', 'Orientada', 5], ['4', 'Confusa', 4], ['3', 'Palavras soltas, inapropriadas', 3], ['2', 'Sons incompreensíveis', 2], ['1', 'Nenhuma', 1]]) },
        { id: 'motora', rotulo: 'Resposta motora', tipo: 'escolha', opcoes: opcoes([['6', 'Obedece comandos', 6], ['5', 'Localiza a dor', 5], ['4', 'Retirada ao estímulo doloroso', 4], ['3', 'Flexão anormal (decorticação)', 3], ['2', 'Extensão anormal (descerebração)', 2], ['1', 'Nenhuma', 1]]) },
    ],
    pontuacaoMinima: 3,
    pontuacaoMaxima: 15,
    faixas: [
        { de: 3, rotulo: 'Alteração grave (8 ou menos)', interpretacao: 'Pontuação de 3 a 8: classificação de traumatismo craniano grave.' },
        { de: 9, rotulo: 'Alteração moderada (9 a 12)', interpretacao: 'Pontuação de 9 a 12: classificação de traumatismo craniano moderado.' },
        { de: 13, rotulo: 'Alteração leve ou normal (13 a 15)', interpretacao: 'Pontuação de 13 a 15: classificação de traumatismo craniano leve; 15 é consciência normal.' },
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Teasdale G, Jennett B. Assessment of coma and impaired consciousness: a practical scale. Lancet 1974;2(7872):81-84.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Assessment+of+coma+and+impaired+consciousness+practical+scale+Teasdale+Jennett+1974' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Escala publicada no artigo original; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: {}, faltando: ['Abertura ocular', 'Resposta verbal', 'Resposta motora'] },
        { valores: { ocular: '1', verbal: '1', motora: '1' }, total: 3, faixa: 'Alteração grave (8 ou menos)' },
        { valores: { ocular: '2', verbal: '2', motora: '4' }, total: 8, faixa: 'Alteração grave (8 ou menos)' },
        { valores: { ocular: '3', verbal: '3', motora: '3' }, total: 9, faixa: 'Alteração moderada (9 a 12)' },
        { valores: { ocular: '3', verbal: '4', motora: '5' }, total: 12, faixa: 'Alteração moderada (9 a 12)' },
        { valores: { ocular: '4', verbal: '4', motora: '5' }, total: 13, faixa: 'Alteração leve ou normal (13 a 15)' },
        { valores: { ocular: '4', verbal: '5', motora: '6' }, total: 15, faixa: 'Alteração leve ou normal (13 a 15)' },
    ],
};
