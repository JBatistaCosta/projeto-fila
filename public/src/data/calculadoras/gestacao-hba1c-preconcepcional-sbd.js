// HbA1c antes de engravidar, com diabetes pré-gestacional (Diretriz SBD 2026, R2 e R3). Texto próprio. Status: a conferir.
// Resultado: 0 ideal (até 6,0%), 1 aceitável (até 6,5% com risco de hipoglicemia), 2 acima da meta, 3 acima de 9% (evitar gestação).
export default {
    id: 'gestacao-hba1c-preconcepcional-sbd',
    nome: 'HbA1c para engravidar com diabetes (SBD)',
    tipo: 'formula',
    especialidades: ['endocrinologia', 'clinica_medica'],
    finalidade: 'Conferir se a HbA1c está na meta para uma mulher com diabetes pré-gestacional planejar a gravidez.',
    populacao: 'Mulheres com diabetes (tipo 1 ou 2) que planejam engravidar.',
    naoUsarSe: [
        'A meta vale para HbA1c por método HPLC (cromatografia líquida de alta eficiência). Se não for possível, o valor deve ficar o mais próximo possível do normal.',
        'A meta de 6,0% deve ser alcançada sem hipoglicemia.',
    ],
    campos: [
        { id: 'hba1c', rotulo: 'HbA1c', tipo: 'numero', unidade: '%', min: 3, max: 20, passo: 0.1 },
        { id: 'riscoHipo', rotulo: 'Risco elevado de hipoglicemia com tratamento intensivo com insulina', tipo: 'sim_nao', pontos: 0 },
    ],
    calcular: (v) => (Number(v.hba1c) > 9 ? 3 : Number(v.hba1c) <= 6.0 ? 0 : Number(v.hba1c) <= 6.5 && v.riscoHipo ? 1 : 2),
    ocultarValor: true,
    casasDecimais: 0,
    unidadeResultado: '',
    faixas: [
        { de: 0, rotulo: 'Na meta ideal (6,0% ou menos)', interpretacao: 'HbA1c de 6,0% ou menos, nível ideal para engravidar quando atingido sem hipoglicemia.',
            recomendacao: 'Manter o controle e os cuidados pré-concepcionais: ácido fólico até a 12ª semana, revisão de medicamentos contraindicados na gestação e avaliação de retinopatia e doença renal.' },
        { de: 1, rotulo: 'Aceitável (até 6,5%, com risco de hipoglicemia)', interpretacao: 'Entre 6,1% e 6,5% é aceitável apenas quando o risco de hipoglicemia com insulina intensiva é elevado.',
            recomendacao: 'Meta aceitável de até 6,5% neste cenário; manter o cuidado com hipoglicemia e os cuidados pré-concepcionais.' },
        { de: 2, rotulo: 'Acima da meta', interpretacao: 'HbA1c acima da meta de 6,0% (ou de 6,5% quando há risco elevado de hipoglicemia).',
            recomendacao: 'Otimizar o controle glicêmico antes de engravidar e manter contracepção eficaz até atingir a meta. A diretriz sugere medir a HbA1c mensalmente até chegar a menos de 6%.' },
        { de: 3, rotulo: 'Acima de 9%: evitar gravidez por ora', interpretacao: 'HbA1c acima de 9%: a diretriz recomenda aconselhar a evitar a gestação até melhor controle.',
            recomendacao: 'Aconselhar a evitar a gestação até alcançar melhor controle glicêmico; manter contracepção eficaz enquanto isso.' },
    ],
    recomendacoesFonte: 'Diretriz da SBD 2026, Planejamento, metas e monitorização do diabetes na gestação: recomendações R1 a R3, R5 e R7.',
    notas: [
        'R2: nível ideal de 6,0% por HPLC sem hipoglicemia (classe IIa, nível B); aceitável até 6,5% se houver risco elevado de hipoglicemia. R3: HbA1c acima de 9% pede evitar a gestação (classe I, nível B).',
        'Risco de malformações aumenta com a HbA1c no período da concepção; o planejamento reduz malformações e mortalidade perinatal.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Sociedade Brasileira de Diabetes. Planejamento, metas e monitorização do diabetes durante a gestação. Diretriz da SBD, edição 2026. DOI 10.29327/5937145.2026-1.', link: 'https://diretriz.diabetes.org.br/' },
    ],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Metas publicadas; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { hba1c: '5.9' }, valor: 0, faixa: 'Na meta ideal (6,0% ou menos)' },
        { valores: { hba1c: '6.4', riscoHipo: true }, valor: 1, faixa: 'Aceitável (até 6,5%, com risco de hipoglicemia)' },
        { valores: { hba1c: '6.4' }, valor: 2, faixa: 'Acima da meta' },
        { valores: { hba1c: '9.4', riscoHipo: true }, valor: 3, faixa: 'Acima de 9%: evitar gravidez por ora' },
    ],
};
