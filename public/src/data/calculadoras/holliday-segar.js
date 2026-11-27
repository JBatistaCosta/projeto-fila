// Necessidade hídrica de manutenção pela regra de Holliday-Segar (4-2-1). Texto próprio. Status: a conferir.
const diario = (p) => (p <= 10 ? 100 * p : p <= 20 ? 1000 + 50 * (p - 10) : 1500 + 20 * (p - 20));
const hora = (p) => (p <= 10 ? 4 * p : p <= 20 ? 40 + 2 * (p - 10) : 60 + (p - 20));
export default {
    id: 'holliday-segar',
    nome: 'Líquidos de manutenção (Holliday-Segar)',
    tipo: 'formula',
    especialidades: ['pediatria', 'urgencia'],
    finalidade: 'Calcular a necessidade hídrica de manutenção pelo peso: 100 mL/kg nos primeiros 10 kg, 50 mL/kg nos 10 kg seguintes e 20 mL/kg acima de 20 kg, por dia.',
    populacao: 'Crianças após os primeiros dias de vida, em jejum ou com via oral insuficiente.',
    naoUsarSe: [
        'Não vale para recém-nascidos nos primeiros dias de vida, que têm necessidade própria.',
        'É só a manutenção: não inclui déficit (desidratação), perdas anormais, febre, ventilação mecânica ou doença renal, cardíaca ou do sistema nervoso.',
        'A escolha do soro (tonicidade, sódio, glicose) é decisão clínica; esta calculadora só dá o volume.',
    ],
    campos: [
        { id: 'peso', rotulo: 'Peso', tipo: 'numero', unidade: 'kg', min: 3, max: 120, passo: 0.1, doPaciente: 'peso' },
    ],
    avisosPopulacao: [
        { quando: (v) => diario(v.peso) > 2400, texto: 'O volume passa de 2.400 mL por dia (100 mL/h); muitos serviços limitam a manutenção a esse valor em crianças grandes.' },
    ],
    calcular: (v) => diario(v.peso),
    extras: (v) => [{ rotulo: 'Por hora (regra 4-2-1)', valor: hora(v.peso), casas: 0, unidade: 'mL/h' }, { rotulo: 'Por kg por dia', valor: diario(v.peso) / v.peso, casas: 0, unidade: 'mL/kg/dia' }],
    casasDecimais: 0,
    unidadeResultado: 'mL por dia',
    faixas: [],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Holliday MA, Segar WE. The maintenance need for water in parenteral fluid therapy. Pediatrics 1957;19(5):823-832.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Holliday+Segar+maintenance+need+for+water+in+parenteral+fluid+therapy+1957' },
    ],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir; volume e tipo de soro são decisão do médico.',
    licenca: 'Regra publicada no artigo original; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { peso: '8' }, valor: 800, avisos: 0 },
        { valores: { peso: '10' }, valor: 1000 },
        { valores: { peso: '15' }, valor: 1250 },
        { valores: { peso: '25' }, valor: 1600 },
        { valores: { peso: '70' }, valor: 2500, avisos: 1 },
    ],
};
