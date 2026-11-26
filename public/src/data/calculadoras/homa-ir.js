// HOMA-IR e HOMA-beta (modelo de homeostase). Texto próprio. Status: a conferir.
export default {
    id: 'homa-ir',
    nome: 'HOMA-IR (resistência à insulina)',
    tipo: 'formula',
    especialidades: ['endocrinologia', 'clinica_medica'],
    finalidade: 'Estimar a resistência à insulina por glicemia e insulina de jejum: HOMA-IR = glicose (mg/dL) × insulina (µU/mL) / 405.',
    populacao: 'Adultos em jejum de 8 a 12 horas, sem uso de insulina.',
    naoUsarSe: [
        'Não usar em quem usa insulina exógena, nem com diabetes de longa data e baixa reserva de células beta.',
        'Não há ponto de corte universal: depende do método de dosagem da insulina e da população. Preferir o corte do seu laboratório.',
        'É um índice de pesquisa e triagem; não faz diagnóstico de diabetes nem de síndrome metabólica.',
    ],
    campos: [
        { id: 'glicose', rotulo: 'Glicemia de jejum', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 700, passo: 1 },
        { id: 'insulina', rotulo: 'Insulina de jejum', tipo: 'numero', unidade: 'µU/mL', min: 0.5, max: 500, passo: 0.1 },
    ],
    calcular: (v) => (Number(v.glicose) * Number(v.insulina)) / 405,
    casasDecimais: 2,
    unidadeResultado: '',
    faixas: [
        { de: 2.5, rotulo: 'Acima de 2,5 (sugere resistência à insulina)', interpretacao: 'HOMA-IR de 2,5 ou mais costuma ser tomado como sugestivo de resistência à insulina. O corte varia (estudos brasileiros em adultos citam valores perto de 2,7); conferir o corte do laboratório.' },
        { de: 0, rotulo: 'Abaixo de 2,5', interpretacao: 'HOMA-IR abaixo de 2,5: não sugere resistência à insulina por este corte, que varia conforme a população e o método.' },
    ],
    notas: ['Para glicose em mmol/L, a fórmula é glicose × insulina / 22,5. Aqui a glicose é em mg/dL.'],
    cid10Sugeridos: ['E88.8'],
    fontes: [
        { citacao: 'Matthews DR et al. Homeostasis model assessment: insulin resistance and beta-cell function from fasting plasma glucose and insulin concentrations in man. Diabetologia 1985;28(7):412-419.', link: 'https://doi.org/10.1007/BF00280883' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Fórmula publicada de domínio comum; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { glicose: '90', insulina: '10' }, valor: 2.22, faixa: 'Abaixo de 2,5' },
        { valores: { glicose: '100', insulina: '15' }, valor: 3.7, faixa: 'Acima de 2,5 (sugere resistência à insulina)' },
        { valores: { glicose: '81', insulina: '5' }, valor: 1, faixa: 'Abaixo de 2,5' },
    ],
};
