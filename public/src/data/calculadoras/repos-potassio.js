import { f, SAIS_K, OPCOES_K, comum } from '../../utils/reposicaoEletrolitos.js';
const LIM = { periferica: 10, central: 20 };
export default {
    ...comum({ especialidades: ['clinica_medica', 'urgencia', 'nefrologia'] }),
    id: 'repos-potassio',
    nome: 'Potássio EV: volume do sal e tempo mínimo',
    finalidade: 'Converter a dose de potássio escolhida (mEq) no volume do sal e calcular a concentração final e o tempo mínimo de infusão no limite de velocidade da via.',
    populacao: 'Adultos em reposição venosa de potássio, com função renal conhecida.',
    naoUsarSe: [
        'Só faz a conta: a dose total e o intervalo vêm do protocolo do serviço e do potássio sérico.',
        'Potássio concentrado nunca vai em bolus nem sem diluir. Insuficiência renal e uso de poupadores de potássio exigem cautela redobrada.',
        'Os limites de velocidade variam entre protocolos (central: 20 ou até 40 mEq/h em monitor); confira o do seu serviço.',
    ],
    campos: [
        { id: 'dose', rotulo: 'Dose de potássio a repor', tipo: 'numero', unidade: 'mEq', min: 1, max: 200, passo: 1 },
        { id: 'sal', rotulo: 'Apresentação', tipo: 'escolha', opcoes: OPCOES_K },
        { id: 'via', rotulo: 'Via de acesso', tipo: 'escolha', opcoes: [{ valor: 'periferica', rotulo: 'Veia periférica (até 10 mEq/h)' }, { valor: 'central', rotulo: 'Veia central, com monitor (até 20 mEq/h)' }] },
        { id: 'volume', rotulo: 'Volume final da solução (opcional)', tipo: 'numero', unidade: 'mL', min: 50, max: 2000, passo: 50, opcional: true },
    ],
    avisosPopulacao: [
        { quando: (v) => v.dose > 60, texto: 'Mais de 60 mEq de uma vez: protocolos pedem reavaliar o potássio sérico antes de continuar.' },
        { quando: (v) => v.volume && v.dose / (v.volume / 1000) > 80, texto: 'Concentração final acima de 80 mEq/L: confira, soluções muito concentradas irritam a veia e exigem acesso central.' },
    ],
    calcular: (v) => v.dose / SAIS_K[v.sal].meqMl,
    casasDecimais: 1,
    unidadeResultado: 'mL do sal',
    formatarValor: (x) => `${f(x, x < 10 ? 1 : 0)} mL`,
    extras: (v) => { const lim = LIM[v.via]; const out = [
        { rotulo: 'Tempo mínimo de infusão', texto: `${f(v.dose / lim)} h (no limite de ${lim} mEq/h)` },
    ]; if (v.volume) { out.push({ rotulo: 'Concentração final', texto: `${f(v.dose / (v.volume / 1000), 0)} mEq/L em ${f(v.volume, 0)} mL` }); out.push({ rotulo: 'Velocidade nesse limite', texto: `${f((v.volume * lim) / v.dose, 0)} mL/h` }); } return out; },
    fontes: [
        { citacao: 'Ministry of Health (Arábia Saudita). Adults Electrolyte Replacement Therapy protocol (limites de velocidade por via).', link: 'https://www.moh.gov.sa/Ministry/MediaCenter/Publications/Documents/Adults-Electrolyte-Replacement-Therapy-protocol.pdf' },
    ],
    revisao: [
        { id: 'limites', rotulo: 'Limites de velocidade', descricao: 'Periférica 10 mEq/h (várias fontes: 10 a 20); central 20 mEq/h com monitor (fonte única; outras citam 40). Conferir com o protocolo do serviço.' },
        { id: 'concentracao', rotulo: 'Concentrações dos sais', descricao: 'mEq/mL calculados pela massa molar do KCl (74,55 g/mol); conferir com a bula do produto usado.' },
    ],
    casosTeste: [
        { valores: { dose: '40', sal: 'kcl191', via: 'periferica' }, valor: 15.6, avisos: 0 },
        { valores: { dose: '20', sal: 'kcl10', via: 'central', volume: '100' }, valor: 14.9, avisos: 1 },
    ],
};
