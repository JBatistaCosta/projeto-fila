// Conversão de dose de infusão contínua em velocidade (mL/h) e o inverso. Só aritmética: sem faixas de dose.
// A concentração vem da solução que o médico preparou (quantidade de fármaco e volume final): nada é suposto.
export const UNIDADES_DOSE = {
    'mcg/kg/min': { rotulo: 'mcg/kg/min', base: 'massa', peso: true, porHora: 60 },
    'mcg/kg/h': { rotulo: 'mcg/kg/h', base: 'massa', peso: true, porHora: 1 },
    'mg/kg/h': { rotulo: 'mg/kg/h', base: 'massa', peso: true, porHora: 1000 },
    'mg/kg/min': { rotulo: 'mg/kg/min', base: 'massa', peso: true, porHora: 60000 },
    'mcg/min': { rotulo: 'mcg/min', base: 'massa', peso: false, porHora: 60 },
    'mg/h': { rotulo: 'mg/h', base: 'massa', peso: false, porHora: 1000 },
    'U/min': { rotulo: 'unidades/min', base: 'U', peso: false, porHora: 60 },
    'U/h': { rotulo: 'unidades/h', base: 'U', peso: false, porHora: 1 },
    'U/kg/h': { rotulo: 'unidades/kg/h', base: 'U', peso: true, porHora: 1 },
};
export const UNIDADES_QTD = {
    mg: { rotulo: 'mg', base: 'massa', fator: 1000 },
    mcg: { rotulo: 'mcg', base: 'massa', fator: 1 },
    U: { rotulo: 'unidades', base: 'U', fator: 1 },
};
export const OPCOES_DOSE = Object.entries(UNIDADES_DOSE).map(([valor, u]) => ({ valor, rotulo: u.rotulo }));
export const OPCOES_QTD = Object.entries(UNIDADES_QTD).map(([valor, u]) => ({ valor, rotulo: u.rotulo }));

/** Texto do problema, ou '' se estiver tudo certo. */
export function problema(v) {
    const ud = UNIDADES_DOSE[v.unidadeDose], uq = UNIDADES_QTD[v.unidadeQtd];
    if (!ud || !uq) return '';
    if (ud.base !== uq.base) return 'A unidade da quantidade de fármaco não combina com a unidade da dose (massa com massa, unidades com unidades).';
    if (ud.peso && !(v.peso > 0)) return 'Peso (obrigatório para dose por kg)';
    return '';
}
/** Concentração da solução na unidade base (mcg/mL ou unidades/mL). */
export const concentracao = (v) => (v.quantidade * UNIDADES_QTD[v.unidadeQtd].fator) / v.volume;
/** Quantidade de fármaco por hora (mcg ou unidades) para a dose dada. */
export const basePorHora = (v, dose) => dose * (UNIDADES_DOSE[v.unidadeDose].peso ? v.peso : 1) * UNIDADES_DOSE[v.unidadeDose].porHora;
/** Dose -> velocidade (mL/h). */
export const velocidade = (v) => basePorHora(v, v.dose) / concentracao(v);
/** Velocidade (mL/h) -> dose na unidade escolhida. */
export const doseDaVelocidade = (v) => (v.vazao * concentracao(v)) / (UNIDADES_DOSE[v.unidadeDose].peso ? v.peso : 1) / UNIDADES_DOSE[v.unidadeDose].porHora;

const f = (n, c = 2) => Number(n.toFixed(c)).toLocaleString('pt-BR', { maximumFractionDigits: c });
export const textoConc = (v) => { const c = concentracao(v), m = UNIDADES_QTD[v.unidadeQtd].base === 'U'; return m ? `${f(c, 3)} unidades/mL` : c >= 1000 ? `${f(c / 1000, 3)} mg/mL (${f(c, 0)} mcg/mL)` : `${f(c, 2)} mcg/mL`; };
export const avisosInfusao = (v, mlh) => {
    const out = [];
    if (mlh > 500) out.push('Velocidade acima de 500 mL/h: confira os dados e se a bomba comporta.');
    if (mlh < 0.1) out.push('Velocidade abaixo de 0,1 mL/h: abaixo da precisão da maioria das bombas; considere diluir mais.');
    return out;
};
