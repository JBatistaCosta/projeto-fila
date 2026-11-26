// Critérios de classificação de artrite reumatoide ACR/EULAR 2010. Texto próprio. Status: a conferir.
export default {
    id: 'ar-2010',
    nome: 'Artrite reumatoide: critérios ACR/EULAR 2010',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar se uma sinovite recente é artrite reumatoide, somando articulações, sorologia, provas de atividade inflamatória e duração.',
    populacao: 'Pessoas com pelo menos uma articulação com sinovite clínica definida (inchaço) que não é melhor explicada por outra doença.',
    naoUsarSe: [
        'São critérios de CLASSIFICAÇÃO (estudos e padronização), pensados para doença recente; não são critérios de diagnóstico.',
        'É preciso ter feito ao menos um teste de sorologia (fator reumatoide ou anti-CCP) e ao menos uma prova inflamatória (VHS ou PCR).',
        'Quem não atinge 6 pontos não é classificado agora, mas pode ser reavaliado depois: os critérios podem ser cumpridos ao longo do tempo.',
    ],
    campos: [
        { id: 'sinovite', rotulo: 'Pelo menos 1 articulação com sinovite clínica definida, não melhor explicada por outra doença (critério de entrada)', tipo: 'sim_nao', pontos: 0 },
        { id: 'erosiva', rotulo: 'Doença erosiva típica de artrite reumatoide, com história compatível com ter preenchido os critérios antes (classifica sem somar)', tipo: 'sim_nao', pontos: 0 },
        { id: 'articulacoes', rotulo: 'Articulações acometidas (inchadas ou dolorosas)', tipo: 'escolha', dica: 'Grandes: ombros, cotovelos, quadris, joelhos, tornozelos. Pequenas: metacarpofalângicas, interfalângicas proximais, interfalângica do polegar, metatarsofalângicas 2 a 5 e punhos. Não contam interfalângicas distais, 1ª carpometacarpal e 1ª metatarsofalângica.', opcoes: [
            { valor: 'g1', rotulo: '1 articulação grande', pontos: 0 },
            { valor: 'g2_10', rotulo: '2 a 10 articulações grandes', pontos: 1 },
            { valor: 'p1_3', rotulo: '1 a 3 articulações pequenas (com ou sem grandes)', pontos: 2 },
            { valor: 'p4_10', rotulo: '4 a 10 articulações pequenas (com ou sem grandes)', pontos: 3 },
            { valor: 'mais10', rotulo: 'Mais de 10 articulações, com pelo menos 1 pequena', pontos: 5 },
        ] },
        { id: 'sorologia', rotulo: 'Sorologia (fator reumatoide e anti-CCP: vale o maior resultado)', tipo: 'escolha', dica: 'Positivo baixo = acima do limite superior da normalidade e até 3 vezes esse limite. Positivo alto = mais de 3 vezes o limite superior.', opcoes: [
            { valor: 'neg', rotulo: 'Ambos negativos', pontos: 0 },
            { valor: 'baixo', rotulo: 'Pelo menos um positivo baixo', pontos: 2 },
            { valor: 'alto', rotulo: 'Pelo menos um positivo alto', pontos: 3 },
        ] },
        { id: 'prova', rotulo: 'Provas de atividade inflamatória (PCR e VHS)', tipo: 'escolha', opcoes: [
            { valor: 'normal', rotulo: 'PCR e VHS normais', pontos: 0 },
            { valor: 'alterada', rotulo: 'PCR ou VHS alterados', pontos: 1 },
        ] },
        { id: 'duracao', rotulo: 'Duração dos sintomas (relato do paciente)', tipo: 'escolha', opcoes: [
            { valor: 'menos6', rotulo: 'Menos de 6 semanas', pontos: 0 },
            { valor: 'mais6', rotulo: '6 semanas ou mais', pontos: 1 },
        ] },
    ],
    pontuacaoMaxima: 10,
    desvios: [
        { quando: (v, p, total) => v.erosiva, ocultarTotal: true, faixa: { rotulo: 'Classificada como artrite reumatoide (doença erosiva típica)', interpretacao: 'Doença erosiva típica com história compatível classifica como artrite reumatoide sem somar pontos.' } },
        { quando: (v) => !v.sinovite, ocultarTotal: true, faixa: { rotulo: 'Critério de entrada não atendido', interpretacao: 'Sem sinovite clínica definida em pelo menos 1 articulação, os critérios não se aplicam.' } },
    ],
    faixas: [
        { de: 0, rotulo: 'Não classificada como artrite reumatoide (abaixo de 6)', interpretacao: 'Pontuação abaixo de 6: não atinge o corte; pode ser reavaliada se surgirem novos achados.' },
        { de: 6, rotulo: 'Classificada como artrite reumatoide (6 ou mais)', interpretacao: 'Pontuação de 6 ou mais: atinge o corte de classificação como artrite reumatoide.' },
    ],
    cid10Sugeridos: ['M05', 'M06'],
    fontes: [
        { citacao: 'Aletaha D et al. 2010 Rheumatoid arthritis classification criteria: an American College of Rheumatology/European League Against Rheumatism collaborative initiative. Arthritis Rheum 2010;62(9):2569-2581 (também Ann Rheum Dis 2010;69(9):1580-1588).', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=2010+Rheumatoid+arthritis+classification+criteria+American+College+of+Rheumatology+European+League+Against+Rheumatism+collaborative+initiative' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios publicados nos artigos originais; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { articulacoes: 'g1', sorologia: 'neg', prova: 'normal', duracao: 'menos6' }, total: 0, faixa: 'Critério de entrada não atendido' },
        { valores: { sinovite: true, articulacoes: 'g1', sorologia: 'neg', prova: 'normal', duracao: 'menos6' }, total: 0, faixa: 'Não classificada como artrite reumatoide (abaixo de 6)' },
        { valores: { sinovite: true, articulacoes: 'p4_10', sorologia: 'baixo', prova: 'normal', duracao: 'menos6' }, total: 5, faixa: 'Não classificada como artrite reumatoide (abaixo de 6)' },
        { valores: { sinovite: true, articulacoes: 'p4_10', sorologia: 'baixo', prova: 'alterada', duracao: 'menos6' }, total: 6, faixa: 'Classificada como artrite reumatoide (6 ou mais)' },
        { valores: { sinovite: true, articulacoes: 'mais10', sorologia: 'alto', prova: 'alterada', duracao: 'mais6' }, total: 10, faixa: 'Classificada como artrite reumatoide (6 ou mais)' },
        { valores: { sinovite: true, erosiva: true, articulacoes: 'g1', sorologia: 'neg', prova: 'normal', duracao: 'menos6' }, faixa: 'Classificada como artrite reumatoide (doença erosiva típica)' },
        { valores: { sinovite: true }, faltando: ['Articulações acometidas (inchadas ou dolorosas)', 'Sorologia (fator reumatoide e anti-CCP: vale o maior resultado)', 'Provas de atividade inflamatória (PCR e VHS)', 'Duração dos sintomas (relato do paciente)'] },
    ],
};
