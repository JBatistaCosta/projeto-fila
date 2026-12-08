// Escore de Beighton para hipermobilidade articular generalizada. Texto próprio. Status: a conferir.
const ITEM = (id, rotulo) => ({ id, rotulo, tipo: 'sim_nao', pontos: 1 });
export default {
    id: 'beighton',
    nome: 'Escore de Beighton (hipermobilidade articular)',
    tipo: 'escore',
    especialidades: ['ortopedia', 'reumatologia'],
    finalidade: 'Medir a hipermobilidade articular generalizada em 9 pontos: 1 ponto por lado nas quatro manobras de articulações e 1 ponto pela flexão do tronco.',
    populacao: 'Pessoas com suspeita de hipermobilidade articular.',
    naoUsarSe: [
        'Mostra se há hipermobilidade, não a gravidade, e não é diagnóstico de síndrome de Ehlers-Danlos nem de hipermobilidade sintomática.',
        'Os cortes (4 ou mais em adultos, 5 ou mais em crianças) são de uso comum, mas uma revisão de 2021 não achou justificativa baseada em evidência para eles.',
        'Idade, sexo e etnia influenciam a mobilidade; interpretar com o quadro clínico.',
    ],
    campos: [
        ITEM('mizq', 'Dorsiflexão passiva do 5º dedo da mão esquerda a 90° ou mais'),
        ITEM('mdir', 'Dorsiflexão passiva do 5º dedo da mão direita a 90° ou mais'),
        ITEM('pizq', 'Polegar esquerdo encosta no antebraço (flexão passiva)'),
        ITEM('pdir', 'Polegar direito encosta no antebraço (flexão passiva)'),
        ITEM('cizq', 'Hiperextensão do cotovelo esquerdo de 10° ou mais'),
        ITEM('cdir', 'Hiperextensão do cotovelo direito de 10° ou mais'),
        ITEM('jizq', 'Hiperextensão do joelho esquerdo de 10° ou mais'),
        ITEM('jdir', 'Hiperextensão do joelho direito de 10° ou mais'),
        ITEM('tronco', 'Com os joelhos estendidos, as palmas das mãos tocam o chão'),
        { id: 'crianca', rotulo: 'Paciente criança ou adolescente (usa o corte de 5 pontos)', tipo: 'sim_nao', pontos: 0 },
    ],
    pontuacaoMaxima: 9,
    desvios: [
        { quando: (v, p, t) => !!v.crianca && t >= 5, faixa: { rotulo: 'Hipermobilidade generalizada (5 ou mais, criança)', interpretacao: 'Pontuação de 5 ou mais é o corte usado em crianças.' } },
        { quando: (v, p, t) => !!v.crianca && t < 5, faixa: { rotulo: 'Abaixo do corte (menos de 5, criança)', interpretacao: 'Pontuação abaixo do corte usado em crianças.' } },
    ],
    faixas: [
        { de: 0, rotulo: 'Abaixo do corte (menos de 4, adulto)', interpretacao: 'Pontuação abaixo do corte comum em adultos.' },
        { de: 4, rotulo: 'Hipermobilidade generalizada (4 ou mais, adulto)', interpretacao: 'Pontuação de 4 ou mais é o corte comum em adultos.' },
    ],
    cid10Sugeridos: ['M35.7'],
    fontes: [
        { citacao: 'Malek S, Reinhold EJ, Pearce GS. The Beighton Score as a measure of generalised joint hypermobility. Rheumatol Int 2021;41(10):1707-1716.', link: 'https://pubmed.ncbi.nlm.nih.gov/33738549/' },
        { citacao: 'Beighton P, Solomon L, Soskolne CL. Articular mobility in an African population. Ann Rheum Dis 1973;32(5):413-418.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Beighton+Articular+mobility+in+an+African+population' },
    ],
    versao: '1', atualizadoEm: '2026-12-08',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Escore publicado; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: {}, total: 0, faixa: 'Abaixo do corte (menos de 4, adulto)' },
        { valores: { mizq: true, mdir: true, pizq: true, pdir: true }, total: 4, faixa: 'Hipermobilidade generalizada (4 ou mais, adulto)' },
        { valores: { mizq: true, mdir: true, pizq: true, pdir: true, crianca: true }, total: 4, faixa: 'Abaixo do corte (menos de 5, criança)' },
        { valores: { mizq: true, mdir: true, pizq: true, pdir: true, tronco: true, crianca: true }, total: 5, faixa: 'Hipermobilidade generalizada (5 ou mais, criança)' },
    ],
};
