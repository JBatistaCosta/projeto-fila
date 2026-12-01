// PRAM (Pediatric Respiratory Assessment Measure): gravidade da crise de asma em crianças. Texto próprio. Status: a conferir.
const opcoes = (lista) => lista.map(([valor, rotulo, pontos]) => ({ valor, rotulo, pontos }));
export default {
    id: 'pram',
    nome: 'PRAM: gravidade da crise de asma na criança',
    tipo: 'escore',
    especialidades: ['pediatria', 'urgencia'],
    finalidade: 'Classificar a gravidade da exacerbação de asma (leve, moderada ou grave) e acompanhar a resposta ao tratamento.',
    populacao: 'Crianças a partir de 2 anos com crise de asma (validado de 2 a 17 anos).',
    naoUsarSe: [
        'É escala de gravidade, não de diagnóstico. Sinais de risco de vida (cianose, silêncio torácico, alteração de consciência) exigem ação imediata, independente da soma.',
        'Medir a saturação em ar ambiente; se a saturação estiver abaixo de 92%, a nota do item já é a máxima.',
        'Reavaliar após o tratamento: variação de 3 ou mais pontos é considerada mudança clínica importante.',
    ],
    campos: [
        { id: 'supra', rotulo: 'Retração supraesternal', tipo: 'escolha', opcoes: opcoes([['0', 'Ausente', 0], ['2', 'Presente', 2]]) },
        { id: 'escaleno', rotulo: 'Contração dos músculos escalenos', tipo: 'escolha', opcoes: opcoes([['0', 'Ausente', 0], ['2', 'Presente', 2]]) },
        { id: 'entrada', rotulo: 'Entrada de ar', tipo: 'escolha', opcoes: opcoes([['0', 'Normal', 0], ['1', 'Diminuída nas bases', 1], ['2', 'Diminuída nos ápices e nas bases', 2], ['3', 'Mínima ou ausente', 3]]) },
        { id: 'sibilo', rotulo: 'Sibilos', tipo: 'escolha', opcoes: opcoes([['0', 'Ausentes', 0], ['1', 'Só expiratórios', 1], ['2', 'Inspiratórios e expiratórios', 2], ['3', 'Audíveis sem estetoscópio ou ausentes por entrada de ar mínima', 3]]) },
        { id: 'sat', rotulo: 'Saturação de oxigênio em ar ambiente', tipo: 'escolha', opcoes: opcoes([['0', '95% ou mais', 0], ['1', '92% a 94%', 1], ['2', 'Menos de 92%', 2]]) },
    ],
    pontuacaoMinima: 0,
    pontuacaoMaxima: 12,
    faixas: [
        { de: 0, rotulo: 'Crise leve (0 a 3)', interpretacao: 'Soma de 0 a 3.' },
        { de: 4, rotulo: 'Crise moderada (4 a 7)', interpretacao: 'Soma de 4 a 7.' },
        { de: 8, rotulo: 'Crise grave (8 a 12)', interpretacao: 'Soma de 8 a 12.' },
    ],
    cid10Sugeridos: ['J45'],
    fontes: [
        { citacao: 'Chalut DS, Ducharme FM, Davis GM. The Preschool Respiratory Assessment Measure (PRAM): a responsive index of acute asthma severity. J Pediatr 2000;137(6):762-768.', link: 'https://doi.org/10.1067/mpd.2000.110121' },
        { citacao: 'Ducharme FM et al. The Pediatric Respiratory Assessment Measure: a valid clinical score for assessing acute asthma severity from toddlers to teenagers. J Pediatr 2008;152(4):476-480.', link: 'https://doi.org/10.1016/j.jpeds.2007.08.034' },
    ],
    versao: '1', atualizadoEm: '2026-12-01',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Escala publicada; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    revisao: [{ id: 'cortes', rotulo: 'Cortes de gravidade', descricao: 'Fontes publicam 1-3, 4-7 e 9-12 (sem o 8); aqui 8 entra em grave. Conferir com o artigo de 2008 e com o protocolo do serviço.' }],
    casosTeste: [
        { valores: { supra: '0', escaleno: '0', entrada: '0', sibilo: '0', sat: '0' }, total: 0, faixa: 'Crise leve (0 a 3)' },
        { valores: { supra: '0', escaleno: '0', entrada: '1', sibilo: '1', sat: '1' }, total: 3, faixa: 'Crise leve (0 a 3)' },
        { valores: { supra: '2', escaleno: '0', entrada: '1', sibilo: '1', sat: '0' }, total: 4, faixa: 'Crise moderada (4 a 7)' },
        { valores: { supra: '2', escaleno: '2', entrada: '2', sibilo: '2', sat: '0' }, total: 8, faixa: 'Crise grave (8 a 12)' },
        { valores: { supra: '2', escaleno: '2', entrada: '3', sibilo: '3', sat: '2' }, total: 12, faixa: 'Crise grave (8 a 12)' },
    ],
};
