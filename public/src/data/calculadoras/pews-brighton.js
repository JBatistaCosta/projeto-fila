// Brighton PEWS (Monaghan 2005), conforme a Tabela 1 de Özel et al. 2024. Texto próprio. Status: a conferir.
const opcoes = (lista) => lista.map(([valor, rotulo, pontos]) => ({ valor, rotulo, pontos }));
const n = (x) => Number(x);
function analisar(v) {
    const comp = n(v.comportamento);
    const cv = Math.max(n(v.cor), n(v.fcAlta));
    const resp = Math.max(n(v.fr), n(v.esforco), n(v.o2));
    const extra = v.extra ? 2 : 0;
    return { comp, cv, resp, extra, total: comp + cv + resp + extra };
}
const pt = (x) => `${x} ${x === 1 ? 'ponto' : 'pontos'}`;
export default {
    id: 'pews-brighton',
    nome: 'PEWS Brighton (original): comportamento, cardiovascular e respiratório',
    tipo: 'formula',
    especialidades: ['pediatria', 'urgencia'],
    finalidade: 'Somar de 0 a 3 pontos em três domínios (comportamento, cardiovascular e respiratório) mais 2 pontos extras, para sinalizar deterioração clínica da criança internada.',
    populacao: 'Crianças internadas (a escala original foi desenvolvida para enfermaria pediátrica e depois usada em emergência e trauma).',
    naoUsarSe: [
        'É escala de alerta, não de diagnóstico: valorize a impressão clínica e a preocupação da família mesmo com pontuação baixa.',
        'Em cada domínio vale o item mais grave presente (pontua-se começando pelo parâmetro mais grave).',
        'Os valores "acima/abaixo do normal" dependem da idade: use a tabela de referência do seu serviço.',
    ],
    campos: [
        { id: 'comportamento', rotulo: 'Comportamento / aparência', tipo: 'escolha', padrao: '0', opcoes: opcoes([['0', 'Responsivo, comportamento adequado', 0], ['1', 'Sonolento ou agitado, mas consolável', 1], ['2', 'Irritado ou agitado e não consolável', 2], ['3', 'Letárgico, confuso ou com resposta reduzida a estímulo doloroso', 3]]) },
        { id: 'cor', rotulo: 'Cardiovascular: cor e perfusão', tipo: 'escolha', padrao: '0', opcoes: opcoes([['0', 'Rosado ou enchimento capilar de 1 a 2 segundos', 0], ['1', 'Pálido ou enchimento capilar de 3 segundos', 1], ['2', 'Acinzentado ou cianótico, ou enchimento capilar de 4 segundos', 2], ['3', 'Acinzentado e moteado, ou enchimento capilar de 5 segundos ou mais', 3]]) },
        { id: 'fcAlta', rotulo: 'Cardiovascular: frequência cardíaca (comparada ao normal da idade)', tipo: 'escolha', padrao: '0', opcoes: opcoes([['0', 'Dentro do normal', 0], ['2', 'Mais de 20 bpm acima do normal', 2], ['3', 'Mais de 30 bpm acima do normal ou bradicardia', 3]]) },
        { id: 'fr', rotulo: 'Respiratório: frequência respiratória (comparada ao normal da idade)', tipo: 'escolha', padrao: '0', opcoes: opcoes([['0', 'Dentro do normal', 0], ['1', 'Mais de 10 irpm acima do normal', 1], ['2', 'Mais de 20 irpm acima do normal', 2], ['3', 'Mais de 5 irpm abaixo do normal, com retração', 3]]) },
        { id: 'esforco', rotulo: 'Respiratório: esforço', tipo: 'escolha', padrao: '0', opcoes: opcoes([['0', 'Sem retração', 0], ['1', 'Retração leve', 1], ['2', 'Retrações', 2], ['3', 'Gemido', 3]]) },
        { id: 'o2', rotulo: 'Respiratório: oxigênio (litros/min no cateter comum; FiO2 no cateter de alto fluxo)', tipo: 'escolha', padrao: '0', opcoes: opcoes([['0', 'Sem oxigênio', 0], ['1', 'Mais de 30% de FiO2 ou mais de 3 L/min', 1], ['2', 'Mais de 40% de FiO2 ou mais de 6 L/min', 2], ['3', 'Mais de 50% de FiO2 ou mais de 8 L/min', 3]]) },
        { id: 'extra', rotulo: 'Vômitos persistentes após cirurgia, ou nebulização a cada 20 minutos (inclusive contínua)', tipo: 'sim_nao', pontos: 2 },
    ],
    calcular: (v) => analisar(v).total,
    casasDecimais: 0,
    unidadeResultado: 'pontos',
    extras: (v) => {
        const a = analisar(v);
        const out = [
            { rotulo: 'Comportamento', texto: pt(a.comp) },
            { rotulo: 'Cardiovascular', texto: pt(a.cv) },
            { rotulo: 'Respiratório', texto: pt(a.resp) },
            { rotulo: 'Vômito ou nebulização', texto: pt(a.extra) },
        ];
        if (a.comp === 3 || a.cv === 3 || a.resp === 3) out.push({ rotulo: 'Atenção', texto: 'há domínio com 3 pontos (valor máximo do domínio)' });
        return out;
    },
    faixas: [
        { de: 0, rotulo: 'Pontuação total', interpretacao: 'Quanto maior a pontuação, maior o risco de deterioração. O artigo não define faixas oficiais; estudos usaram cortes diferentes (3 pontos ou mais em pediatria geral; acima de 3,5 e de 6,5 em trauma grave).' },
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Özel A et al. Pediatric Early Warning Score (PEWS) in predicting prognosis of critical pediatric trauma patients: a retrospective study. Braz J Anesthesiol 2024;74(5):844540 (Tabela 1: Brighton PEWS).', link: 'https://doi.org/10.1016/j.bjane.2024.844540' },
        { citacao: 'Monaghan A. Detecting and managing deterioration in children. Paediatr Nurs 2005;17(1):32-35 (escala original).', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Monaghan+Detecting+and+managing+deterioration+in+children+Paediatr+Nurs+2005' },
    ],
    versao: '1', atualizadoEm: '2026-12-02',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Escala publicada; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    revisao: [
        { id: 'origem', rotulo: 'Origem da tabela', descricao: 'Itens tirados da Tabela 1 de Özel 2024 (que cita Monaghan 2005); o artigo original de 2005 não foi lido.' },
        { id: 'mais2', rotulo: '+2 pontos', descricao: 'O artigo diz "a cada 20 minutos" de nebulização; o POP do Rio diz 15 minutos; aqui é um único item de +2, como no artigo.' },
        { id: 'sem-faixas', rotulo: 'Sem faixas oficiais', descricao: 'O artigo não traz faixas de risco; só cortes de estudos. Definir se o serviço quer faixas próprias.' },
    ],
    casosTeste: [
        { valores: {}, valor: 0 },
        { valores: { comportamento: '1', cor: '1' }, valor: 2 },
        { valores: { cor: '1', fcAlta: '2' }, valor: 2 },
        { valores: { fr: '1', esforco: '2', o2: '1' }, valor: 2 },
        { valores: { comportamento: '3', cor: '2', fcAlta: '3', fr: '3', esforco: '1', o2: '2', extra: true }, valor: 11 },
    ],
};
