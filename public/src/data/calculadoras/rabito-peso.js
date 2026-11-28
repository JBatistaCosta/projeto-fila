// Peso estimado em pacientes acamados (Rabito 2006). Texto próprio. Status: a conferir.
export default {
    id: 'rabito-peso',
    nome: 'Peso estimado em paciente acamado (Rabito 2006)',
    tipo: 'formula',
    especialidades: ['clinica_medica', 'endocrinologia'],
    finalidade: 'Estimar o peso de paciente hospitalizado que não pode ser pesado, por três circunferências e o sexo.',
    populacao: 'Adultos hospitalizados brasileiros (derivação com 368 pacientes). Sugerida pelos autores para pacientes acamados.',
    naoUsarSe: [
        'É estimativa (erro médio de cerca de 6% no estudo). Não usar para dosar medicamento que exija peso medido quando houver como pesar.',
        'Edema importante, ascite, anasarca, amputação ou paralisia de membros podem invalidar as medidas.',
    ],
    campos: [
        { id: 'sexo', rotulo: 'Sexo', tipo: 'escolha', doPaciente: 'sexo', opcoes: [{ valor: 'M', rotulo: 'Masculino', pontos: 0 }, { valor: 'F', rotulo: 'Feminino', pontos: 0 }] },
        { id: 'cb', rotulo: 'Circunferência do braço', tipo: 'numero', unidade: 'cm', min: 10, max: 70, passo: 0.1 },
        { id: 'ca', rotulo: 'Circunferência abdominal', tipo: 'numero', unidade: 'cm', min: 40, max: 200, passo: 0.1 },
        { id: 'cp', rotulo: 'Circunferência da panturrilha', tipo: 'numero', unidade: 'cm', min: 15, max: 70, passo: 0.1 },
    ],
    calcular: (v) => 0.5759 * Number(v.cb) + 0.5263 * Number(v.ca) + 1.2452 * Number(v.cp) - 4.8689 * (v.sexo === 'F' ? 2 : 1) - 32.9241,
    casasDecimais: 1,
    unidadeResultado: 'kg',
    faixas: [
        { de: -1000, rotulo: 'Peso estimado', interpretacao: 'Valor estimado, não medido. Anote no prontuário que o peso é estimado (Rabito).' },
    ],
    notas: [
        'Precisão: no estudo original, erro médio de 6,0% do peso, correlação r = 0,94 e média estimada semelhante à real (p = 0,94). Em outro estudo (Melo 2014, 142 adultos hospitalizados, a equação com sexo) o peso foi superestimado em média 3,2 kg nos homens e 3,0 kg nas mulheres.',
        'Peso (kg) = 0,5759 × braço + 0,5263 × abdome + 1,2452 × panturrilha − 4,8689 × sexo − 32,9241 (sexo: masculino = 1, feminino = 2; circunferências em cm). r = 0,94.',
        'O resumo do artigo traz o sinal negativo da constante; um quadro de revisão traz "±". Conferir no artigo original.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Rabito EI, Vannucchi GB, Suen VMM, Neto LLC, Marchini JS. Weight and height prediction of immobilized patients. Rev Nutr. 2006;19(6):655-61.', link: 'https://search.bvsalud.org/gim/resource/pt/lil-442904' },
        { citacao: 'Melo et al. Análise comparativa de fórmulas de estimativa de peso e altura em adultos hospitalizados (n = 142). Rev Bras Cineantropom Desempenho Hum. 2014 (quadro de fórmulas).', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Melo+estimativa+peso+altura+adultos+hospitalizados+Rev+Bras+Cineantropom+Desempenho+Hum+2014' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Equação publicada; textos próprios.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'coeficientes', rotulo: 'Coeficientes', descricao: 'Vieram de resumo colado; conferir no artigo (Rabito 2006).' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { sexo: 'M', cb: '30', ca: '90', cp: '34' }, valor: 69.2, faixa: 'Peso estimado' },
        { valores: { sexo: 'F', cb: '28', ca: '85', cp: '32' }, valor: 58.0, faixa: 'Peso estimado' },
    ],
};
