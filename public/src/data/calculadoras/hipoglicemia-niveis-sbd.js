// Níveis de hipoglicemia (Diretriz SBD 2026, capítulo de metas de controle glicêmico). Texto próprio. Status: a conferir.
// Resultado: 0 sem hipoglicemia, 1 nível 1, 2 nível 2, 3 nível 3.
export default {
    id: 'hipoglicemia-niveis-sbd',
    nome: 'Níveis de hipoglicemia (SBD)',
    tipo: 'formula',
    especialidades: ['endocrinologia', 'clinica_medica', 'urgencia'],
    finalidade: 'Classificar a hipoglicemia em nível 1, 2 ou 3 pela glicemia e pela gravidade do evento.',
    populacao: 'Pessoas com diabetes que usam insulina ou outros medicamentos que causam hipoglicemia.',
    naoUsarSe: [
        'Esta calculadora só classifica; não orienta o tratamento do episódio.',
        'Hipoglicemia nível 3 é um evento grave (alteração do estado mental ou físico que exige ajuda de outra pessoa), qualquer que seja o valor da glicose no sensor.',
    ],
    campos: [
        { id: 'glicemia', rotulo: 'Glicemia', tipo: 'numero', unidade: 'mg/dL', min: 10, max: 600, passo: 1 },
        { id: 'grave', rotulo: 'Evento grave: alteração do estado mental ou físico que exigiu ajuda de outra pessoa', tipo: 'sim_nao', pontos: 0 },
        { id: 'sintomas', rotulo: 'Tem sintomas (tremor, sudorese, taquicardia, fome, irritabilidade, confusão)', tipo: 'sim_nao', pontos: 0 },
    ],
    avisosPopulacao: [
        { quando: (v) => v.glicemia < 54 && !v.sintomas && !v.grave, texto: 'Glicemia menor que 54 mg/dL sem sintomas sugere comprometimento da percepção da hipoglicemia (pode ser neuropatia autonômica): revisar o tratamento.' },
    ],
    calcular: (v) => (v.grave ? 3 : v.glicemia < 54 ? 2 : v.glicemia < 70 ? 1 : 0),
    ocultarValor: true,
    casasDecimais: 0,
    unidadeResultado: '',
    faixas: [
        { de: 0, rotulo: 'Sem hipoglicemia (70 mg/dL ou mais)', interpretacao: 'Glicemia de 70 mg/dL ou mais e sem evento grave.' },
        { de: 1, rotulo: 'Hipoglicemia nível 1 (54 a 69 mg/dL)', interpretacao: 'Glicemia entre 54 e 69 mg/dL, intervalo clinicamente relevante mesmo sem sintomas.',
            recomendacao: 'Tratar e investigar a causa; é clinicamente relevante mesmo sem sintomas.' },
        { de: 2, rotulo: 'Hipoglicemia nível 2 (menor que 54 mg/dL)', interpretacao: 'Glicemia menor que 54 mg/dL: quadro mais grave, associado a sintomas neuroglicopênicos.',
            recomendacao: 'Exige intervenção imediata. Quando ocorre sem sintomas, sugere comprometimento da percepção da hipoglicemia e pede revisão do tratamento.' },
        { de: 3, rotulo: 'Hipoglicemia nível 3 (evento grave)', interpretacao: 'Evento grave com alteração do estado mental e/ou físico que demanda ajuda de outra pessoa para recuperação, independentemente do valor da glicose.',
            recomendacao: 'Evento grave: requer ajuda de outra pessoa e atendimento imediato; revisar o tratamento depois do episódio.' },
    ],
    recomendacoesFonte: 'Diretriz da SBD 2026, Metas de controle glicêmico: classificação dos três níveis de hipoglicemia.',
    notas: [
        'Níveis da diretriz: nível 1, glicemia de 54 a 69 mg/dL; nível 2, menor que 54 mg/dL; nível 3, evento grave com alteração do estado mental e/ou físico que exige ajuda de outra pessoa.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Sociedade Brasileira de Diabetes. Metas de controle glicêmico. Diretriz da SBD, edição 2026 (revisão de 04/09/2026). DOI 10.29327/5881296.2026-1.', link: 'https://diretriz.diabetes.org.br/' },
    ],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Classificação publicada; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { glicemia: '85' }, valor: 0, faixa: 'Sem hipoglicemia (70 mg/dL ou mais)' },
        { valores: { glicemia: '62' }, valor: 1, faixa: 'Hipoglicemia nível 1 (54 a 69 mg/dL)' },
        { valores: { glicemia: '48', sintomas: true }, valor: 2, faixa: 'Hipoglicemia nível 2 (menor que 54 mg/dL)', avisos: 0 },
        { valores: { glicemia: '48' }, valor: 2, faixa: 'Hipoglicemia nível 2 (menor que 54 mg/dL)', avisos: 1 },
        { valores: { glicemia: '90', grave: true }, valor: 3, faixa: 'Hipoglicemia nível 3 (evento grave)' },
    ],
};
