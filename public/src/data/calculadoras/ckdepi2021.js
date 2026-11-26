// Taxa de filtração glomerular estimada, CKD-EPI 2021 (creatinina, sem raça). Texto próprio. Status: a conferir.
const K = { F: 0.7, M: 0.9 };
const ALFA = { F: -0.241, M: -0.302 };

export default {
    id: 'ckdepi2021',
    nome: 'TFG estimada (CKD-EPI 2021)',
    tipo: 'formula',
    especialidades: ['clinica_medica', 'nefrologia'],
    finalidade: 'Estimar a taxa de filtração glomerular a partir da creatinina sérica, da idade e do sexo.',
    populacao: 'Adultos (18 anos ou mais) com função renal estável.',
    naoUsarSe: ['Menores de 18 anos (usar fórmula pediátrica).', 'Lesão renal aguda ou creatinina mudando rápido: a estimativa não vale.', 'Gestação, massa muscular muito alterada, amputações ou dieta especial podem afastar a estimativa do valor real.'],
    campos: [
        { id: 'creatinina', rotulo: 'Creatinina sérica', tipo: 'numero', unidade: 'mg/dL', min: 0.1, max: 20, passo: 0.01 },
        { id: 'idade', rotulo: 'Idade', tipo: 'numero', unidade: 'anos', min: 0, max: 120, passo: 1, doPaciente: 'idade' },
        { id: 'sexo', rotulo: 'Sexo ao nascimento', tipo: 'escolha', opcoes: [{ valor: 'F', rotulo: 'Feminino' }, { valor: 'M', rotulo: 'Masculino' }], doPaciente: 'sexo' },
    ],
    avisosPopulacao: [
        { quando: (v) => Number(v.idade) < 18, texto: 'Idade abaixo de 18 anos: esta fórmula é para adultos.' },
    ],
    calcular: (v) => {
        const s = v.sexo, cr = Number(v.creatinina), idade = Number(v.idade);
        return 142 * Math.min(cr / K[s], 1) ** ALFA[s] * Math.max(cr / K[s], 1) ** -1.2 * 0.9938 ** idade * (s === 'F' ? 1.012 : 1);
    },
    casasDecimais: 0,
    unidadeResultado: 'mL/min/1,73 m²',
    faixas: [
        { de: 90, ate: Infinity, rotulo: 'Estágio G1 (TFG normal ou alta)', interpretacao: 'TFG de 90 ou mais. Só indica doença renal se houver outro marcador de lesão por mais de 3 meses.' },
        { de: 60, ate: 89.99, rotulo: 'Estágio G2 (levemente diminuída)', interpretacao: 'TFG de 60 a 89. Só indica doença renal se houver outro marcador de lesão por mais de 3 meses.' },
        { de: 45, ate: 59.99, rotulo: 'Estágio G3a (leve a moderadamente diminuída)', interpretacao: 'TFG de 45 a 59.' },
        { de: 30, ate: 44.99, rotulo: 'Estágio G3b (moderada a gravemente diminuída)', interpretacao: 'TFG de 30 a 44.' },
        { de: 15, ate: 29.99, rotulo: 'Estágio G4 (gravemente diminuída)', interpretacao: 'TFG de 15 a 29.' },
        { de: 0, ate: 14.99, rotulo: 'Estágio G5 (falência renal)', interpretacao: 'TFG abaixo de 15.' },
    ],
    cid10Sugeridos: ['N18'],
    fontes: [
        { citacao: 'Inker LA et al. New creatinine- and cystatin C-based equations to estimate GFR without race. N Engl J Med 2021;385(19):1737-1749.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=New+Creatinine-+and+Cystatin+C-Based+Equations+to+Estimate+GFR+without+Race+Inker+2021' },
        { citacao: 'KDIGO 2012 Clinical Practice Guideline for the Evaluation and Management of Chronic Kidney Disease. Kidney Int Suppl 2013;3(1):1-150 (estágios G1 a G5).', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=KDIGO+2012+Clinical+Practice+Guideline+Evaluation+Management+Chronic+Kidney+Disease' },
    ],
    versao: '1', atualizadoEm: '2026-11-26',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Fórmula publicada no artigo original (CKD-EPI 2021); textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { creatinina: '1.0', idade: '50', sexo: 'M' }, valor: 92, faixa: 'Estágio G1 (TFG normal ou alta)' },
        { valores: { creatinina: '0,8', idade: '60', sexo: 'F' }, valor: 84, faixa: 'Estágio G2 (levemente diminuída)' },
        { valores: { creatinina: '2.5', idade: '70', sexo: 'M' }, valor: 27, faixa: 'Estágio G4 (gravemente diminuída)' },
        { valores: { creatinina: '0.6', idade: '30', sexo: 'F' }, valor: 124, faixa: 'Estágio G1 (TFG normal ou alta)' },
        { valores: { creatinina: '1.0', idade: '17', sexo: 'M' }, avisos: 1 },
    ],
};
