// Superfície corporal pela fórmula de Mosteller. Texto próprio. Status: a conferir.
export default {
    id: 'superficie-corporal',
    nome: 'Superfície corporal (Mosteller)',
    tipo: 'formula',
    especialidades: ['clinica_medica', 'pediatria'],
    finalidade: 'Calcular a superfície corporal em m², usada, por exemplo, para ajustar doses de alguns medicamentos.',
    populacao: 'Adultos e crianças.',
    naoUsarSe: [
        'É uma estimativa. Em obesidade importante, extremos de peso ou quando a bula pede outra fórmula, conferir o método indicado para o medicamento.',
    ],
    campos: [
        { id: 'peso', rotulo: 'Peso', tipo: 'numero', unidade: 'kg', min: 0.5, max: 500, passo: 0.1, doPaciente: 'peso' },
        { id: 'altura', rotulo: 'Altura', tipo: 'numero', unidade: 'cm', min: 30, max: 250, passo: 1, doPaciente: 'altura' },
    ],
    calcular: (v) => Math.sqrt((Number(v.peso) * Number(v.altura)) / 3600),
    casasDecimais: 2,
    unidadeResultado: 'm²',
    faixas: [],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Mosteller RD. Simplified calculation of body-surface area. N Engl J Med 1987;317(17):1098.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Mosteller+Simplified+calculation+of+body-surface+area+1987' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Fórmula publicada no artigo original; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { peso: '70', altura: '170' }, valor: 1.82 },
        { valores: { peso: '36', altura: '100' }, valor: 1 },
        { valores: { peso: '10', altura: '75' }, valor: 0.46 },
    ],
};
