// src/utils/calculoSolucao.js
// Texto do bloco "Composição calculada" (regexmed.calculo, gravado pelo Sync; ver functions/solucoes.js).
// Valores teóricos: calorias pelos fatores da glicose; osmolaridade ideal (cada partícula conta 1).

const num = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const volumeTexto = (ml) => (ml >= 1000 && ml % 1000 === 0 ? `${ml / 1000} L` : `${num(ml)} mL`);

/** @returns {string[]} linhas para mostrar; vazio se não há cálculo */
export function linhasDoCalculo(c) {
    if (!c || typeof c !== 'object') return [];
    const out = [];
    if (c.kcal_por_L != null) {
        const emb = c.kcal_por_embalagem != null && c.volume_mL ? ` · ${num(c.kcal_por_embalagem)} kcal na embalagem de ${volumeTexto(c.volume_mL)}` : '';
        out.push(`Calorias: ${num(c.kcal_por_L)} kcal/L${emb}`);
    }
    if (c.osmolaridade_mOsm_L != null) out.push(`Osmolaridade teórica: ${num(c.osmolaridade_mOsm_L)} mOsm/L`);
    const ions = Object.entries(c.mEq_por_L || {}).map(([k, v]) => `${k.slice(0, -1)}${k.endsWith('+') ? '⁺' : '⁻'} ${num(v)} mEq/L`);
    if (ions.length) out.push(`Íons: ${ions.join(' · ')}`);
    return out;
}

export function origemDoCalculo(c) {
    if (!c?.base) return '';
    return c.base.startsWith('solucao_padrao:') ? 'solução padrão conhecida' : 'uma substância';
}
