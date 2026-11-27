// Idade gestacional (DUM e ultrassom) e data provável do parto. Texto próprio. Status: a conferir.
// DPP pela DUM = DUM + 280 dias (regra de Naegele: + 7 dias e - 3 meses, equivalente em dias). Critério de troca da datação: ACOG CO 700.
const DIA = 86400000;
const num = (iso) => Math.round(Date.parse(iso + 'T00:00:00Z') / DIA);
const iso = (n) => new Date(n * DIA).toISOString().slice(0, 10);
const br = (n) => iso(n).split('-').reverse().join('/');
const hojeNum = () => num(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }));
const ig = (d) => `${Math.floor(d / 7)} semanas e ${d % 7} ${d % 7 === 1 ? 'dia' : 'dias'}`;
// Limite de diferença (dias) entre DUM e ultrassom, pela IG no dia do exame (ACOG CO 700)
const limite = (d) => (d <= 8 * 7 + 6 ? 5 : d <= 15 * 7 + 6 ? 7 : d <= 21 * 7 + 6 ? 10 : d <= 27 * 7 + 6 ? 14 : 21);

function analisar(v) {
    const ref = v.ref ? num(v.ref) : hojeNum();
    const r = { ref };
    if (v.dum) { r.dum = num(v.dum); r.igDum = ref - r.dum; r.dppDum = r.dum + 280; }
    if (v.usgData && v.usgSem !== undefined) {
        r.usgDias = v.usgSem * 7 + (v.usgDias || 0);
        r.usgData = num(v.usgData);
        r.igUsg = r.usgDias + (ref - r.usgData);
        r.dppUsg = r.usgData + 280 - r.usgDias;
        if (r.dum !== undefined) {
            r.igDumNoExame = r.usgData - r.dum;
            r.dif = r.usgDias - r.igDumNoExame;      // positivo: o ultrassom está mais adiantado que a DUM
            r.lim = limite(r.usgDias);
            r.trocar = Math.abs(r.dif) > r.lim;
        }
    }
    r.adotada = r.dum !== undefined && r.igUsg !== undefined ? (r.trocar ? 'usg' : 'dum') : r.dum !== undefined ? 'dum' : 'usg';
    r.igAdotada = r.adotada === 'usg' ? r.igUsg : r.igDum;
    r.dppAdotada = r.adotada === 'usg' ? r.dppUsg : r.dppDum;
    return r;
}

export default {
    id: 'idade-gestacional-dpp',
    nome: 'Idade gestacional e data provável do parto (DUM e ultrassom)',
    tipo: 'formula',
    especialidades: ['obstetricia', 'clinica_medica', 'urgencia'],
    finalidade: 'Calcular a idade gestacional pela DUM e/ou por um ultrassom anterior, a data provável do parto (DPP) e se a diferença entre os dois métodos pede trocar a datação.',
    populacao: 'Gestantes com DUM conhecida e/ou ultrassom obstétrico com idade gestacional informada.',
    naoUsarSe: [
        'DUM só vale se a gestante lembra a data com certeza e tem ciclos regulares; DUM incerta pede datação pelo ultrassom.',
        'O critério de troca vale para o ultrassom mais precoce disponível. Com ultrassom de 1º trimestre, não trocar a datação por ultrassom do 2º trimestre.',
        'Gestação por reprodução assistida: a data de referência é a da transferência ou da fertilização, não a DUM.',
    ],
    campos: [
        { id: 'dum', rotulo: 'Data da última menstruação (DUM)', tipo: 'data', opcional: true },
        { id: 'usgData', rotulo: 'Data do ultrassom anterior', tipo: 'data', opcional: true },
        { id: 'usgSem', rotulo: 'Idade gestacional no ultrassom', tipo: 'numero', unidade: 'semanas', min: 4, max: 42, passo: 1, opcional: true },
        { id: 'usgDias', rotulo: 'Idade gestacional no ultrassom, dias que somam às semanas', tipo: 'numero', unidade: 'dias', min: 0, max: 6, passo: 1, opcional: true },
        { id: 'ref', rotulo: 'Calcular para o dia (vazio = hoje)', tipo: 'data', opcional: true },
    ],
    faltaDados: (v) => (v.dum || (v.usgData && v.usgSem !== undefined) ? '' : 'a DUM, ou a data do ultrassom com a idade gestacional dele (semanas)'),
    avisosPopulacao: [
        { quando: (v) => (v.usgData && v.usgSem === undefined) || (!v.usgData && v.usgSem !== undefined), texto: 'Para usar o ultrassom, preencha a data do exame e as semanas; sem os dois, ele foi ignorado.' },
        { quando: (v) => { const a = analisar(v); return (a.igAdotada ?? 0) < 0; }, texto: 'A data de referência é anterior à DUM ou ao exame: confira as datas.' },
        { quando: (v) => { const a = analisar(v); return (a.igAdotada ?? 0) > 42 * 7; }, texto: 'Idade gestacional acima de 42 semanas: confira as datas.' },
        { quando: (v) => !!v.dum && !(v.usgData && v.usgSem !== undefined), texto: 'Só pela DUM. A confirmação por ultrassom antes de 22 semanas melhora a datação (ACOG).' },
        { quando: (v) => { const a = analisar(v); return a.trocar === true; }, texto: 'A diferença entre a DUM e o ultrassom passa do limite: pelo critério do ACOG, a DPP do ultrassom substitui a da DUM.' },
    ],
    calcular: (v) => analisar(v).igAdotada,
    extras: (v) => {
        const a = analisar(v);
        const e = [{ rotulo: 'Data provável do parto (DPP)', texto: br(a.dppAdotada) }];
        e.push({ rotulo: 'Datação adotada', texto: a.adotada === 'usg' ? (a.dum !== undefined ? 'ultrassom (diferença acima do limite)' : 'ultrassom') : (a.igUsg !== undefined ? 'DUM (diferença dentro do limite)' : 'DUM') });
        if (a.dum !== undefined) { e.push({ rotulo: 'IG pela DUM', texto: ig(a.igDum) }, { rotulo: 'DPP pela DUM', texto: br(a.dppDum) }); }
        if (a.igUsg !== undefined) { e.push({ rotulo: 'IG pelo ultrassom', texto: ig(a.igUsg) }, { rotulo: 'DPP pelo ultrassom', texto: br(a.dppUsg) }); }
        if (a.dif !== undefined) {
            const d = Math.abs(a.dif);
            e.push({ rotulo: 'Diferença DUM e ultrassom no dia do exame', texto: `${d} ${d === 1 ? 'dia' : 'dias'} (${a.dif > 0 ? 'ultrassom mais adiantado' : a.dif < 0 ? 'ultrassom menos adiantado' : 'iguais'}); limite do ACOG nessa idade: ${a.lim} dias` });
        }
        e.push({ rotulo: 'Calculado para o dia', texto: br(a.ref) });
        return e;
    },
    formatarValor: (d) => ig(d),
    casasDecimais: 0,
    unidadeResultado: '',
    ocultarValor: false,
    faixas: [],
    notas: [
        'O número grande é a idade gestacional adotada (DUM ou ultrassom, conforme o critério) no dia do cálculo.',
        'Limites do ACOG para trocar a DUM pelo ultrassom: até 8 semanas e 6 dias, mais de 5 dias de diferença; de 9 semanas a 15 semanas e 6 dias, mais de 7 dias; de 16 a 21 semanas e 6 dias, mais de 10 dias; de 22 a 27 semanas e 6 dias, mais de 14 dias; a partir de 28 semanas, mais de 21 dias. Os limites do ACOG foram conferidos em fontes secundárias; confirmar no documento original.',
        'O Caderno de Atenção ao Pré-natal de Baixo Risco do Ministério da Saúde usa a regra de Naegele para a DPP (DUM mais 7 dias menos 3 meses), que dá o mesmo resultado, em média, que somar 280 dias.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'American College of Obstetricians and Gynecologists. Committee Opinion No. 700: Methods for Estimating the Due Date. Obstet Gynecol 2017;129(5):e150-e154.', link: 'https://pubmed.ncbi.nlm.nih.gov/28426621/' },
        { citacao: 'Ministério da Saúde (Brasil). Atenção ao pré-natal de baixo risco. Cadernos de Atenção Básica nº 32. Brasília, 2012 (regra de Naegele).', link: 'https://bvsms.saude.gov.br/' },
    ],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Regras publicadas; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        // só DUM: 01/01/2026 + 280 dias = 08/10/2026; em 01/03/2026 são 59 dias (8 semanas e 3 dias)
        { valores: { dum: '2026-01-01', ref: '2026-03-01' }, valor: 59, avisos: 1 },
        // só ultrassom: 10 semanas e 2 dias em 15/02/2026, calculado para 15/03/2026 = 72 + 28 = 100 dias
        { valores: { usgData: '2026-02-15', usgSem: '10', usgDias: '2', ref: '2026-03-15' }, valor: 100, avisos: 0 },
        // DUM e ultrassom concordam (DUM 01/01, exame 01/03 = 59 dias; ultrassom 8s3d = 59): mantém a DUM
        { valores: { dum: '2026-01-01', usgData: '2026-03-01', usgSem: '8', usgDias: '3', ref: '2026-03-01' }, valor: 59, avisos: 0 },
        // diferença de 9 dias aos 8s3d (limite 5): troca pelo ultrassom (8s3d + 9 = 68 dias)
        { valores: { dum: '2026-01-01', usgData: '2026-03-01', usgSem: '9', usgDias: '5', ref: '2026-03-01' }, valor: 68, avisos: 1 },
        { valores: { usgSem: '10' }, faltando: ['a DUM, ou a data do ultrassom com a idade gestacional dele (semanas)'] },
    ],
};
