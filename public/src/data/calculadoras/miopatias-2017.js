// Critérios EULAR/ACR 2017 para miopatias inflamatórias idiopáticas (adultas e juvenis). Pesos conferidos na Tabela 2 do artigo oficial (PDF do ACR). Texto próprio. Status: a conferir.
// Cada item tem dois pesos: [sem biópsia muscular, com biópsia muscular]. Biópsia só pontua quando "há biópsia" está marcado.
const ITENS = [
    { id: 'msup', rotulo: 'Fraqueza simétrica, em geral progressiva, dos músculos proximais dos membros superiores (teste de força objetivo, dos dois lados)', pesos: [0.7, 0.7] },
    { id: 'minf', rotulo: 'Fraqueza simétrica, em geral progressiva, dos músculos proximais dos membros inferiores (teste de força objetivo, dos dois lados)', pesos: [0.8, 0.5] },
    { id: 'pescoco', rotulo: 'Flexores do pescoço relativamente mais fracos que os extensores', pesos: [1.9, 1.6] },
    { id: 'proxdist', rotulo: 'Nas pernas, músculos proximais relativamente mais fracos que os distais', pesos: [0.9, 1.2] },
    { id: 'heliotropo', rotulo: 'Erupção heliotrópica (manchas violáceas ou eritematosas nas pálpebras ou ao redor dos olhos, muitas vezes com edema periorbitário)', pesos: [3.1, 3.2] },
    { id: 'papulas', rotulo: 'Pápulas de Gottron (pápulas eritematosas a violáceas nas faces extensoras das articulações, às vezes descamativas)', pesos: [2.1, 2.7] },
    { id: 'sinal', rotulo: 'Sinal de Gottron (máculas eritematosas a violáceas, não palpáveis, nas faces extensoras das articulações)', pesos: [3.3, 3.7] },
    { id: 'disfagia', rotulo: 'Disfagia ou dismotilidade esofágica', pesos: [0.7, 0.6] },
    { id: 'jo1', rotulo: 'Anticorpo anti-Jo-1 presente (teste padronizado e validado)', pesos: [3.9, 3.8] },
    { id: 'enzimas', rotulo: 'CK, LDH, AST ou ALT elevadas (maior valor da evolução acima do limite superior)', pesos: [1.3, 1.4] },
    { id: 'endomisial', rotulo: 'Biópsia: infiltrado de células mononucleares no endomísio, ao redor das fibras sem invadi-las', pesos: [0, 1.7], biopsia: true },
    { id: 'perimisial', rotulo: 'Biópsia: infiltrado de células mononucleares no perimísio e/ou ao redor de vasos', pesos: [0, 1.2], biopsia: true },
    { id: 'perifascicular', rotulo: 'Biópsia: atrofia perifascicular', pesos: [0, 1.9], biopsia: true },
    { id: 'vacuolos', rotulo: 'Biópsia: vacúolos com borda (rimmed vacuoles)', pesos: [0, 3.1], biopsia: true },
];
const idadePontos = (idade, comBiopsia) => (idade >= 40 ? (comBiopsia ? 2.2 : 2.1) : idade >= 18 ? (comBiopsia ? 1.5 : 1.3) : 0);
export const pontos = (v) => {
    const b = !!v.biopsia;
    let s = idadePontos(v.idade, b);
    for (const it of ITENS) if (v[it.id] && (b || !it.biopsia)) s += it.pesos[b ? 1 : 0];
    return Number(s.toFixed(1));
};
const classificar = (s, b) => {
    const [definitiva, provavel, possivel] = b ? [8.7, 6.7, 6.5] : [7.5, 5.5, 5.3];
    if (s >= definitiva) return 'Miopatia inflamatória definitiva (probabilidade de 90% ou mais)';
    if (s >= provavel) return 'Miopatia inflamatória provável (probabilidade de 55% a menos de 90%)';
    if (s >= possivel) return 'Miopatia inflamatória possível (probabilidade de 50% a menos de 55%)';
    return 'Não classificado como miopatia inflamatória (probabilidade abaixo de 50%)';
};
/** Árvore de subclassificação (Figura 2 do artigo). Só vale para quem já é classificado como miopatia inflamatória (probabilidade de 55% ou mais). */
export const subtipo = (v) => {
    const pele = !!(v.heliotropo || v.papulas || v.sinal);
    if (v.idade < 18) return pele ? 'Dermatomiosite juvenil' : 'Miosite juvenil que não é dermatomiosite juvenil (definida por opinião de especialistas; polimiosite juvenil e outras não se separam por estes critérios)';
    if (pele) return (v.msup || v.minf || v.pescoco || v.proxdist) ? 'Dermatomiosite' : 'Dermatomiosite amiopática (sem fraqueza objetiva)';
    if ((v.flexoresDedos && v.semResposta) || (v.biopsia && v.vacuolos)) return 'Miosite com corpos de inclusão';
    return 'Polimiosite (inclui miopatia necrosante imunomediada, que estes critérios não separam)';
};
export default {
    id: 'miopatias-2017',
    nome: 'Miopatias inflamatórias (adulto e juvenil): critérios EULAR/ACR 2017',
    tipo: 'formula',
    especialidades: ['reumatologia', 'clinica_medica', 'neurologia', 'pediatria'],
    finalidade: 'Classificar miopatia inflamatória idiopática (dermatomiosite, polimiosite, miosite com corpos de inclusão e outras) somando pesos clínicos, laboratoriais e, se houver, de biópsia muscular.',
    populacao: 'Adultos e crianças com suspeita de miopatia inflamatória, quando nenhuma outra explicação melhor existe para os sinais e sintomas.',
    naoUsarSe: [
        'São critérios de classificação, não de diagnóstico, e só valem se nenhuma outra explicação melhor existe para o quadro.',
        'Em quem tem erupção patognomônica de dermatomiosite ou dermatomiosite juvenil, use a versão sem biópsia; sem erupção cutânea, a biópsia muscular é necessária para classificar (consenso de especialistas citado no artigo).',
        'A pontuação de idade só vale a partir de 18 anos; antes disso a idade de início soma 0.',
        'O subtipo (dermatomiosite, miosite com corpos de inclusão, polimiosite etc.) só aparece para quem já atinge o corte de provável (55%); polimiosite juvenil, miopatia necrosante imunomediada e dermatomiosite hipomiopática não se separam por estes critérios.',
    ],
    campos: [
        { id: 'idade', rotulo: 'Idade ao início do primeiro sintoma atribuído à doença', tipo: 'numero', unidade: 'anos', min: 0, max: 110, passo: 1 },
        { id: 'biopsia', rotulo: 'Há resultado de biópsia muscular (usa a versão com biópsia)', tipo: 'sim_nao' },
        ...ITENS.map(it => ({ id: it.id, rotulo: it.rotulo, tipo: 'sim_nao', ...(it.biopsia ? { dica: 'Só pontua com "há biópsia" marcado.' } : {}) })),
        { id: 'flexoresDedos', rotulo: 'Só para o subtipo: fraqueza dos flexores dos dedos', tipo: 'sim_nao', dica: 'Não soma pontos. Entra só na árvore de subclassificação (miosite com corpos de inclusão).' },
        { id: 'semResposta', rotulo: 'Só para o subtipo: não melhorou com o tratamento', tipo: 'sim_nao', dica: 'Não soma pontos. Entra só na árvore de subclassificação (miosite com corpos de inclusão).' },
    ],
    calcular: (v) => pontos(v),
    casasDecimais: 1,
    unidadeResultado: 'pontos',
    formatarValor: (x) => `${x.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} pontos`,
    extras: (v) => { const s = pontos(v), b = !!v.biopsia; return [
        { rotulo: 'Versão usada', texto: b ? 'com biópsia muscular' : 'sem biópsia muscular' },
        { rotulo: 'Classificação', texto: classificar(s, b) },
        { rotulo: 'Cortes desta versão', texto: b ? 'possível ≥ 6,5; provável ≥ 6,7; definitiva ≥ 8,7' : 'possível ≥ 5,3; provável ≥ 5,5; definitiva ≥ 7,5' },
        ...(s >= (b ? 6.7 : 5.5) ? [{ rotulo: 'Subtipo pela árvore de subclassificação', texto: subtipo(v) }] : []),
    ]; },
    avisosPopulacao: [{ quando: (v) => v.idade < 18, texto: 'Menor de 18 anos: a idade de início soma 0 pontos; em dermatomiosite juvenil com erupção típica, use a versão sem biópsia.' }],
    faixas: [],
    cid10Sugeridos: ['M33.2', 'M33.1', 'G72.4'],
    fontes: [
        { citacao: 'Lundberg IE et al. 2017 European League Against Rheumatism/American College of Rheumatology classification criteria for adult and juvenile idiopathic inflammatory myopathies and their major subgroups. Arthritis Rheumatol 2017;69(12):2271-2282.', link: 'https://doi.org/10.1002/art.40320' },
    ],
    versao: '2', atualizadoEm: '2026-12-04',
    mudancas: [{ versao: '1', data: '2026-12-04', texto: 'Criada a partir da Tabela 2 do artigo oficial (pesos sem e com biópsia).' }, { versao: '2', data: '2026-12-04', texto: 'Acrescentada a árvore de subclassificação (Figura 2) como linha extra do resultado.' }],
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios de classificação publicados pelo EULAR/ACR; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    revisao: [
        { id: 'pesos', rotulo: 'Pesos e cortes', descricao: 'Pesos das duas versões (sem e com biópsia) lidos na Tabela 2 do artigo oficial (PDF do ACR); cortes 5,3/5,5/7,5 e 6,5/6,7/8,7 do texto. Conferir contra a tabela e a calculadora oficial do ACR.' },
        { id: 'arvore', rotulo: 'Árvore de subclassificação', descricao: 'Figura 2 do artigo, lida na imagem: idade < 18 e pele (JDM ou outra miosite juvenil); idade ≥ 18 com pele e fraqueza objetiva (DM) ou sem fraqueza (DM amiopática); sem pele, miosite com corpos de inclusão se (fraqueza dos flexores dos dedos e sem resposta ao tratamento) ou vacúolos com borda na biópsia, senão polimiosite. A leitura de "fraqueza dos flexores dos dedos E sem resposta" vem da legenda da figura e deve ser conferida.' },
    ],
    casosTeste: [
        { valores: { idade: '45', msup: true, heliotropo: true, jo1: true }, valor: 9.8 },
        { valores: { idade: '30', sinal: true, enzimas: true }, valor: 5.9 },
        { valores: { idade: '30', enzimas: true, disfagia: true }, valor: 3.3 },
        { valores: { idade: '45', biopsia: true, enzimas: true, perifascicular: true, perimisial: true }, valor: 6.7 },
        { valores: { idade: '45', enzimas: true, perifascicular: true }, valor: 3.4 },
        { valores: { idade: '12', sinal: true, heliotropo: true }, valor: 6.4 },
    ],
};
