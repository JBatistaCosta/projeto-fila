// Indicação de rastreamento de diabetes tipo 2 em adultos assintomáticos (Diretriz SBD 2026, Quadro 2). Texto próprio. Status: a conferir.
const FATORES = ['familia', 'dcv', 'has', 'hdl', 'tg', 'sop', 'acantose', 'sedentario', 'prediabetes', 'dmg'];
const contarFatores = (v) => FATORES.filter(k => v[k]).length;

export default {
    id: 'dm2-rastreamento-sbd',
    nome: 'Indicação de rastreamento de diabetes tipo 2 (SBD)',
    tipo: 'formula',
    especialidades: ['endocrinologia', 'clinica_medica'],
    finalidade: 'Dizer se há indicação de rastrear diabetes tipo 2 em adulto sem sintomas, e contar os fatores de risco (3 ou mais mudam o seguimento).',
    populacao: 'Adultos assintomáticos, sem diagnóstico de diabetes.',
    naoUsarSe: [
        'Quem tem sintomas de hiperglicemia precisa de exames para diagnóstico, não de rastreamento.',
        'Em diabetes secundário (endocrinopatias, doenças pancreáticas, HIV, doença hepática esteatótica metabólica) e antes de iniciar glicocorticoide ou antipsicótico, a diretriz recomenda rastrear independentemente destes critérios.',
        'Sobrepeso foi considerado como IMC de 25 kg/m² ou mais; a diretriz não traz o número no texto.',
    ],
    campos: [
        { id: 'idade', rotulo: 'Idade', tipo: 'numero', unidade: 'anos', min: 18, max: 110, passo: 1, doPaciente: 'idade' },
        { id: 'imc', rotulo: 'IMC', tipo: 'numero', unidade: 'kg/m²', min: 12, max: 80, passo: 0.1 },
        { id: 'familia', rotulo: 'Diabetes tipo 2 em parente de primeiro grau', tipo: 'sim_nao', pontos: 0 },
        { id: 'dcv', rotulo: 'Doença cardiovascular', tipo: 'sim_nao', pontos: 0 },
        { id: 'has', rotulo: 'Hipertensão arterial', tipo: 'sim_nao', pontos: 0 },
        { id: 'hdl', rotulo: 'HDL menor que 35 mg/dL', tipo: 'sim_nao', pontos: 0 },
        { id: 'tg', rotulo: 'Triglicerídeos maiores que 250 mg/dL', tipo: 'sim_nao', pontos: 0 },
        { id: 'sop', rotulo: 'Síndrome dos ovários policísticos', tipo: 'sim_nao', pontos: 0 },
        { id: 'acantose', rotulo: 'Acantose nigricans', tipo: 'sim_nao', pontos: 0 },
        { id: 'sedentario', rotulo: 'Sedentarismo', tipo: 'sim_nao', pontos: 0 },
        { id: 'prediabetes', rotulo: 'Pré-diabetes em exame anterior', tipo: 'sim_nao', pontos: 0 },
        { id: 'dmg', rotulo: 'Diabetes gestacional prévio ou recém-nascido grande para a idade gestacional', tipo: 'sim_nao', pontos: 0 },
        { id: 'findrisc', rotulo: 'FINDRISC alto ou muito alto (15 pontos ou mais)', tipo: 'sim_nao', pontos: 0 },
    ],
    calcular: (v) => (Number(v.idade) >= 35 || v.findrisc || (Number(v.imc) >= 25 && contarFatores(v) >= 1) ? 1 : 0),
    ocultarValor: true,
    casasDecimais: 0,
    unidadeResultado: '',
    extras: (v) => [{ rotulo: 'Fatores de risco marcados (sem contar a idade)', texto: String(contarFatores(v)) + (contarFatores(v) >= 3 ? ' (3 ou mais)' : '') }],
    faixas: [
        { de: 0, rotulo: 'Sem indicação de rastreamento por estes critérios', interpretacao: 'Menor de 35 anos sem sobrepeso/obesidade com fator de risco e sem FINDRISC alto. Não exclui a necessidade de exame se surgirem sintomas ou condições que pedem rastreamento.' },
        { de: 1, rotulo: 'Rastreamento indicado', interpretacao: 'Idade de 35 anos ou mais, ou sobrepeso/obesidade com pelo menos um fator de risco, ou FINDRISC alto/muito alto.',
            recomendacao: 'Usar glicemia de jejum e/ou HbA1c como primeiros testes (idealmente os dois na mesma coleta). Com jejum menor que 100 e HbA1c menor que 5,7% e 3 ou mais fatores de risco (ou FINDRISC alto/muito alto), complementar com TTGO de 1 hora. Com exames normais, reavaliar em 12 meses se houver 3 ou mais fatores de risco; em 3 anos se houver menos de 3.' },
    ],
    recomendacoesFonte: 'Diretriz da SBD 2026, Diagnóstico de diabetes mellitus: Quadro 2, recomendações R6, R7, R9 a R12 e Tabela 3.',
    notas: [
        'Quadro 2 da diretriz: indicação universal a partir de 35 anos; abaixo dessa idade, com sobrepeso ou obesidade e mais um fator de risco da lista, ou FINDRISC alto/muito alto. A etnia não entra, por decisão da diretriz.',
        'Há recomendações próprias para crianças e adolescentes (a partir de 10 anos ou início da puberdade, com sobrepeso/obesidade e fator de risco adicional); esta calculadora é só para adultos.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Sociedade Brasileira de Diabetes. Diagnóstico de diabetes mellitus. Diretriz da SBD, edição 2026. DOI 10.29327/5412848.2024-1.', link: 'https://diretriz.diabetes.org.br/' },
    ],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios publicados; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { idade: '40', imc: '22' }, valor: 1, faixa: 'Rastreamento indicado' },
        { valores: { idade: '30', imc: '22', has: true }, valor: 0, faixa: 'Sem indicação de rastreamento por estes critérios' },
        { valores: { idade: '30', imc: '28', has: true }, valor: 1, faixa: 'Rastreamento indicado' },
        { valores: { idade: '30', imc: '22', findrisc: true }, valor: 1, faixa: 'Rastreamento indicado' },
    ],
};
