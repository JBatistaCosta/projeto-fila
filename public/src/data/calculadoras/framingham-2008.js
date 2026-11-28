// Escore de Risco Global (Framingham 2008, doença cardiovascular total em 10 anos) = base da calculadora ER2020 da SBC. Texto próprio. Status: a conferir.
// Coeficientes de D'Agostino RB et al., Circulation 2008;117:743-753 (modelo geral com colesterol), conferir com o artigo.
const COEF = {
    F: { idade: 2.32888, col: 1.20904, hdl: -0.70833, pasNao: 2.76157, pasTrat: 2.82263, fuma: 0.52873, dm: 0.69154, media: 26.1931, s0: 0.95012 },
    M: { idade: 3.06117, col: 1.12370, hdl: -0.93263, pasNao: 1.93303, pasTrat: 1.99881, fuma: 0.65451, dm: 0.57367, media: 23.9802, s0: 0.88936 },
};
export function riscoFramingham2008(v) {
    const c = COEF[v.sexo];
    const soma = c.idade * Math.log(v.idade) + c.col * Math.log(v.col) + c.hdl * Math.log(v.hdl)
        + (v.antiHas ? c.pasTrat : c.pasNao) * Math.log(v.pas) + (v.fuma ? c.fuma : 0) + (v.dm ? c.dm : 0);
    return 1 - Math.pow(c.s0, Math.exp(soma - c.media));
}
// Categorias da Diretriz Brasileira de Prevenção Cardiovascular 2019 (escore de risco global): baixo < 5%; intermediário 5 a 20% (homem) ou 5 a 10% (mulher); alto > 20% (homem) ou > 10% (mulher)
const categoria = (v, pct) => (pct < 5 ? 'baixo (menor que 5%)' : pct <= (v.sexo === 'M' ? 20 : 10) ? (v.sexo === 'M' ? 'intermediário (5 a 20%)' : 'intermediário (5 a 10%)') : (v.sexo === 'M' ? 'alto (acima de 20%)' : 'alto (acima de 10%)'));
export default {
    id: 'framingham-2008',
    nome: 'Escore de Risco Global, Framingham 2008 (ER2020 da SBC)',
    tipo: 'formula',
    especialidades: ['cardiologia', 'clinica_medica', 'endocrinologia'],
    finalidade: 'Estimar o risco de doença cardiovascular total em 10 anos pelo escore de Framingham 2008, usado na calculadora ER2020 da SBC, e classificar em baixo, intermediário ou alto.',
    populacao: 'Adultos de 30 a 74 anos, sem doença cardiovascular estabelecida.',
    naoUsarSe: [
        'Não usar em quem já tem doença cardiovascular aterosclerótica (prevenção secundária) ou em condições de risco alto por si só (por exemplo, diabetes com lesão de órgão-alvo, doença renal crônica avançada).',
        'Estima doença cardiovascular TOTAL (inclui angina, insuficiência cardíaca, claudicação, AVC), por isso costuma dar valores maiores que o PREVENT e o Pooled Cohort, que miram eventos mais específicos. Não misturar os cortes de risco entre os modelos.',
    ],
    campos: [
        { id: 'sexo', rotulo: 'Sexo', tipo: 'escolha', doPaciente: 'sexo', opcoes: [{ valor: 'M', rotulo: 'Masculino', pontos: 0 }, { valor: 'F', rotulo: 'Feminino', pontos: 0 }] },
        { id: 'idade', rotulo: 'Idade', tipo: 'numero', unidade: 'anos', min: 30, max: 74, passo: 1, doPaciente: 'idade' },
        { id: 'col', rotulo: 'Colesterol total', tipo: 'numero', unidade: 'mg/dL', min: 100, max: 405, passo: 1 },
        { id: 'hdl', rotulo: 'HDL-colesterol', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 100, passo: 1 },
        { id: 'pas', rotulo: 'Pressão sistólica', tipo: 'numero', unidade: 'mmHg', min: 90, max: 200, passo: 1 },
        { id: 'antiHas', rotulo: 'Usa anti-hipertensivo', tipo: 'sim_nao', pontos: 0 },
        { id: 'dm', rotulo: 'Diabetes', tipo: 'sim_nao', pontos: 0 },
        { id: 'fuma', rotulo: 'Fumante atual', tipo: 'sim_nao', pontos: 0 },
    ],
    calcular: (v) => riscoFramingham2008(v) * 100,
    extras: (v) => [{ rotulo: 'Categoria pelo escore de risco global (Diretriz de Prevenção Cardiovascular 2019)', texto: categoria(v, riscoFramingham2008(v) * 100) }],
    casasDecimais: 1,
    unidadeResultado: '% (doença cardiovascular total em 10 anos)',
    faixas: [],
    notas: [
        'Categorias usadas pela diretriz brasileira de 2019: baixo risco abaixo de 5%; intermediário de 5 a 20% no homem e de 5 a 10% na mulher; alto acima de 20% no homem e acima de 10% na mulher. Conferir com a diretriz.',
        'Agravantes de risco (história familiar precoce, síndrome metabólica, escore de cálcio, entre outros) podem reclassificar o paciente e não entram nesta fórmula.',
        'A Diretriz Brasileira de Dislipidemias 2025 passou a adotar o PREVENT para o risco; esta calculadora existe para comparar com o escore antigo, ainda usado em calculadoras da SBC.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'D\'Agostino RB Sr, Vasan RS, Pencina MJ et al. General cardiovascular risk profile for use in primary care: the Framingham Heart Study. Circulation 2008;117(6):743-753.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=D%27Agostino+General+cardiovascular+risk+profile+for+use+in+primary+care+Framingham+2008' },
        { citacao: 'Sociedade Brasileira de Cardiologia. Diretriz Brasileira de Prevenção Cardiovascular. Arq Bras Cardiol 2019 (categorias de risco).', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Diretriz+de+Preven%C3%A7%C3%A3o+Cardiovascular+2019+Sociedade+Brasileira+de+Cardiologia' },
    ],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir; coeficientes e categorias pedem conferência com os artigos.',
    licenca: 'Equação publicada; textos próprios.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'coeficientes', rotulo: 'Coeficientes (homens e mulheres)', descricao: 'Escritos de memória; comparar com D\'Agostino 2008.' }, { id: 'cortes', rotulo: 'Categorias de risco (diretriz SBC)', descricao: 'Cortes por sexo escritos de memória.' }],
    status: 'a_conferir',
    casosTeste: [
        // mulher de 54 anos, fumante, tratada para hipertensão: 15,6% (alto risco; a calculadora ER2020 da SBC também classificou como alto risco)
        { valores: { sexo: 'F', idade: '54', col: '245', hdl: '39', pas: '120', antiHas: true, dm: false, fuma: true }, valor: 15.6 },
        { valores: { sexo: 'M', idade: '61', col: '180', hdl: '47', pas: '124' }, valor: 12.9 },
        { valores: { sexo: 'M', idade: '55', col: '213', hdl: '45', pas: '120' }, valor: 11.2 },
    ],
};
