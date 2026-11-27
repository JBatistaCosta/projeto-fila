// Risco de doença cardiovascular aterosclerótica em 10 anos: Pooled Cohort Equations (ACC/AHA 2013). Texto próprio. Status: a conferir.
// Coeficientes conferidos contra o pacote aberto "preventr" (MIT) e contra os exemplos clássicos do ACC (55 anos, colesterol 213, HDL 50, PAS 120 sem tratamento, sem diabetes nem tabagismo: 2,1% mulher branca, 3,0% mulher negra, 6,1% homem negro).
export function riscoPce(v) {
    const negro = v.raca === 'N';
    const tx = !!v.antiHas, fuma = v.fuma ? 1 : 0, dm = v.dm ? 1 : 0;
    const la = Math.log(Number(v.idade)), lt = Math.log(Number(v.col)), lh = Math.log(Number(v.hdl)), ls = Math.log(Number(v.pas));
    let s, media, s0;
    if (v.sexo === 'F' && negro) {
        s = 17.114 * la + 0.940 * lt - 18.920 * lh + 4.475 * la * lh + (tx ? 29.291 : 27.820) * ls + (tx ? -6.432 : -6.087) * la * ls + 0.691 * fuma + 0.874 * dm;
        media = 86.6081; s0 = 0.9533;
    } else if (v.sexo === 'F') {
        s = -29.799 * la + 4.884 * la * la + 13.540 * lt - 3.114 * la * lt - 13.578 * lh + 3.149 * la * lh + (tx ? 2.019 : 1.957) * ls + 7.574 * fuma - 1.665 * la * fuma + 0.661 * dm;
        media = -29.1817; s0 = 0.9665;
    } else if (negro) {
        s = 2.469 * la + 0.302 * lt - 0.307 * lh + (tx ? 1.916 : 1.809) * ls + 0.549 * fuma + 0.645 * dm;
        media = 19.5425; s0 = 0.8954;
    } else {
        s = 12.344 * la + 11.853 * lt - 2.664 * la * lt - 7.990 * lh + 1.769 * la * lh + (tx ? 1.797 : 1.764) * ls + 7.837 * fuma - 1.795 * la * fuma + 0.658 * dm;
        media = 61.1816; s0 = 0.9144;
    }
    return 1 - Math.pow(s0, Math.exp(s - media));
}

export default {
    id: 'pce-2013',
    nome: 'Risco de DCV aterosclerótica em 10 anos (Pooled Cohort Equations, ACC/AHA)',
    tipo: 'formula',
    especialidades: ['cardiologia', 'clinica_medica'],
    finalidade: 'Estimar a chance, em 10 anos, de um primeiro evento aterosclerótico (infarto, morte coronariana ou AVC), em prevenção primária.',
    populacao: 'Adultos de 40 a 79 anos sem doença cardiovascular aterosclerótica, não usando estatina como indicação já definida. Derivada em coortes dos Estados Unidos (brancos e negros).',
    naoUsarSe: [
        'Não usar em quem já tem doença cardiovascular aterosclerótica.',
        'Tende a superestimar o risco em várias populações (inclusive a brasileira); a Diretriz Brasileira de Dislipidemias 2025 adota o PREVENT. Considere a calculadora PREVENT desta aba.',
        'Só há equações para pessoas brancas e negras. Para outras origens, a prática é usar a equação de brancos, com mais incerteza.',
        'Fora das faixas validadas: colesterol total 130 a 320, HDL 20 a 100 mg/dL, pressão sistólica 90 a 200 mmHg.',
    ],
    campos: [
        { id: 'sexo', rotulo: 'Sexo', tipo: 'escolha', doPaciente: 'sexo', opcoes: [{ valor: 'M', rotulo: 'Masculino', pontos: 0 }, { valor: 'F', rotulo: 'Feminino', pontos: 0 }] },
        { id: 'raca', rotulo: 'Equação a usar (origem)', tipo: 'escolha', padrao: 'B', opcoes: [{ valor: 'B', rotulo: 'Branco ou outra origem', pontos: 0 }, { valor: 'N', rotulo: 'Negro', pontos: 0 }] },
        { id: 'idade', rotulo: 'Idade', tipo: 'numero', unidade: 'anos', min: 40, max: 79, passo: 1, doPaciente: 'idade' },
        { id: 'col', rotulo: 'Colesterol total', tipo: 'numero', unidade: 'mg/dL', min: 130, max: 320, passo: 1 },
        { id: 'hdl', rotulo: 'HDL-colesterol', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 100, passo: 1 },
        { id: 'pas', rotulo: 'Pressão sistólica', tipo: 'numero', unidade: 'mmHg', min: 90, max: 200, passo: 1 },
        { id: 'antiHas', rotulo: 'Usa anti-hipertensivo', tipo: 'sim_nao', pontos: 0 },
        { id: 'dm', rotulo: 'Diabetes', tipo: 'sim_nao', pontos: 0 },
        { id: 'fuma', rotulo: 'Fumante atual', tipo: 'sim_nao', pontos: 0 },
    ],
    calcular: (v) => riscoPce(v) * 100,
    casasDecimais: 1,
    unidadeResultado: '%',
    faixas: [
        { de: 0, rotulo: 'Risco baixo (menor que 5%)', interpretacao: 'Risco estimado em 10 anos abaixo de 5%.' },
        { de: 5, rotulo: 'Risco limítrofe (5% a menos de 7,5%)', interpretacao: 'Risco estimado em 10 anos de 5% a menos de 7,5%.' },
        { de: 7.5, rotulo: 'Risco intermediário (7,5% a menos de 20%)', interpretacao: 'Risco estimado em 10 anos de 7,5% a menos de 20%.' },
        { de: 20, rotulo: 'Risco alto (20% ou mais)', interpretacao: 'Risco estimado em 10 anos de 20% ou mais.' },
    ],
    notas: [
        'Categorias (menor que 5%, 5 a 7,4%, 7,5 a 19,9%, 20% ou mais) são as da diretriz americana de colesterol 2018; a diretriz brasileira usa outros critérios. A conferir.',
        'Equação de 2013 (a versão revisada de 2018 não foi incluída). Colesterol em mg/dL.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Goff DC Jr, Lloyd-Jones DM, Bennett G, et al. 2013 ACC/AHA guideline on the assessment of cardiovascular risk. Circulation. 2014;129(25 Suppl 2):S49-73.', link: 'https://doi.org/10.1161/01.cir.0000437741.48606.98' },
        { citacao: 'Mayer MG. preventr: an implementation of the PREVENT and Pooled Cohort Equations (pacote R, licença MIT).', link: 'https://cran.r-project.org/package=preventr' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Equações publicadas; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { sexo: 'F', raca: 'B', idade: '55', col: '213', hdl: '50', pas: '120', antiHas: false, dm: false, fuma: false }, valor: 2.1, faixa: 'Risco baixo (menor que 5%)' },
        { valores: { sexo: 'F', raca: 'N', idade: '55', col: '213', hdl: '50', pas: '120', antiHas: false, dm: false, fuma: false }, valor: 3.0, faixa: 'Risco baixo (menor que 5%)' },
        { valores: { sexo: 'M', raca: 'N', idade: '55', col: '213', hdl: '50', pas: '120', antiHas: false, dm: false, fuma: false }, valor: 6.1, faixa: 'Risco limítrofe (5% a menos de 7,5%)' },
    ],
};
