// Critérios de classificação de gota ACR/EULAR 2015. Texto próprio, a partir do artigo original. Status: a conferir.
const NENHUM = { valor: 'nenhum', rotulo: 'Nenhum dos abaixo', pontos: 0 };

export default {
    id: 'gota',
    nome: 'Gota: critérios ACR/EULAR 2015',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar se um quadro de artrite é gota, somando achados clínicos, laboratoriais e de imagem.',
    populacao: 'Adultos com pelo menos um episódio de inchaço, dor ou sensibilidade em articulação periférica ou bursa.',
    naoUsarSe: [
        'São critérios de CLASSIFICAÇÃO (feitos para estudos e padronização), não critérios de diagnóstico: o diagnóstico é clínico.',
        'Os pontos de ácido úrico valem quando medido fora de tratamento redutor de urato e a mais de 4 semanas do início da crise; se possível, repetir.',
        'Se o líquido sinovial mostrou cristais de urato (ou há tofo comprovado), já se classifica como gota sem somar pontos.',
    ],
    campos: [
        { id: 'entrada', rotulo: 'Pelo menos um episódio de inchaço, dor ou sensibilidade em articulação periférica ou bursa (critério de entrada)', tipo: 'sim_nao', pontos: 0 },
        { id: 'cristais', rotulo: 'Cristais de urato monossódico (MSU) em líquido de articulação ou bursa sintomática, ou em tofo (critério suficiente)', tipo: 'sim_nao', pontos: 0 },
        { id: 'articulacao', rotulo: 'Articulações envolvidas nas crises (já ocorridas)', tipo: 'escolha', padrao: 'outra', dica: 'Considerar crises mono ou oligoarticulares.', opcoes: [
            { valor: 'outra', rotulo: 'Outras articulações', pontos: 0 },
            { valor: 'tornozelo', rotulo: 'Tornozelo ou médio-pé, sem a 1ª metatarsofalângica', pontos: 1 },
            { valor: 'mtf1', rotulo: '1ª articulação metatarsofalângica (hálux)', pontos: 2 },
        ] },
        { id: 'eritema', rotulo: 'Vermelhidão sobre a articulação afetada', tipo: 'sim_nao', pontos: 1 },
        { id: 'toque', rotulo: 'Não tolera toque ou pressão na articulação', tipo: 'sim_nao', pontos: 1 },
        { id: 'marcha', rotulo: 'Grande dificuldade para andar ou impossibilidade de usar a articulação', tipo: 'sim_nao', pontos: 1 },
        { id: 'tempo', rotulo: 'Evolução das crises', tipo: 'escolha', padrao: 'nenhum', dica: 'Crise típica = pelo menos 2 de 3: dor máxima em menos de 24 h; melhora em até 14 dias; resolução completa entre as crises.', opcoes: [
            NENHUM,
            { valor: 'um', rotulo: 'Um episódio típico', pontos: 1 },
            { valor: 'recorrente', rotulo: 'Episódios típicos recorrentes', pontos: 2 },
        ] },
        { id: 'tofo', rotulo: 'Tofo clinicamente evidente (nódulo subcutâneo firme, às vezes drenando material branco-giz, em locais típicos como dedos, orelhas, olécrano, tendão de Aquiles)', tipo: 'sim_nao', pontos: 4 },
        { id: 'urato', rotulo: 'Ácido úrico sérico (método da uricase)', tipo: 'escolha', padrao: 'nao', opcoes: [
            { valor: 'nao', rotulo: 'Não medido', pontos: 0 },
            { valor: 'menor4', rotulo: 'Menor que 4 mg/dL', pontos: -4 },
            { valor: '4a6', rotulo: '4 a menos de 6 mg/dL', pontos: 0 },
            { valor: '6a8', rotulo: '6 a menos de 8 mg/dL', pontos: 2 },
            { valor: '8a10', rotulo: '8 a menos de 10 mg/dL', pontos: 3 },
            { valor: 'maior10', rotulo: '10 mg/dL ou mais', pontos: 4 },
        ] },
        { id: 'sinovial', rotulo: 'Líquido sinovial da articulação sintomática (por observador treinado)', tipo: 'escolha', padrao: 'nao', opcoes: [
            { valor: 'nao', rotulo: 'Não feito', pontos: 0 },
            { valor: 'negativo', rotulo: 'Negativo para cristais de urato', pontos: -2 },
        ] },
        { id: 'img_urato', rotulo: 'Imagem com depósito de urato na articulação sintomática (sinal do duplo contorno na ultrassonografia ou tomografia de dupla energia)', tipo: 'sim_nao', pontos: 4 },
        { id: 'erosao', rotulo: 'Radiografia de mãos ou pés com pelo menos 1 erosão (ruptura da cortical com borda esclerótica e margem em projeção)', tipo: 'sim_nao', pontos: 4 },
    ],
    pontuacaoMinima: -6,
    pontuacaoMaxima: 23,
    desvios: [
        { quando: (v) => !v.entrada, ocultarTotal: true, faixa: { rotulo: 'Critério de entrada não atendido', interpretacao: 'Sem episódio de inchaço, dor ou sensibilidade em articulação periférica ou bursa, os critérios não se aplicam.' } },
        { quando: (v) => v.cristais, ocultarTotal: true, faixa: { rotulo: 'Classificada como gota (critério suficiente)', interpretacao: 'Cristais de urato monossódico no líquido sinovial (ou em tofo) classificam como gota sem somar pontos.' } },
    ],
    faixas: [
        { de: -6, rotulo: 'Não classificada como gota (abaixo de 8)', interpretacao: 'Pontuação abaixo de 8: não atinge o corte de classificação como gota.' },
        { de: 8, rotulo: 'Classificada como gota (8 ou mais)', interpretacao: 'Pontuação de 8 ou mais: atinge o corte de classificação como gota.' },
    ],
    cid10Sugeridos: ['M10'],
    fontes: [
        { citacao: 'Neogi T et al. 2015 Gout classification criteria: an American College of Rheumatology/European League Against Rheumatism collaborative initiative. Arthritis Rheumatol 2015;67(10):2557-2568.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=2015+Gout+Classification+Criteria+American+College+of+Rheumatology+European+League+Against+Rheumatism+collaborative+initiative' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios publicados no artigo original; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: {}, total: 0, faixa: 'Critério de entrada não atendido' },
        { valores: { entrada: true, cristais: true }, faixa: 'Classificada como gota (critério suficiente)' },
        { valores: { entrada: true, articulacao: 'mtf1', eritema: true, toque: true, tempo: 'recorrente', urato: '8a10' }, total: 2 + 2 + 2 + 3, faixa: 'Classificada como gota (8 ou mais)' },
        { valores: { entrada: true, articulacao: 'tornozelo', urato: 'menor4', sinovial: 'negativo' }, total: -5, faixa: 'Não classificada como gota (abaixo de 8)' },
        { valores: { entrada: true, articulacao: 'mtf1', eritema: true, toque: true, marcha: true, tempo: 'recorrente', tofo: true, urato: 'maior10', img_urato: true, erosao: true }, total: 2 + 3 + 2 + 4 + 4 + 4 + 4, faixa: 'Classificada como gota (8 ou mais)' },
        { valores: { entrada: true, articulacao: 'mtf1', tempo: 'um', urato: '6a8' }, total: 5, faixa: 'Não classificada como gota (abaixo de 8)' },
    ],
};
