// Escore de Mirels para risco de fratura patológica em metástase de osso longo. Texto próprio. Status: a conferir.
const op = (valor, rotulo, pontos) => ({ valor, rotulo, pontos });
export default {
    id: 'mirels-1989',
    nome: 'Escore de Mirels: risco de fratura patológica',
    tipo: 'escore',
    especialidades: ['ortopedia', 'clinica_medica'],
    finalidade: 'Estimar o risco de fratura patológica em metástase de osso longo, somando local, dor, aspecto radiográfico e tamanho da lesão (de 4 a 12 pontos).',
    populacao: 'Pacientes com lesão metastática em osso longo, antes da radioterapia.',
    naoUsarSe: [
        'Foi criado para metástases de osso longo; não vale para lesões primárias do osso nem para coluna.',
        'A sensibilidade é boa (cerca de 91% com corte ≥9) mas a especificidade é baixa (cerca de 33%): o escore tende a superestimar o risco.',
        'O corte varia entre autores (≥8 no artigo original; ≥9 é o mais usado nos membros inferiores). A decisão cirúrgica é do ortopedista, com o quadro clínico e o prognóstico.',
    ],
    campos: [
        { id: 'local', rotulo: 'Local da lesão', tipo: 'escolha', opcoes: [
            op('1', 'Membro superior', 1), op('2', 'Membro inferior', 2), op('3', 'Região peritrocantérica', 3),
        ] },
        { id: 'dor', rotulo: 'Dor', tipo: 'escolha', opcoes: [
            op('1', 'Leve', 1), op('2', 'Moderada', 2), op('3', 'Mecânica (funcional, piora com o uso do membro)', 3),
        ] },
        { id: 'aspecto', rotulo: 'Aspecto na imagem', tipo: 'escolha', opcoes: [
            op('1', 'Blástica', 1), op('2', 'Mista', 2), op('3', 'Lítica', 3),
        ] },
        { id: 'tamanho', rotulo: 'Tamanho (parte do diâmetro do osso acometida na cortical)', tipo: 'escolha', opcoes: [
            op('1', 'Menos de 1/3', 1), op('2', 'De 1/3 a 2/3', 2), op('3', 'Mais de 2/3', 3),
        ] },
    ],
    pontuacaoMinima: 4,
    pontuacaoMaxima: 12,
    faixas: [
        { de: 4, rotulo: 'Risco baixo (4 a 7)', interpretacao: 'Pelo artigo original, lesões com 7 pontos ou menos podem ser irradiadas sem fixação profilática, com baixo risco de fratura.' },
        { de: 8, rotulo: 'Risco intermediário (8)', interpretacao: 'O artigo original indica fixação profilática com 8 ou mais pontos; muitos serviços usam o corte ≥9. Avaliar com o ortopedista.' },
        { de: 9, rotulo: 'Risco alto (9 a 12)', interpretacao: 'Risco alto de fratura: considerar fixação profilática antes da radioterapia, segundo avaliação do ortopedista.' },
    ],
    cid10Sugeridos: ['C79.5', 'M84.5'],
    fontes: [
        { citacao: 'Mirels H. Metastatic disease in long bones: a proposed scoring system for diagnosing impending pathologic fractures. Clin Orthop Relat Res 1989;(249):256-264 (reimpresso em 2003;415 Suppl:S4-S13).', link: 'https://pubmed.ncbi.nlm.nih.gov/14600587/' },
        { citacao: 'Tabela do escore de Mirels (pontos por variável), em artigo de acesso aberto. Curr Oncol 2021;28:290.', link: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8482272/table/curroncol-28-00290-t004' },
    ],
    versao: '1', atualizadoEm: '2026-12-08',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Escore publicado; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { local: '1', dor: '1', aspecto: '1', tamanho: '1' }, total: 4, faixa: 'Risco baixo (4 a 7)' },
        { valores: { local: '2', dor: '2', aspecto: '2', tamanho: '1' }, total: 7, faixa: 'Risco baixo (4 a 7)' },
        { valores: { local: '2', dor: '2', aspecto: '2', tamanho: '2' }, total: 8, faixa: 'Risco intermediário (8)' },
        { valores: { local: '3', dor: '3', aspecto: '3', tamanho: '3' }, total: 12, faixa: 'Risco alto (9 a 12)' },
    ],
};
