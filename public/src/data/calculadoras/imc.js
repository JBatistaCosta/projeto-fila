// Índice de massa corporal (adultos), classificação da OMS. Texto próprio. Status: a conferir.
export default {
    id: 'imc',
    nome: 'Índice de massa corporal (IMC)',
    tipo: 'formula',
    especialidades: ['clinica_medica'],
    finalidade: 'Calcular o IMC (peso dividido pela altura ao quadrado) e classificá-lo pela OMS.',
    populacao: 'Adultos (18 anos ou mais). Crianças e adolescentes usam curvas por idade e sexo.',
    naoUsarSe: [
        'Não distingue massa muscular de gordura nem mostra onde a gordura se concentra: atletas, idosos, gestantes e quem tem edema podem ser mal classificados.',
        'Para menores de 18 anos, usar as curvas de crescimento da OMS (não incluídas aqui).',
    ],
    campos: [
        { id: 'peso', rotulo: 'Peso', tipo: 'numero', unidade: 'kg', min: 2, max: 500, passo: 0.1, doPaciente: 'peso' },
        { id: 'altura', rotulo: 'Altura', tipo: 'numero', unidade: 'cm', min: 40, max: 250, passo: 1, doPaciente: 'altura' },
    ],
    calcular: (v) => Number(v.peso) / ((Number(v.altura) / 100) ** 2),
    casasDecimais: 1,
    unidadeResultado: 'kg/m²',
    faixas: [
        { de: 40, rotulo: 'Obesidade grau III', interpretacao: 'IMC de 40 ou mais.' },
        { de: 35, rotulo: 'Obesidade grau II', interpretacao: 'IMC de 35 a 39,9.' },
        { de: 30, rotulo: 'Obesidade grau I', interpretacao: 'IMC de 30 a 34,9.' },
        { de: 25, rotulo: 'Sobrepeso', interpretacao: 'IMC de 25 a 29,9.' },
        { de: 18.5, rotulo: 'Peso normal', interpretacao: 'IMC de 18,5 a 24,9.' },
        { de: 0, rotulo: 'Baixo peso', interpretacao: 'IMC abaixo de 18,5.' },
    ],
    cid10Sugeridos: ['E66'],
    fontes: [
        { citacao: 'World Health Organization. Obesity: preventing and managing the global epidemic. Report of a WHO consultation. WHO Technical Report Series 894. Geneva: WHO; 2000.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Obesity+preventing+and+managing+the+global+epidemic+Report+of+a+WHO+consultation' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Fórmula de domínio comum (Quetelet) e pontos de corte da OMS; textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { peso: '70', altura: '170' }, valor: 24.2, faixa: 'Peso normal' },
        { valores: { peso: '50', altura: '175' }, valor: 16.3, faixa: 'Baixo peso' },
        { valores: { peso: '80', altura: '170' }, valor: 27.7, faixa: 'Sobrepeso' },
        { valores: { peso: '90,5', altura: '170' }, valor: 31.3, faixa: 'Obesidade grau I' },
        { valores: { peso: '110', altura: '170' }, valor: 38.1, faixa: 'Obesidade grau II' },
        { valores: { peso: '130', altura: '170' }, valor: 45, faixa: 'Obesidade grau III' },
    ],
};
