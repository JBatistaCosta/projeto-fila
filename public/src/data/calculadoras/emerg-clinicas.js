// Doses de emergência: anafilaxia, convulsão, intoxicações, eletrólitos e asma. Texto próprio; doses de diretrizes citadas. Status: a conferir.
import { linhasDoGrupo, avisosPeso, GRUPOS } from '../../utils/dosesEmergencia.js';
const lido = (v) => ({ crianca: v.publico === 'crianca', peso: v.peso });
export default {
    id: 'emerg-clinicas',
    nome: GRUPOS.clinicas.nome,
    tipo: 'formula',
    impressao: true,
    especialidades: ['urgencia', 'pediatria', 'clinica_medica'],
    finalidade: 'Calcular dose e volume a aspirar de adrenalina IM, midazolam, diazepam, fenitoína, naloxona, flumazenil, magnésio, cálcio, bicarbonato, hidrocortisona e salbutamol em emergências clínicas.',
    populacao: 'Adultos e crianças em emergência, com peso conhecido ou estimado.',
    naoUsarSe: [
        'Não substitui o protocolo do serviço nem o julgamento do médico: confira sempre a dose, o frasco (concentração) e a via antes de administrar.',
        'As concentrações dos frascos são suposições comuns no Brasil e aparecem em cada linha: se a sua apresentação for outra, refaça o volume.',
        'Cada fármaco vale só para o cenário citado no nome; contraindicações, interações e monitorização não são avaliadas aqui.',
    ],
    campos: [
        { id: 'publico', rotulo: 'Paciente', tipo: 'escolha', opcoes: [{ valor: 'adulto', rotulo: 'Adulto' }, { valor: 'crianca', rotulo: 'Criança' }] },
        { id: 'peso', rotulo: 'Peso (medido ou estimado)', tipo: 'numero', unidade: 'kg', min: 2, max: 250, passo: 0.1 },
    ],
    avisosPopulacao: [{ quando: (v) => avisosPeso(lido(v)).length > 0, texto: 'O peso informado parece incompatível com o tipo de paciente: confira.' }],
    calcular: (v) => v.peso,
    ocultarValor: true,
    casasDecimais: 1,
    unidadeResultado: 'kg',
    extras: (v) => [{ rotulo: 'Paciente', texto: `${v.publico === 'crianca' ? 'criança' : 'adulto'}, ${String(v.peso).replace('.', ',')} kg` }, ...linhasDoGrupo('clinicas', lido(v))],
    faixas: [],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Shaker MS et al. Anaphylaxis: a 2020 practice parameter update. J Allergy Clin Immunol 2020;145(4):1082-1123.', link: 'https://doi.org/10.1016/j.jaci.2020.01.017' },
        { citacao: 'Glauser T et al. Evidence-based guideline: treatment of convulsive status epilepticus in children and adults (AES). Epilepsy Curr 2016;16(1):48-61.', link: 'https://doi.org/10.5698/1535-7597-16.1.48' },
        { citacao: 'Panchal AR et al. Part 3: Adult Basic and Advanced Life Support: 2020 AHA Guidelines. Circulation 2020;142(16 suppl 2):S366-S468.', link: 'https://doi.org/10.1161/CIR.0000000000000916' },
    ],
    versao: '1', atualizadoEm: '2026-12-04',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Doses de diretrizes e referências públicas; cálculos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    revisao: [
        { id: 'doses', rotulo: 'Doses e tetos', descricao: 'Conferir cada dose, teto e intervalo contra a diretriz (e o protocolo do serviço). Buscas secundárias confirmaram os valores principais; o texto oficial não foi lido linha a linha.' },
        { id: 'concentracoes', rotulo: 'Concentrações dos frascos', descricao: 'As concentrações assumidas (ex.: adrenalina 0,1 mg/mL, succinilcolina 10 mg/mL) variam entre fabricantes; conferir com o formulário do serviço.' },
    ],
    casosTeste: [
        { valores: { publico: 'adulto', peso: '70' }, valor: 70, avisos: 0 },
        { valores: { publico: 'crianca', peso: '20' }, valor: 20, avisos: 0 },
        { valores: { publico: 'crianca', peso: '50' }, valor: 50, avisos: 1 },
        { valores: { publico: 'adulto', peso: '30' }, valor: 30, avisos: 1 },
        { valores: { publico: 'adulto' }, faltando: ['Peso (medido ou estimado)'] },
    ],
};
