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

// Calendário da gestação: janelas em dias de idade gestacional (semanas*7 + dias). `ess` = aparece sem "ver todos".
// Valores de memória (Ministério da Saúde, FEBRASGO, ACOG, ISUOG), a conferir; só informam a janela, não indicam exame.
const S = (sem, dia = 0) => sem * 7 + dia;
const MARCOS = [
    { id: 'tri1', g: 'tri', rotulo: '1º trimestre', de: S(0), ate: S(13, 6), ess: true },
    { id: 'tri2', g: 'tri', rotulo: '2º trimestre', de: S(14), ate: S(27, 6), ess: true },
    { id: 'tri3', g: 'tri', rotulo: '3º trimestre (vai até o parto)', de: S(28), ate: S(41, 6), ess: true },
    { id: 'us1', g: 'exame', rotulo: 'Ultrassom do 1º trimestre (datação e translucência nucal)', de: S(11), ate: S(13, 6), ess: true, nota: 'Janela usual da translucência nucal: 11+0 a 13+6.' },
    { id: 'pe', g: 'exame', rotulo: 'Rastreio de pré-eclâmpsia do 1º trimestre', de: S(11), ate: S(13, 6), nota: 'Quando o serviço faz o rastreio combinado.' },
    { id: 'aas', g: 'exame', rotulo: 'AAS para prevenção de pré-eclâmpsia: início até 16 semanas', de: S(12), ate: S(16), nota: 'Só se houver indicação; o ideal é iniciar até 16 semanas.' },
    { id: 'mov', g: 'outros', rotulo: 'Primeiros movimentos fetais percebidos', de: S(18), ate: S(20), nota: 'Em multíparas podem ser percebidos um pouco antes.' },
    { id: 'morfo', g: 'exame', rotulo: 'Ultrassom morfológico do 2º trimestre', de: S(18), ate: S(24), ess: true, nota: 'Melhor entre 20 e 22 semanas.' },
    { id: 'eco', g: 'exame', rotulo: 'Ecocardiograma fetal (se indicado)', de: S(24), ate: S(28), nota: 'Só nos casos com indicação.' },
    { id: 'totg', g: 'exame', rotulo: 'TOTG 75 g (rastreio de diabetes gestacional)', de: S(24), ate: S(28), ess: true, nota: 'A glicemia de jejum é pedida já na 1ª consulta.' },
    { id: 'sorol', g: 'exame', rotulo: 'Repetir sorologias e hemograma do 3º trimestre', de: S(28), ate: S(34) },
    { id: 'us3', g: 'exame', rotulo: 'Ultrassom do 3º trimestre / crescimento fetal (se indicado)', de: S(32), ate: S(36, 6) },
    { id: 'sgb', g: 'exame', rotulo: 'Pesquisa do estreptococo do grupo B (swab vaginal e anal)', de: S(35), ate: S(37), ess: true },
    { id: 'dtpa', g: 'vacina', rotulo: 'Vacina dTpa', de: S(20), ate: S(40, 6), ess: true, nota: 'A partir de 20 semanas, a cada gestação; quem não tomou pode tomar até 45 dias após o parto.' },
    { id: 'antid', g: 'vacina', rotulo: 'Imunoglobulina anti-D (se Rh negativo)', de: S(28), ate: S(30), ess: true, nota: 'Só com Rh negativo e Coombs indireto negativo.' },
    { id: 'vsr', g: 'vacina', rotulo: 'Vacina contra o vírus sincicial respiratório (VSR)', de: S(28), ate: S(36), nota: 'Confira a janela no calendário vigente do PNI e na bula; varia por vacina e por ano.' },
    { id: 'viab', g: 'parto', rotulo: 'Limite de viabilidade fetal (varia por serviço)', de: S(22), ate: S(24), nota: 'Referência aproximada; cada serviço define o seu limite.' },
    { id: 'cort', g: 'parto', rotulo: 'Corticoide antenatal, se houver risco de parto prematuro', de: S(24), ate: S(33, 6), nota: 'Só com indicação do obstetra.' },
    { id: 'pre', g: 'parto', rotulo: 'Parto prematuro (antes de 37 semanas)', de: S(22), ate: S(36, 6) },
    { id: 'tpre', g: 'parto', rotulo: 'Termo precoce', de: S(37), ate: S(38, 6), ess: true },
    { id: 'tcomp', g: 'parto', rotulo: 'Termo completo', de: S(39), ate: S(40, 6), ess: true },
    { id: 'dpp', g: 'parto', rotulo: 'Data provável do parto (40 semanas)', de: S(40), ate: S(40), ess: true },
    { id: 'ttar', g: 'parto', rotulo: 'Termo tardio', de: S(41), ate: S(41, 6) },
    { id: 'pos', g: 'parto', rotulo: 'Pós-termo (42 semanas ou mais)', de: S(42), ate: S(44), nota: 'Acima de 41 semanas a conduta é do obstetra.' },
];
const GRUPOS = { tri: 'Trimestres', exame: 'Exames', vacina: 'Vacinas e imunoglobulina', parto: 'Parto e prematuridade', outros: 'Outros marcos' };
const sd = (d) => `${Math.floor(d / 7)}+${d % 7}`;
const dias = (n) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

function marcos(v) {
    const a = analisar(v);
    const base = a.ref - a.igAdotada;   // dia equivalente à "DUM" da datação adotada
    return MARCOS.map(m => {
        const ponto = m.de === m.ate;
        let estado, quando;
        if (a.igAdotada < m.de) { estado = 'futuro'; quando = ponto ? `em ${dias(m.de - a.igAdotada)}` : `abre em ${dias(m.de - a.igAdotada)}`; }
        else if (a.igAdotada > m.ate) { estado = 'passou'; quando = `passou há ${dias(a.igAdotada - m.ate)}`; }
        else { estado = 'agora'; quando = ponto || m.ate === a.igAdotada ? 'hoje' : `em curso; termina em ${dias(m.ate - a.igAdotada)}`; }
        return {
            fimOrd: base + m.ate, id: m.id, grupo: m.g, grupoRotulo: GRUPOS[m.g], rotulo: m.rotulo, ess: !!m.ess, nota: m.nota || '',
            ig: ponto ? sd(m.de) : `${sd(m.de)} a ${sd(m.ate)}`,
            inicio: br(base + m.de), fim: br(base + m.ate), ponto, estado, quando,
        };
    });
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
    marcos,
    marcosDados: MARCOS,
    formatarValor: (d) => ig(d),
    casasDecimais: 0,
    unidadeResultado: '',
    ocultarValor: false,
    faixas: [],
    notas: [
        'O número grande é a idade gestacional adotada (DUM ou ultrassom, conforme o critério) no dia do cálculo.',
        'Limites do ACOG para trocar a DUM pelo ultrassom: até 8 semanas e 6 dias, mais de 5 dias de diferença; de 9 semanas a 15 semanas e 6 dias, mais de 7 dias; de 16 a 21 semanas e 6 dias, mais de 10 dias; de 22 a 27 semanas e 6 dias, mais de 14 dias; a partir de 28 semanas, mais de 21 dias. Os limites do ACOG foram conferidos em fontes secundárias; confirmar no documento original.',
        'Calendário da gestação: as janelas de exames, vacinas e do parto são referências de memória (Ministério da Saúde, FEBRASGO, ACOG), a conferir, e só informam o período; a indicação de cada exame é do médico. Protocolos variam entre serviços.',
        'O Caderno de Atenção ao Pré-natal de Baixo Risco do Ministério da Saúde usa a regra de Naegele para a DPP (DUM mais 7 dias menos 3 meses), que dá o mesmo resultado, em média, que somar 280 dias.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'American College of Obstetricians and Gynecologists. Committee Opinion No. 700: Methods for Estimating the Due Date. Obstet Gynecol 2017;129(5):e150-e154.', link: 'https://pubmed.ncbi.nlm.nih.gov/28426621/' },
        { citacao: 'Ministério da Saúde (Brasil). Atenção ao pré-natal de baixo risco. Cadernos de Atenção Básica nº 32. Brasília, 2012 (regra de Naegele).', link: 'https://bvsms.saude.gov.br/' },
    ],
    versao: '2', atualizadoEm: '2026-11-28',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Regras publicadas; textos próprios.',
    // Histórico de atualizações (mostrado na janela de revisão do Super Admin); acrescentar uma linha a cada mudança de versão
    mudancas: [
        { versao: '1', data: '2026-11-27', texto: 'Criada: IG pela DUM e/ou ultrassom, DPP e critério de troca da datação (ACOG).' },
        { versao: '2', data: '2026-11-28', texto: 'Calendário da gestação (marcos com datas: trimestres, exames, vacinas, parto).' },
    ],
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'calendario', rotulo: 'Janelas do calendário da gestação', descricao: 'Janelas de exames, vacinas e parto escritas de memória (MS, FEBRASGO, ACOG). Conferir VSR, viabilidade e AAS.' }, { id: 'limites_acog', rotulo: 'Limites de troca DUM x ultrassom (ACOG)', descricao: 'Conferidos em fontes secundárias; confirmar no CO 700.' }],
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
