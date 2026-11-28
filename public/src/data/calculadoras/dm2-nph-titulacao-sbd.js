// Titulação da insulina NPH no DM2 pela glicemia de jejum (Diretriz SBD, Tratamento do DM2 no SUS). Texto próprio. Status: a conferir.
export default {
    id: 'dm2-nph-titulacao-sbd',
    nome: 'Titulação da NPH no DM2 (SBD)',
    tipo: 'formula',
    especialidades: ['endocrinologia', 'clinica_medica'],
    finalidade: 'Sugerir a nova dose de NPH noturna pela glicemia de jejum: acima de 130 mg/dL aumentar 2 U; abaixo de 70 mg/dL reduzir 4 U ou 10%, o que for maior.',
    populacao: 'Adultos com DM2 em uso de NPH à noite.',
    naoUsarSe: ['Hipoglicemia grave ou noturna recorrente pede reavaliação do esquema, não só da dose.'],
    campos: [
        { id: 'dose', rotulo: 'Dose atual de NPH', tipo: 'numero', unidade: 'U', min: 1, max: 300, passo: 1 },
        { id: 'jejum', rotulo: 'Glicemia de jejum', tipo: 'numero', unidade: 'mg/dL', min: 20, max: 600, passo: 1 },
    ],
    calcular: (v) => {
        const d = Number(v.dose), g = Number(v.jejum);
        if (g > 130) return d + 2;
        if (g < 70) return d - Math.max(4, d * 0.1);
        return d;
    },
    extras: (v) => [{ rotulo: 'Conduta pela faixa', texto: Number(v.jejum) > 130 ? 'jejum acima de 130: aumentar 2 U (a diretriz admite ajustes de 2 a 4 U)' : Number(v.jejum) < 70 ? 'jejum abaixo de 70: reduzir 4 U ou 10%, o que for maior' : 'jejum entre 70 e 130: manter a dose' }],
    casasDecimais: 0,
    unidadeResultado: 'U de NPH',
    faixas: [],
    notas: ['Meta de jejum de 80 a 130 mg/dL no adulto. Reavaliar a cada poucos dias conforme a diretriz.'],
    fontes: [{ citacao: 'Sociedade Brasileira de Diabetes. Tratamento do diabetes mellitus tipo 2 no SUS. Diretriz da SBD, edição 2026. DOI 10.29327/5937204.2026-1.', link: 'https://diretriz.diabetes.org.br/' }],
    licenca: 'Regra publicada na diretriz; textos próprios.',
    cid10Sugeridos: [],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir; a dose final é decisão do médico.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'conduta', rotulo: 'Titulação de insulina (conduta)', descricao: 'Calculadora de conduta: exige revisão clínica cuidadosa.' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { dose: '20', jejum: '180' }, valor: 22 },
        { valores: { dose: '20', jejum: '100' }, valor: 20 },
        { valores: { dose: '20', jejum: '60' }, valor: 16 },
        { valores: { dose: '60', jejum: '60' }, valor: 54 },
    ],
};
