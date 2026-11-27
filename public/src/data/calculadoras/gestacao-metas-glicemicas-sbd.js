// Metas de glicemia capilar na gestação com diabetes (Diretriz SBD 2026). Texto próprio. Status: a conferir.
// Resultado: número de valores fora da meta. Metas (R10 e R11): pré-prandial 65-95, 1 h pós-prandial menor que 140, 2 h pós-prandial menor que 120 mg/dL;
// com risco aumentado de hipoglicemia: jejum 70-99, ao deitar e madrugada 80-120 mg/dL.
function avaliar(v) {
    const itens = [];
    const risco = !!v.riscoHipo;
    if (v.jejum !== undefined) { const [a, b] = risco ? [70, 99] : [65, 95]; itens.push({ rotulo: `Glicemia de jejum (meta ${a} a ${b} mg/dL)`, ok: v.jejum >= a && v.jejum <= b, valor: v.jejum }); }
    if (v.pos1h !== undefined) itens.push({ rotulo: '1 hora após refeição (meta menor que 140 mg/dL)', ok: v.pos1h < 140, valor: v.pos1h });
    if (v.pos2h !== undefined) itens.push({ rotulo: '2 horas após refeição (meta menor que 120 mg/dL)', ok: v.pos2h < 120, valor: v.pos2h });
    if (v.deitar !== undefined) itens.push({ rotulo: 'Ao deitar (meta 80 a 120 mg/dL, risco de hipoglicemia)', ok: v.deitar >= 80 && v.deitar <= 120, valor: v.deitar });
    if (v.madrugada !== undefined) itens.push({ rotulo: 'Madrugada, 2 a 4 h (meta 80 a 120 mg/dL, risco de hipoglicemia)', ok: v.madrugada >= 80 && v.madrugada <= 120, valor: v.madrugada });
    return itens;
}

export default {
    id: 'gestacao-metas-glicemicas-sbd',
    nome: 'Metas de glicemia capilar na gestação com diabetes (SBD)',
    tipo: 'formula',
    especialidades: ['endocrinologia', 'clinica_medica'],
    finalidade: 'Conferir se as glicemias capilares de gestante com diabetes (pré-gestacional ou gestacional) estão dentro das metas da Diretriz da SBD.',
    populacao: 'Gestantes com diabetes mellitus ou diabetes mellitus gestacional que fazem automonitorização da glicemia capilar.',
    naoUsarSe: [
        'Aplica-se a valores de glicemia capilar. As metas de monitorização contínua (tempo no alvo) são outras.',
        'Com risco aumentado de hipoglicemia, a diretriz sobe os alvos: marque a opção para usar jejum de 70 a 99 mg/dL e incluir ao deitar e madrugada.',
        'Cada valor isolado fora da meta deve ser olhado no conjunto do perfil glicêmico, não como decisão isolada.',
    ],
    campos: [
        { id: 'riscoHipo', rotulo: 'Risco aumentado de hipoglicemia', tipo: 'sim_nao', pontos: 0 },
        { id: 'jejum', rotulo: 'Glicemia de jejum (pré-prandial)', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 600, passo: 1, opcional: true },
        { id: 'pos1h', rotulo: 'Glicemia 1 hora após o início da refeição', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 600, passo: 1, opcional: true },
        { id: 'pos2h', rotulo: 'Glicemia 2 horas após o início da refeição', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 600, passo: 1, opcional: true },
        { id: 'deitar', rotulo: 'Glicemia ao deitar', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 600, passo: 1, opcional: true },
        { id: 'madrugada', rotulo: 'Glicemia entre 2 e 4 h da madrugada', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 600, passo: 1, opcional: true },
    ],
    minimoPreenchidos: 1,
    rotuloMinimo: 'pelo menos uma glicemia',
    calcular: (v) => avaliar(v).filter(i => !i.ok).length,
    ocultarValor: true,
    casasDecimais: 0,
    unidadeResultado: '',
    extras: (v) => avaliar(v).map(i => ({ rotulo: i.rotulo, texto: `${i.valor} mg/dL: ${i.ok ? 'dentro da meta' : 'fora da meta'}` })),
    faixas: [
        { de: 0, rotulo: 'Todos os valores dentro das metas', interpretacao: 'Os valores informados estão dentro das metas da diretriz.',
            recomendacao: 'Manter o automonitoramento diário até o parto: perfil de 4 pontos (jejum e 1 h após café, almoço e jantar) em tratamento não farmacológico; de 6 pontos (jejum, 1 h após café, antes do almoço, 1 h após almoço, antes do jantar e 1 h após jantar) em tratamento farmacológico.' },
        { de: 1, rotulo: 'Pelo menos um valor fora da meta', interpretacao: 'Um ou mais valores estão fora das metas da diretriz.',
            recomendacao: 'Avaliar o conjunto do perfil glicêmico e a necessidade de ajuste do tratamento. Metas: pré-prandial 65 a 95 mg/dL; 1 h pós-prandial menor que 140; 2 h pós-prandial menor que 120. Valores abaixo de 70 mg/dL pedem confirmação em sangue capilar.' },
    ],
    recomendacoesFonte: 'Diretriz da SBD 2026, Planejamento, metas e monitorização do diabetes na gestação: recomendações R8 a R11 e R20.',
    notas: [
        'Metas (R10): glicemia pré-prandial de 65 a 95 mg/dL; 1 h pós-prandial menor que 140 mg/dL ou 2 h pós-prandial menor que 120 mg/dL. Com risco aumentado de hipoglicemia (R11): jejum de 70 a 99 mg/dL; ao deitar e na madrugada (2 a 4 h) de 80 a 120 mg/dL.',
        'Sem marcar risco de hipoglicemia, os campos "ao deitar" e "madrugada" são avaliados do mesmo jeito (80 a 120 mg/dL), porque a diretriz só traz meta para essas situações no grupo de risco.',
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
        { valores: { jejum: '85', pos1h: '120', pos2h: '110' }, valor: 0, faixa: 'Todos os valores dentro das metas' },
        { valores: { jejum: '98', pos1h: '150' }, valor: 2, faixa: 'Pelo menos um valor fora da meta' },
        { valores: { jejum: '98', riscoHipo: true }, valor: 0, faixa: 'Todos os valores dentro das metas' },
        { valores: {}, faltando: ['pelo menos uma glicemia'] },
    ],
};
