// Infusão contínua: dose para velocidade (mL/h). Só aritmética, sem faixas de dose. Texto próprio. Status: a conferir.
import { OPCOES_DOSE, OPCOES_QTD, UNIDADES_DOSE, problema, concentracao, textoConc, avisosInfusao, velocidade } from '../../utils/infusoes.js';
const f = (n, c = 2) => Number(n.toFixed(c)).toLocaleString('pt-BR', { maximumFractionDigits: c });
export default {
    id: 'infusao-ml-h',
    nome: 'Infusão contínua: da dose para mL/h',
    tipo: 'formula',
    especialidades: ['urgencia', 'clinica_medica', 'pediatria'],
    finalidade: 'Converter a dose desejada de um fármaco (por kg e por minuto ou hora) na velocidade da bomba em mL/h, a partir da solução que você preparou.',
    populacao: 'Adultos e crianças em uso de infusão contínua em bomba.',
    naoUsarSe: [
        'Só faz a conta: não sugere dose nem diluição. A dose, a concentração e o limite de segurança vêm do protocolo do serviço.',
        'Use a concentração real da solução que está na seringa ou na bolsa; confira com o rótulo e com a bomba (volume morto, equipo).',
        'Insulina, vasoativos e sedativos são medicamentos de alto risco: faça dupla checagem.',
    ],
    campos: [
        { id: 'peso', rotulo: 'Peso do paciente (necessário só para dose por kg)', tipo: 'numero', unidade: 'kg', min: 0.3, max: 300, passo: 0.1, opcional: true },
        { id: 'unidadeDose', rotulo: 'Unidade da dose', tipo: 'escolha', opcoes: OPCOES_DOSE },
        { id: 'dose', rotulo: 'Dose desejada (na unidade escolhida)', tipo: 'numero', unidade: 'na unidade escolhida', min: 0.0001, max: 100000, passo: 0.01 },
        { id: 'quantidade', rotulo: 'Quantidade de fármaco na solução preparada', tipo: 'numero', unidade: 'na unidade ao lado', min: 0.001, max: 100000, passo: 0.1 },
        { id: 'unidadeQtd', rotulo: 'Unidade da quantidade de fármaco', tipo: 'escolha', opcoes: OPCOES_QTD },
        { id: 'volume', rotulo: 'Volume final da solução (fármaco + diluente)', tipo: 'numero', unidade: 'mL', min: 1, max: 10000, passo: 1 },
    ],
    faltaDados: (v) => problema(v),
    avisosPopulacao: [{ quando: (v) => !problema(v) && avisosInfusao(v, velocidade(v)).length > 0, texto: 'Velocidade fora da faixa usual das bombas: confira os dados digitados.' }],
    calcular: (v) => velocidade(v),
    casasDecimais: 2,
    unidadeResultado: 'mL/h',
    formatarValor: (x) => `${f(x, x < 10 ? 2 : 1)} mL/h`,
    extras: (v) => { const mlh = velocidade(v), ud = UNIDADES_DOSE[v.unidadeDose]; return [
        { rotulo: 'Concentração da solução', texto: textoConc(v) },
        { rotulo: 'Para cada 1 mL/h', texto: `${f(concentracao(v) / (ud.peso ? v.peso : 1) / ud.porHora, 4)} ${ud.rotulo.replace('unidades', 'unidades')}` },
        { rotulo: 'Volume em 24 h', texto: `${f(mlh * 24, 0)} mL` },
    ]; },
    faixas: [],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Conversão aritmética de dose, concentração e velocidade. Sobre o risco de erro e o uso de concentrações padronizadas: Computerized orders with standardized concentrations decrease dispensing errors of continuous infusion medications for pediatrics. Pediatrics, PMC.', link: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3018251/' },
    ],
    versao: '1', atualizadoEm: '2026-12-03',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Cálculo aritmético; textos próprios.',
    status: 'a_conferir',
    revisao: [{ id: 'conta', rotulo: 'Conferência da conta', descricao: 'Conferir com a calculadora da bomba ou do serviço em alguns exemplos reais; a calculadora não traz faixas de dose de propósito.' }],
    casosTeste: [
        { valores: { peso: '70', unidadeDose: 'mcg/kg/min', dose: '0.1', quantidade: '8', unidadeQtd: 'mg', volume: '250' }, valor: 13.13, avisos: 0 },
        { valores: { peso: '70', unidadeDose: 'mcg/kg/min', dose: '5', quantidade: '400', unidadeQtd: 'mg', volume: '250' }, valor: 13.13, avisos: 0 },
        { valores: { peso: '70', unidadeDose: 'U/kg/h', dose: '0.1', quantidade: '100', unidadeQtd: 'U', volume: '100' }, valor: 7, avisos: 0 },
        { valores: { unidadeDose: 'U/min', dose: '0.03', quantidade: '20', unidadeQtd: 'U', volume: '100' }, valor: 9, avisos: 0 },
        { valores: { unidadeDose: 'mcg/kg/min', dose: '0.1', quantidade: '8', unidadeQtd: 'mg', volume: '250' }, faltando: ['Peso (obrigatório para dose por kg)'] },
        { valores: { peso: '70', unidadeDose: 'mcg/kg/min', dose: '0.1', quantidade: '8', unidadeQtd: 'U', volume: '250' }, faltando: ['A unidade da quantidade de fármaco não combina com a unidade da dose (massa com massa, unidades com unidades).'] },
    ],
};
