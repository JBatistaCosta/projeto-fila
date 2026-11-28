// Escala de coma de Glasgow adaptada para menores de 2 anos. Texto próprio. Status: a conferir.
const opcoes = (lista) => lista.map(([valor, rotulo, pontos]) => ({ valor, rotulo, pontos }));
export default {
    id: 'glasgow-pediatrico',
    nome: 'Glasgow pediátrico (menores de 2 anos)',
    tipo: 'escore',
    especialidades: ['pediatria', 'urgencia', 'neurologia'],
    finalidade: 'Medir o nível de consciência em lactentes e crianças pequenas, com resposta verbal e motora adaptadas.',
    populacao: 'Crianças menores de 2 anos (ou que ainda não falam).',
    naoUsarSe: [
        'Para quem já fala, use a escala de Glasgow comum.',
        'Sedação, intoxicação e choro prolongado alteram o resultado.',
        'Registrar também cada componente, não só a soma.',
    ],
    campos: [
        { id: 'ocular', rotulo: 'Abertura ocular', tipo: 'escolha', opcoes: opcoes([['4', 'Espontânea', 4], ['3', 'Ao chamado', 3], ['2', 'À dor', 2], ['1', 'Nenhuma', 1]]) },
        { id: 'verbal', rotulo: 'Resposta verbal', tipo: 'escolha', opcoes: opcoes([['5', 'Sorri, acompanha objetos, interage', 5], ['4', 'Choro consolável, interação inadequada', 4], ['3', 'Choro inconsolável de forma intermitente, geme', 3], ['2', 'Inconsolável, agitado', 2], ['1', 'Nenhuma', 1]]) },
        { id: 'motora', rotulo: 'Resposta motora', tipo: 'escolha', opcoes: opcoes([['6', 'Movimentos espontâneos normais', 6], ['5', 'Retira ao toque', 5], ['4', 'Retira à dor', 4], ['3', 'Flexão anormal (decorticação)', 3], ['2', 'Extensão anormal (descerebração)', 2], ['1', 'Nenhuma', 1]]) },
    ],
    pontuacaoMinima: 3,
    pontuacaoMaxima: 15,
    faixas: [
        { de: 3, rotulo: 'Alteração grave (8 ou menos)', interpretacao: 'Soma de 3 a 8.' },
        { de: 9, rotulo: 'Alteração moderada (9 a 12)', interpretacao: 'Soma de 9 a 12.' },
        { de: 13, rotulo: 'Alteração leve ou normal (13 a 15)', interpretacao: 'Soma de 13 a 15; 15 é consciência normal.' },
    ],
    cid10Sugeridos: [],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'versao', rotulo: 'Versão pediátrica (James 1986)', descricao: 'Conferir as respostas verbais por faixa etária.' }],
    status: 'a_conferir',
    fontes: [
        { citacao: 'James HE. Neurologic evaluation and support in the child with an acute brain insult. Pediatr Ann 1986;15(1):16-22.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=James+Neurologic+evaluation+and+support+in+the+child+with+an+acute+brain+insult+1986' },
        { citacao: 'Teasdale G, Jennett B. Assessment of coma and impaired consciousness: a practical scale. Lancet 1974;2(7872):81-84.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Teasdale+Jennett+Assessment+of+coma+and+impaired+consciousness+1974' },
    ],
    licenca: 'Escala publicada; rótulos e textos escritos com palavras próprias.',
    casosTeste: [
        { valores: { ocular: '4', verbal: '5', motora: '6' }, total: 15, faixa: 'Alteração leve ou normal (13 a 15)' },
        { valores: { ocular: '1', verbal: '1', motora: '1' }, total: 3, faixa: 'Alteração grave (8 ou menos)' },
        { valores: { ocular: '3', verbal: '3', motora: '3' }, total: 9, faixa: 'Alteração moderada (9 a 12)' },
    ],
};
