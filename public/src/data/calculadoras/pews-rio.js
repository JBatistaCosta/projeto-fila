// PEWS: escala de alerta precoce pediátrica (versão do POP PRO-PED-0001, SUBHUE/SMS-Rio, 01/2025, adaptada de Monaghan/Miranda 2016). Texto próprio. Status: a conferir.
// Cada faixa é [mínimo, máximo, pontos]; o que cai entre as faixas da tabela (lacuna) conta 1 ponto e gera aviso.
const T = {
    lt3m:   { fc: [[0, 89, 3], [90, 159, 0], [180, 219, 2], [220, 999, 3]], fr: [[0, 25, 3], [30, 59, 0], [69, 74, 1], [79, 999, 2]] },
    m3a1:   { fc: [[0, 89, 3], [90, 149, 0], [170, 209, 2], [210, 999, 3]], fr: [[0, 20, 3], [25, 49, 0], [59, 63, 1], [69, 999, 2]] },
    a1a4:   { fc: [[0, 89, 3], [90, 139, 0], [160, 199, 2], [200, 999, 3]], fr: [[0, 15, 3], [20, 39, 0], [49, 53, 1], [59, 999, 2]] },
    a5a11:  { fc: [[0, 89, 3], [90, 129, 0], [150, 189, 2], [190, 999, 3]], fr: [[0, 15, 3], [20, 29, 0], [39, 48, 1], [49, 999, 2]] },
    a12a17: { fc: [[0, 69, 3], [70, 99, 0], [140, 169, 2], [170, 999, 3]], fr: [[0, 5, 3], [10, 19, 0], [29, 38, 1], [39, 999, 2]] },
};
const ponto = (faixas, x) => { const f = faixas.find(([a, b]) => x >= a && x <= b); return f ? { pts: f[2], lacuna: false } : { pts: 1, lacuna: true }; };
function analisar(v) {
    const t = T[v.idade];
    const fc = ponto(t.fc, v.fc), fr = ponto(t.fr, v.fr);
    const comp = Number(v.comportamento), vom = v.vomito ? 2 : 0, neb = v.neb ? 2 : 0;
    return { fc, fr, comp, vom, neb, total: fc.pts + fr.pts + comp + vom + neb };
}
const opcoes = (lista) => lista.map(([valor, rotulo, pontos]) => ({ valor, rotulo, pontos }));
export default {
    id: 'pews-rio',
    nome: 'PEWS: versão do protocolo SMS-Rio (FC e FR por faixa etária)',
    tipo: 'formula',
    especialidades: ['pediatria', 'urgencia'],
    finalidade: 'Somar pontos de frequência cardíaca, frequência respiratória, comportamento, vômitos no pós-operatório e uso de nebulizador para sinalizar risco de deterioração clínica da criança internada.',
    populacao: 'Crianças de 1 mês a 16 anos internadas, em observação ou no pós-operatório.',
    naoUsarSe: [
        'Fora da faixa de 1 mês a 16 anos, ou em cuidados paliativos ou condição terminal (exclusões do protocolo de origem).',
        'É um escore de alerta, não de diagnóstico: reavalie a criança em intervalos regulares e valorize a impressão clínica e a preocupação da família, mesmo com escore baixo.',
        'Alteração brusca do nível de consciência, saturação abaixo de 92% ou necessidade crescente de oxigênio indicam gravidade independente da soma.',
    ],
    campos: [
        { id: 'idade', rotulo: 'Faixa etária', tipo: 'escolha', opcoes: [
            { valor: 'lt3m', rotulo: 'Menos de 3 meses' }, { valor: 'm3a1', rotulo: '3 meses a 1 ano' }, { valor: 'a1a4', rotulo: '1 a 4 anos' },
            { valor: 'a5a11', rotulo: '5 a 11 anos' }, { valor: 'a12a17', rotulo: '12 a 17 anos' },
        ] },
        { id: 'fc', rotulo: 'Frequência cardíaca', tipo: 'numero', unidade: 'bpm', min: 20, max: 300, passo: 1 },
        { id: 'fr', rotulo: 'Frequência respiratória', tipo: 'numero', unidade: 'irpm', min: 3, max: 120, passo: 1 },
        { id: 'comportamento', rotulo: 'Comportamento / resposta ao estímulo', tipo: 'escolha', padrao: '0', opcoes: opcoes([['0', 'Normal, brincando', 0], ['1', 'Sonolento', 1], ['2', 'Irritado', 2], ['3', 'Confuso, letárgico ou com resposta reduzida à dor', 3]]) },
        { id: 'vomito', rotulo: 'Pós-operatório: vômitos persistentes', tipo: 'sim_nao', pontos: 2 },
        { id: 'neb', rotulo: 'Nebulizador ou espaçador a cada 15 minutos', tipo: 'sim_nao', pontos: 2 },
    ],
    avisosPopulacao: [
        { quando: (v) => analisar(v).fc.lacuna, texto: 'A frequência cardíaca caiu num intervalo sem pontuação na tabela do protocolo; foi contada como 1 ponto. Confirme com o protocolo do serviço.' },
        { quando: (v) => analisar(v).fr.lacuna, texto: 'A frequência respiratória caiu num intervalo sem pontuação na tabela do protocolo; foi contada como 1 ponto. Confirme com o protocolo do serviço.' },
    ],
    calcular: (v) => analisar(v).total,
    casasDecimais: 0,
    unidadeResultado: 'pontos',
    extras: (v) => {
        const a = analisar(v);
        return [
            { rotulo: 'Frequência cardíaca', texto: `${a.fc.pts} ${a.fc.pts === 1 ? 'ponto' : 'pontos'}` },
            { rotulo: 'Frequência respiratória', texto: `${a.fr.pts} ${a.fr.pts === 1 ? 'ponto' : 'pontos'}` },
            { rotulo: 'Comportamento', texto: `${a.comp} ${a.comp === 1 ? 'ponto' : 'pontos'}` },
            { rotulo: 'Vômito e nebulizador', texto: `${a.vom + a.neb} ${a.vom + a.neb === 1 ? 'ponto' : 'pontos'}` },
        ];
    },
    faixas: [
        { de: 0, rotulo: 'Escore 0', interpretacao: 'Nenhum ponto de alerta.', recomendacao: 'Reavaliar a cada 6 horas e seguir o plano terapêutico.' },
        { de: 1, rotulo: 'Escore 1 a 2', interpretacao: 'Alerta leve.', recomendacao: 'Solicitar avaliação do enfermeiro; reavaliar em 3 horas e, se persistir em 1 ou 2, solicitar avaliação do pediatra (em até 60 minutos).' },
        { de: 3, rotulo: 'Escore 3 ou 4', interpretacao: 'Alerta moderado.', recomendacao: 'Solicitar avaliação do pediatra (atendimento em 30 minutos) e reavaliar o PEWS em 1 hora; se persistir, nova avaliação médica e considerar UTI se precisar de monitorização contínua.' },
        { de: 5, rotulo: 'Escore 5 ou mais', interpretacao: 'Alerta alto: risco elevado de deterioração.', recomendacao: 'Acionar o pediatra imediatamente, manter vigilância contínua e equipe e material para intervenção imediata; transferência para UTI ou reavaliar em 30 minutos.' },
    ],
    recomendacoesFonte: 'Fluxograma direcionador PEWS, SMS-Rio/SUBHUE (FLUX-ENF-0002, 18/09/2024), anexo do POP PRO-PED-0001 (01/2025).',
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Miranda JOF et al. Tradução e adaptação de um escore pediátrico de alerta precoce. Rev Bras Enferm 2016;69(5):888-896.', link: 'https://doi.org/10.1590/0034-7167-2015-0096' },
        { citacao: 'Cheng Y et al. The application of pediatric early warning score (PEWS) in emergency observation room. J Pediatr Nurs 2022;66:1-5.', link: 'https://doi.org/10.1016/j.pedn.2022.05.011' },
    ],
    versao: '1', atualizadoEm: '2026-12-02',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Tabela de protocolo institucional público; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    revisao: [
        { id: 'lacunas', rotulo: 'Lacunas na tabela', descricao: 'A tabela do POP não pontua alguns intervalos de FC e FR (ex.: FC de 160 a 179 em menores de 3 meses; FC de 100 a 139 aos 12-17 anos). Aqui contam 1 ponto, com aviso. Confirmar a regra com o serviço.' },
        { id: 'nebulizador', rotulo: 'Linha do nebulizador', descricao: 'O texto da coluna 0 ("frequência maior que cada 15 min ou contínua") parece ambíguo; aqui só "a cada 15 minutos" pontua 2.' },
        { id: 'corte5', rotulo: 'Corte de 5 pontos', descricao: 'O fluxograma diz "3 ou 4" e ">5"; o 5 foi colocado na faixa alta.' },
        { id: 'origem', rotulo: 'Origem da tabela', descricao: 'A tabela vem do POP PRO-PED-0001 (SMS-Rio/SUBHUE, 01/2025) enviado pelo João, sem link público; o artigo original (Monaghan 2005) não foi lido; a tabela vem do POP enviado pelo João.' },
    ],
    casosTeste: [
        { valores: { idade: 'a5a11', fc: '100', fr: '25' }, valor: 0, faixa: 'Escore 0', avisos: 0 },
        { valores: { idade: 'a5a11', fc: '100', fr: '40', comportamento: '1' }, valor: 2, faixa: 'Escore 1 a 2', avisos: 0 },
        { valores: { idade: 'a1a4', fc: '170', fr: '35', comportamento: '2' }, valor: 4, faixa: 'Escore 3 ou 4', avisos: 0 },
        { valores: { idade: 'lt3m', fc: '230', fr: '80', comportamento: '3', neb: true }, valor: 10, faixa: 'Escore 5 ou mais', avisos: 0 },
        { valores: { idade: 'lt3m', fc: '170', fr: '65' }, valor: 2, faixa: 'Escore 1 a 2', avisos: 2 },
        { valores: { idade: 'a12a17', fc: '60', fr: '15', vomito: true }, valor: 5, faixa: 'Escore 5 ou mais', avisos: 0 },
        { valores: { fc: '100', fr: '20' }, faltando: ['Faixa etária'] },
    ],
};
