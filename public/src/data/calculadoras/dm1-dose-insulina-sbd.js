// Dose diária de insulina no DM1 (Diretriz SBD, Tratamento do DM1 no SUS, Tabela 3). Texto próprio. Status: a conferir.
const CATEGORIAS = {
    lua: { rotulo: 'Lua de mel', dtd: [0, 0.5], basal: [0, 0.25], menor: true },
    adulto: { rotulo: 'Adulto após remissão parcial', dtd: [0.7, 1.0], basal: [0.3, 0.5] },
    lactente: { rotulo: 'Lactente', dtd: [0.2, 0.4], basal: [0.1, 0.2] },
    prepuberal: { rotulo: 'Pré-púbere', dtd: [0.5, 0.8], basal: [0.2, 0.4] },
    puberal: { rotulo: 'Púbere', dtd: [0.8, 2.0], basal: [0.4, 1.0] },
    inicial: { rotulo: 'Diagnóstico recente (dose inicial)', dtd: [0.5, 1.0], basal: null },
};
const u = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
export default {
    id: 'dm1-dose-insulina-sbd',
    nome: 'Dose diária de insulina no DM1 (SBD)',
    tipo: 'formula',
    especialidades: ['endocrinologia', 'pediatria', 'clinica_medica'],
    finalidade: 'Estimar a faixa da dose total diária e da dose basal de insulina no DM1 pelo peso e pela fase.',
    populacao: 'Pessoas com diabetes mellitus tipo 1.',
    naoUsarSe: ['É uma faixa de partida. A dose real depende de glicemias, alimentação, atividade física e risco de hipoglicemia, e deve ser ajustada no seguimento.'],
    campos: [
        { id: 'peso', rotulo: 'Peso', tipo: 'numero', unidade: 'kg', min: 2, max: 300, passo: 0.1, doPaciente: 'peso' },
        { id: 'fase', rotulo: 'Fase', tipo: 'escolha', padrao: 'inicial', opcoes: [
            { valor: 'inicial', rotulo: 'Diagnóstico recente', pontos: 0 }, { valor: 'lua', rotulo: 'Lua de mel', pontos: 0 }, { valor: 'adulto', rotulo: 'Adulto após remissão parcial', pontos: 0 },
            { valor: 'lactente', rotulo: 'Lactente', pontos: 0 }, { valor: 'prepuberal', rotulo: 'Pré-púbere', pontos: 0 }, { valor: 'puberal', rotulo: 'Púbere', pontos: 0 }] },
    ],
    calcular: (v) => Number(v.peso) * CATEGORIAS[v.fase || 'inicial'].dtd[1],
    extras: (v) => {
        const c = CATEGORIAS[v.fase || 'inicial']; const p = Number(v.peso);
        const e = [{ rotulo: 'Dose total diária (U/kg/dia)', texto: c.menor ? 'menos de ' + u(c.dtd[1]) : u(c.dtd[0]) + ' a ' + u(c.dtd[1]) },
            { rotulo: 'Dose total diária', texto: c.menor ? 'menos de ' + u(p * c.dtd[1]) + ' U/dia' : u(p * c.dtd[0]) + ' a ' + u(p * c.dtd[1]) + ' U/dia' }];
        if (c.basal) e.push({ rotulo: 'Dose basal', texto: c.menor ? 'menos de ' + u(p * c.basal[1]) + ' U/dia' : u(p * c.basal[0]) + ' a ' + u(p * c.basal[1]) + ' U/dia' });
        e.push({ rotulo: 'Distribuição', texto: 'basal em geral menos de 50% da dose total; o restante em bolus nas refeições (mais de 50%)' });
        return e;
    },
    casasDecimais: 1,
    unidadeResultado: 'U/dia (limite superior da faixa)',
    faixas: [],
    notas: ['Ao trocar NPH ou detemir por glargina uma vez ao dia, a diretriz orienta reduzir a dose em 20%.'],
    fontes: [{ citacao: 'Sociedade Brasileira de Diabetes. Tratamento do diabetes mellitus tipo 1 no SUS. Diretriz da SBD. DOI 10.29327/5238993.2023-12.', link: 'https://diretriz.diabetes.org.br/' }],
    licenca: 'Tabela publicada na diretriz; textos próprios.',
    cid10Sugeridos: [],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir; a dose final é decisão do médico.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'conduta', rotulo: 'Doses de insulina (conduta)', descricao: 'Calculadora de conduta: exige revisão clínica cuidadosa.' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { peso: '70', fase: 'adulto' }, valor: 70 },
        { valores: { peso: '30', fase: 'prepuberal' }, valor: 24 },
        { valores: { peso: '50', fase: 'puberal' }, valor: 100 },
        { valores: { peso: '60' }, valor: 60 },
        { valores: { peso: '60', fase: 'lua' }, valor: 30 },
    ],
};
