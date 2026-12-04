import { f, MMOL_MG_POR_G, APRES_MG, OPCOES_MG, comum } from '../../utils/reposicaoEletrolitos.js';
export default {
    ...comum({ especialidades: ['clinica_medica', 'urgencia', 'nefrologia'] }),
    id: 'repos-magnesio',
    nome: 'Sulfato de magnésio EV: volume e conversões',
    finalidade: 'Converter a dose de sulfato de magnésio (g) em volume da ampola, mmol e mEq de magnésio e tempo em velocidades de referência.',
    populacao: 'Adultos em reposição venosa de magnésio, com função renal conhecida.',
    naoUsarSe: [
        'Só faz a conta: a dose e a velocidade vêm do protocolo do serviço e do magnésio sérico.',
        'Insuficiência renal: o magnésio se acumula, reduza a dose e dose o magnésio com frequência. Bloqueio atrioventricular e miastenia exigem cautela.',
        'A solução a 50% é concentrada: diluir antes de uso venoso (a 50% a bula costuma indicar via intramuscular).',
    ],
    campos: [
        { id: 'dose', rotulo: 'Dose de sulfato de magnésio', tipo: 'numero', unidade: 'g', min: 0.5, max: 20, passo: 0.5 },
        { id: 'apres', rotulo: 'Apresentação', tipo: 'escolha', opcoes: OPCOES_MG },
    ],
    avisosPopulacao: [{ quando: (v) => v.dose > 10, texto: 'Dose acima de 10 g: confira, os esquemas citados somam até 10 g em 6 horas.' }],
    calcular: (v) => v.dose * APRES_MG[v.apres].mlPorG,
    casasDecimais: 1,
    unidadeResultado: 'mL',
    formatarValor: (x) => `${f(x)} mL`,
    extras: (v) => { const mmol = v.dose * MMOL_MG_POR_G; return [
        { rotulo: 'Magnésio elementar', texto: `${f(mmol)} mmol = ${f(mmol * 2)} mEq (sulfato heptaidratado, 246,5 g/mol)` },
        { rotulo: 'Tempo a 1 g/h', texto: `${f(v.dose)} h (velocidade de referência para hipomagnesemia menos grave)` },
        { rotulo: 'Esquema grave de referência', texto: '2 a 4 g EV em 5 a 10 minutos, se hipomagnesemia grave com convulsão ou arritmia; pode repetir até 10 g em 6 h.' },
    ]; },
    fontes: [
        { citacao: 'Hipomagnesemia (esquemas de reposição venosa). Manual MSD, versão profissional.', link: 'https://www.msdmanuals.com/professional/nephrology/electrolyte-disorders/hypomagnesemia' },
    ],
    revisao: [
        { id: 'esquemas', rotulo: 'Esquemas de referência', descricao: 'Os esquemas 1 g/h e 2 a 4 g em 5 a 10 min vieram de buscas secundárias sobre o Manual MSD; o texto original não foi lido. Esquemas de 1 a 2 g em 15 min a 1 h (comuns na prática) não foram confirmados.' },
        { id: 'conversao', rotulo: 'Conversões', descricao: 'mmol e mEq pela massa molar do sulfato de magnésio heptaidratado; ampola 10% = 1 g/10 mL, 50% = 1 g/2 mL (conferir com a bula).' },
    ],
    casosTeste: [
        { valores: { dose: '2', apres: 'mg50' }, valor: 4, avisos: 0 },
        { valores: { dose: '4', apres: 'mg10' }, valor: 40, avisos: 0 },
        { valores: { dose: '12', apres: 'mg50' }, valor: 24, avisos: 1 },
    ],
};
