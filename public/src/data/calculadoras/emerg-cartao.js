// Cartão de emergência: peso estimado, via aérea e doses de emergência numa só tela. Texto próprio. Status: a conferir.
import { pesoEstimado, linhasCartao } from '../../utils/cartaoEmergencia.js';
import { avisosPeso } from '../../utils/dosesEmergencia.js';
const lido = (v) => { const crianca = v.publico === 'crianca'; const anos = v.idade; const peso = v.peso !== undefined && v.peso !== null && v.peso !== '' ? v.peso : (crianca ? pesoEstimado(anos) : undefined); return { crianca, anos, peso, estimado: !(v.peso !== undefined && v.peso !== null && v.peso !== '') }; };
const pesoDe = (v) => lido(v).peso;
export default {
    id: 'emerg-cartao',
    nome: 'Cartão de emergência: peso, via aérea e doses',
    tipo: 'formula',
    impressao: true,
    especialidades: ['urgencia', 'pediatria', 'clinica_medica'],
    finalidade: 'Reunir, para um paciente, o peso (medido ou estimado pela idade), o tubo traqueal e a lâmina, e as doses das calculadoras de emergência, para copiar para o prontuário ou imprimir.',
    populacao: 'Adultos e crianças em emergência. Na criança sem peso medido, informe a idade.',
    naoUsarSe: [
        'Peso estimado pela idade é aproximado: use o peso medido ou fita de reanimação sempre que possível.',
        'Tubo, profundidade e lâmina são tamanhos usuais, não substituem o julgamento de quem faz a via aérea.',
        'Não substitui o protocolo do serviço; confira dose, frasco e via antes de administrar.',
    ],
    campos: [
        { id: 'publico', rotulo: 'Paciente', tipo: 'escolha', opcoes: [{ valor: 'adulto', rotulo: 'Adulto' }, { valor: 'crianca', rotulo: 'Criança' }] },
        { id: 'idade', rotulo: 'Idade da criança (0,5 = 6 meses)', tipo: 'numero', unidade: 'anos', min: 0, max: 17.9, passo: 0.1, opcional: true },
        { id: 'peso', rotulo: 'Peso medido (se houver)', tipo: 'numero', unidade: 'kg', min: 2, max: 250, passo: 0.1, opcional: true },
    ],
    faltaDados: (v) => {
        if (v.publico === 'crianca' && (v.idade === undefined || v.idade === null || v.idade === '')) return 'Idade da criança (necessária para tubo e lâmina)';
        if (v.publico !== 'crianca' && (v.peso === undefined || v.peso === null || v.peso === '')) return 'Peso do adulto';
        return '';
    },
    avisosPopulacao: [
        { quando: (v) => lido(v).peso !== undefined && avisosPeso(lido(v)).length > 0, texto: 'O peso informado parece incompatível com o tipo de paciente: confira.' },
        { quando: (v) => v.publico === 'crianca' && lido(v).estimado, texto: 'Peso estimado pela idade: use o peso medido assim que possível.' },
    ],
    calcular: (v) => pesoDe(v),
    ocultarValor: true,
    casasDecimais: 1,
    unidadeResultado: 'kg',
    extras: (v) => { const l = lido(v); return [
        { rotulo: 'Paciente', texto: `${l.crianca ? `criança, ${String(l.anos).replace('.', ',')} ano(s)` : 'adulto'}, ${String(l.peso).replace('.', ',')} kg${l.crianca && l.estimado ? ' (estimado pela idade)' : ''}` },
        ...linhasCartao(l),
    ]; },
    faixas: [],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Topjian AA et al. Part 4: Pediatric Basic and Advanced Life Support: 2020 AHA Guidelines for CPR and ECC. Circulation 2020;142(16 suppl 2):S469-S523.', link: 'https://doi.org/10.1161/CIR.0000000000000901' },
        { citacao: 'Panchal AR et al. Part 3: Adult Basic and Advanced Life Support: 2020 AHA Guidelines for CPR and ECC. Circulation 2020;142(16 suppl 2):S366-S468.', link: 'https://doi.org/10.1161/CIR.0000000000000916' },
    ],
    versao: '1', atualizadoEm: '2026-12-04',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Fórmulas e doses de diretrizes e referências públicas; texto escrito com palavras próprias.',
    status: 'a_conferir',
    revisao: [
        { id: 'peso-idade', rotulo: 'Peso estimado pela idade', descricao: 'Fórmulas do APLS (lactente: meses/2 + 4; 1 a 5 anos: 2 × idade + 8; 6 a 12 anos: 3 × idade + 7). Conferir contra o protocolo do serviço.' },
        { id: 'via-aerea', rotulo: 'Tubo, fixação e lâmina', descricao: 'Tubo com cuff = idade/4 + 3,5; sem cuff = idade/4 + 4; fixação = 3 × tubo sem cuff; lâmina por faixa etária. Valores de adulto e lactente são faixas usuais.' },
    ],
    casosTeste: [
        { valores: { publico: 'adulto', peso: '70' }, valor: 70, avisos: 0 },
        { valores: { publico: 'crianca', idade: '4' }, valor: 16, avisos: 1 },
        { valores: { publico: 'crianca', idade: '4', peso: '17' }, valor: 17, avisos: 0 },
        { valores: { publico: 'crianca', idade: '0.5' }, valor: 7, avisos: 1 },
        { valores: { publico: 'crianca', idade: '10' }, valor: 37, avisos: 1 },
        { valores: { publico: 'crianca' }, faltando: ['Idade da criança (necessária para tubo e lâmina)'] },
        { valores: { publico: 'adulto' }, faltando: ['Peso do adulto'] },
    ],
};
