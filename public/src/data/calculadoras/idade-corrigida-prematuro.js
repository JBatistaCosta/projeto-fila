// Idade corrigida e idade pós-menstrual do recém-nascido pré-termo. Texto próprio. Status: a conferir.
const DIA = 86400000;
const num = (iso) => Math.round(Date.parse(iso + 'T00:00:00Z') / DIA);
const hojeNum = () => num(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }));
const sd = (d) => `${Math.floor(d / 7)} semanas e ${d % 7} ${d % 7 === 1 ? 'dia' : 'dias'}`;
const md = (d) => { const m = Math.floor(d / 30.4375); const r = d - Math.round(m * 30.4375); return `${m} ${m === 1 ? 'mês' : 'meses'} e ${r} ${r === 1 ? 'dia' : 'dias'}`; };
function analisar(v) {
    const ref = v.ref ? num(v.ref) : hojeNum();
    const igNasc = v.igSem * 7 + (v.igDias || 0);
    const cron = ref - num(v.nasc);
    const prem = Math.max(0, 280 - igNasc);
    return { cron, igNasc, prem, corr: cron - prem, pma: igNasc + cron };
}
export default {
    id: 'idade-corrigida-prematuro',
    nome: 'Idade corrigida do prematuro',
    tipo: 'formula',
    especialidades: ['pediatria'],
    finalidade: 'Calcular a idade corrigida (idade cronológica menos o que faltou para 40 semanas) e a idade pós-menstrual de um recém-nascido pré-termo.',
    populacao: 'Crianças nascidas com menos de 37 semanas de idade gestacional.',
    naoUsarSe: [
        'Em quem nasceu a termo (37 semanas ou mais) a idade corrigida é igual à cronológica.',
        'A correção costuma ser usada para avaliar crescimento e desenvolvimento até cerca de 2 anos; conferir a orientação do serviço.',
    ],
    campos: [
        { id: 'nasc', rotulo: 'Data de nascimento', tipo: 'data' },
        { id: 'igSem', rotulo: 'Idade gestacional ao nascer', tipo: 'numero', unidade: 'semanas', min: 22, max: 44, passo: 1 },
        { id: 'igDias', rotulo: 'Dias além das semanas', tipo: 'numero', unidade: 'dias', min: 0, max: 6, passo: 1, opcional: true },
        { id: 'ref', rotulo: 'Calcular para o dia (vazio = hoje)', tipo: 'data', opcional: true },
    ],
    avisosPopulacao: [
        { quando: (v) => v.igSem * 7 + (v.igDias || 0) >= 259, texto: 'Nascimento a termo (37 semanas ou mais): não há correção, a idade corrigida é igual à cronológica.' },
        { quando: (v) => analisar(v).cron < 0, texto: 'A data de cálculo é anterior ao nascimento: confira as datas.' },
        { quando: (v) => { const a = analisar(v); return a.cron >= 0 && a.corr < 0; }, texto: 'Ainda não completou 40 semanas pós-menstruais: a idade corrigida é negativa e é mostrada como o tempo que falta.' },
    ],
    calcular: (v) => analisar(v).corr,
    formatarValor: (d) => (d < 0 ? `faltam ${md(-d)} para o termo` : md(d)),
    extras: (v) => {
        const a = analisar(v);
        return [
            { rotulo: 'Idade corrigida em semanas', texto: a.corr < 0 ? 'ainda antes do termo' : sd(a.corr) },
            { rotulo: 'Idade cronológica', texto: a.cron < 0 ? 'data inválida' : `${md(a.cron)} (${sd(a.cron)})` },
            { rotulo: 'Prematuridade (diferença para 40 semanas)', texto: a.prem ? sd(a.prem) : 'nenhuma' },
            { rotulo: 'Idade pós-menstrual', texto: sd(a.pma) },
        ];
    },
    casasDecimais: 0,
    unidadeResultado: '',
    faixas: [],
    notas: ['Usa 40 semanas (280 dias) como termo. Meses calculados com 30,4 dias.'],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Sociedade Brasileira de Pediatria. Departamento de Neonatologia. Seguimento ambulatorial do prematuro de risco (idade corrigida).', link: 'https://www.sbp.com.br/' },
        { citacao: 'Engle WA; American Academy of Pediatrics Committee on Fetus and Newborn. Age terminology during the perinatal period. Pediatrics 2004;114(5):1362-1364.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Engle+Age+terminology+during+the+perinatal+period+Pediatrics+2004' },
    ],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Cálculo de datas; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        // nasceu em 01/01/2026 com 32+0 semanas (224 dias): faltavam 56 dias; em 01/05/2026 tem 120 dias, corrigida 64
        { valores: { nasc: '2026-01-01', igSem: '32', ref: '2026-05-01' }, valor: 64, avisos: 0 },
        { valores: { nasc: '2026-01-01', igSem: '40', ref: '2026-05-01' }, valor: 120, avisos: 1 },
        { valores: { nasc: '2026-01-01', igSem: '30', igDias: '3', ref: '2026-01-31' }, valor: -37, avisos: 1 },
        { valores: { igSem: '32' }, faltando: ['Data de nascimento'] },
    ],
};
