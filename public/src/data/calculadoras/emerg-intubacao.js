// Doses de emergência: intubação. Texto próprio; doses de diretrizes citadas. Status: a conferir.
import { linhasDoGrupo, avisosPeso, GRUPOS } from '../../utils/dosesEmergencia.js';
const lido = (v) => ({ crianca: v.publico === 'crianca', peso: v.peso });
export default {
    id: 'emerg-intubacao',
    nome: GRUPOS.intubacao.nome,
    tipo: 'formula',
    impressao: true,
    especialidades: ['urgencia', 'pediatria', 'clinica_medica'],
    finalidade: 'Calcular dose, diluição e volume a aspirar de etomidato, cetamina, propofol, succinilcolina, rocurônio e fentanil na sequência rápida de intubação.',
    populacao: 'Adultos e crianças em emergência, com peso conhecido ou estimado.',
    naoUsarSe: [
        'Não substitui o protocolo do serviço nem o julgamento do médico: confira sempre a dose, o frasco (concentração) e a via antes de administrar.',
        'As concentrações dos frascos são suposições comuns no Brasil e aparecem em cada linha: se a sua apresentação for outra, refaça o volume.',
        'A escolha do indutor e do bloqueador depende do quadro (hemodinâmica, risco de hipercalemia, via aérea difícil); este cálculo só dá a dose por kg.',
        'Em obesos, vários autores usam peso ideal ou ajustado para alguns fármacos: use o protocolo do serviço.',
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
    extras: (v) => [{ rotulo: 'Paciente', texto: `${v.publico === 'crianca' ? 'criança' : 'adulto'}, ${String(v.peso).replace('.', ',')} kg` }, ...linhasDoGrupo('intubacao', lido(v))],
    faixas: [],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'CoreEM. Rapid sequence intubation medications (doses de indução e bloqueio neuromuscular).', link: 'https://coreem.net/core/rapid-sequence-intubation-medications/' },
        { citacao: 'UCSF Hospital Handbook. Rapid sequence intubation.', link: 'https://hospitalhandbook.ucsf.edu/08-rapid-sequence-intubation/08-rapid-sequence-intubation' },
        { citacao: 'Topjian AA et al. Part 4: Pediatric Basic and Advanced Life Support: 2020 AHA Guidelines for CPR and ECC. Circulation 2020;142(16 suppl 2):S469-S523.', link: 'https://doi.org/10.1161/CIR.0000000000000901' },
    ],
    versao: '1', atualizadoEm: '2026-12-02',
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
