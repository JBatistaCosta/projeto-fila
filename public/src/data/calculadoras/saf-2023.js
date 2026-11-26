// Critérios de classificação da síndrome antifosfolípide ACR/EULAR 2023. Texto próprio. Status: a conferir.
const OP = (arr) => arr.map(([valor, rotulo, pontos]) => ({ valor, rotulo, pontos }));
const CLINICOS = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'];
const LABS = ['d7', 'd8'];
const soma = (pts, ids) => ids.reduce((s, id) => s + (pts[id] || 0), 0);
export default {
    id: 'saf-2023',
    nome: 'Síndrome antifosfolípide: critérios ACR/EULAR 2023',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar síndrome antifosfolípide (SAF) para pesquisa: exige pelo menos 3 pontos clínicos E 3 pontos laboratoriais.',
    populacao: 'Pessoas com pelo menos um critério clínico de SAF e anticorpo antifosfolípide positivo até 3 anos (antes ou depois) do evento clínico.',
    naoUsarSe: [
        'São critérios de classificação para pesquisa, não de diagnóstico nem de decisão de tratamento.',
        'Não conte um critério clínico quando há explicação igualmente ou mais provável que a SAF.',
        'Em cada domínio conta só o critério de maior peso.',
        'Os valores de anticardiolipina e anti-β2-glicoproteína I devem vir de ELISA padronizado (moderado: 40 a 79 unidades; alto: 80 ou mais); plataformas automatizadas não são equivalentes.',
    ],
    campos: [
        { id: 'entrada_clinica', rotulo: 'Entrada: pelo menos um critério clínico documentado (domínios 1 a 6)', tipo: 'sim_nao', pontos: 0 },
        { id: 'entrada_apl', rotulo: 'Entrada: anticoagulante lúpico ou anticardiolipina/anti-β2GPI (IgG ou IgM) em título moderado a alto, até 3 anos do evento clínico', tipo: 'sim_nao', pontos: 0 },
        { id: 'd1', rotulo: 'D1. Tromboembolismo venoso', tipo: 'escolha', padrao: '0', opcoes: OP([['0', 'Ausente', 0], ['1', 'Com perfil de alto risco para trombose venosa', 1], ['3', 'Sem perfil de alto risco para trombose venosa', 3]]) },
        { id: 'd2', rotulo: 'D2. Trombose arterial', tipo: 'escolha', padrao: '0', opcoes: OP([['0', 'Ausente', 0], ['2', 'Com perfil de alto risco cardiovascular', 2], ['4', 'Sem perfil de alto risco cardiovascular', 4]]) },
        { id: 'd3', rotulo: 'D3. Microvascular', tipo: 'escolha', padrao: '0', opcoes: OP([['0', 'Ausente', 0], ['2', 'Suspeita (livedo racemoso, lesões de vasculopatia livedoide, nefropatia por aPL ou hemorragia pulmonar, por exame, laboratório ou imagem)', 2], ['5', 'Estabelecida (confirmada por patologia, lavado ou imagem: vasculopatia livedoide, nefropatia por aPL, hemorragia pulmonar, doença miocárdica, hemorragia adrenal)', 5]]) },
        { id: 'd4', rotulo: 'D4. Obstétrico (o mais alto presente)', tipo: 'escolha', padrao: '0', opcoes: OP([['0', 'Ausente', 0], ['1', 'Mais de 3 perdas consecutivas pré-fetais (antes de 10 semanas) e/ou fetais precoces (10 a 15 semanas e 6 dias); ou morte fetal de 16 a 33 semanas e 6 dias sem pré-eclâmpsia ou insuficiência placentária graves', 1], ['3', 'Pré-eclâmpsia com sinais de gravidade ou insuficiência placentária com sinais de gravidade (antes de 34 semanas), com ou sem morte fetal', 3], ['4', 'Pré-eclâmpsia grave E insuficiência placentária grave (antes de 34 semanas), com ou sem morte fetal', 4]]) },
        { id: 'd5', rotulo: 'D5. Valva cardíaca', tipo: 'escolha', padrao: '0', opcoes: OP([['0', 'Ausente', 0], ['2', 'Espessamento valvar', 2], ['4', 'Vegetação valvar', 4]]) },
        { id: 'd6', rotulo: 'D6. Hematológico: plaquetas, menor valor já registrado, entre 20 e 130 × 10⁹/L (confirmado em lâmina e repetição)', tipo: 'sim_nao', pontos: 2 },
        { id: 'd7', rotulo: 'D7. Anticoagulante lúpico (teste funcional)', tipo: 'escolha', padrao: '0', opcoes: OP([['0', 'Negativo', 0], ['1', 'Positivo, uma vez', 1], ['5', 'Positivo persistente (2 testes com pelo menos 12 semanas de intervalo)', 5]]) },
        { id: 'd8', rotulo: 'D8. Anticardiolipina e/ou anti-β2GPI por ELISA', tipo: 'escolha', padrao: '0', opcoes: OP([['0', 'Negativo ou baixo', 0], ['1', 'IgM moderado ou alto', 1], ['4', 'IgG moderado (persistente)', 4], ['5', 'IgG alto (persistente) de um dos dois anticorpos', 5], ['7', 'IgG alto (persistente) dos dois anticorpos', 7]]) },
    ],
    pontuacaoMaxima: 34,
    desvios: [
        { quando: (v) => !v.entrada_clinica || !v.entrada_apl, ocultarTotal: true, faixa: { rotulo: 'Critério de entrada não atendido', interpretacao: 'É preciso ter ao menos um critério clínico e anticorpo antifosfolípide positivo até 3 anos do evento. Sem isso, não se classifica como SAF.' } },
        { quando: (v, pts) => soma(pts, CLINICOS) >= 3 && soma(pts, LABS) >= 3, faixa: { rotulo: 'Classificado como SAF (clínico 3 ou mais e laboratorial 3 ou mais)', interpretacao: 'Pelo menos 3 pontos nos domínios clínicos E pelo menos 3 pontos nos laboratoriais: atinge o critério de classificação.' } },
    ],
    faixas: [
        { de: 0, rotulo: 'Não classificado como SAF', interpretacao: 'É preciso somar pelo menos 3 pontos clínicos (D1 a D6) E pelo menos 3 pontos laboratoriais (D7 e D8). Confira os dois subtotais: o total geral não decide sozinho.' },
    ],
    notas: [
        'A classificação depende de dois subtotais separados (clínico e laboratorial). O total mostrado soma os dois, mas ele não decide sozinho.',
        'Perfil de alto risco para trombose venosa ou cardiovascular: ver a Tabela 2 do artigo. Se o risco na época do evento for desconhecido, usar o menor peso não nulo do domínio.',
        'Definição de "sem explicação alternativa", persistência dos testes e janela de 3 anos: ver o texto e o material suplementar do artigo.',
    ],
    cid10Sugeridos: ['D68.6'],
    fontes: [
        { citacao: 'Barbhaiya M et al. 2023 ACR/EULAR antiphospholipid syndrome classification criteria. Arthritis Rheumatol 2023;75(10):1687-1702.', link: 'https://doi.org/10.1002/art.42624' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios de classificação publicados pelo ACR/EULAR; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { entrada_clinica: true, d1: '3', d7: '5' }, total: 8, faixa: 'Critério de entrada não atendido' },
        { valores: { entrada_clinica: true, entrada_apl: true, d1: '3', d7: '5' }, total: 8, faixa: 'Classificado como SAF (clínico 3 ou mais e laboratorial 3 ou mais)' },
        { valores: { entrada_clinica: true, entrada_apl: true, d1: '1', d7: '5' }, total: 6, faixa: 'Não classificado como SAF' },
        { valores: { entrada_clinica: true, entrada_apl: true, d2: '4', d8: '7' }, total: 11, faixa: 'Classificado como SAF (clínico 3 ou mais e laboratorial 3 ou mais)' },
        { valores: { entrada_clinica: true, entrada_apl: true, d6: true, d5: '2', d8: '1' }, total: 5, faixa: 'Não classificado como SAF' },
    ],
};
