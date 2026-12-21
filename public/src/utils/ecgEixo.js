// Ajuda para achar o eixo do QRS no plano frontal a partir da amplitude líquida em DI e aVF.
// Geometria do sistema hexaxial: DI aponta para 0° e aVF para +90°. Porém as derivações aumentadas (aVF) têm amplitude √3/2 (≈0,866) da
// projeção equivalente: com DI = A·cosθ, DII = A·cos(θ−60°) e DIII = A·cos(θ−120°), aVF = (DII+DIII)/2 = (√3/2)·A·sinθ.
// Logo a forma exata é θ = atan2(2·aVF/√3, DI) (ex.: DI +5 e aVF +5 → ≈ +49°, não +45°). Só a unidade relativa importa (mm ou mV).
// Fontes: ecgpedia (https://en.ecgpedia.org/wiki/QRS_axis) e 2minutemedicine (https://www.2minutemedicine.com/ecg/left-axis-deviation/).
// Único limite numérico citado: eixo normal do QRS de -30° a +90° (Diretriz SBC 2022, seção 5.1.2).

const num = (v) => { const s = String(v ?? '').trim().replace(',', '.'); return /^[+-]?\d+(\.\d+)?$/.test(s) ? Number(s) : null; };

export function eixoPorDerivacoes(di, avf) {
    const a = num(di); const b = num(avf);
    if (a === null || b === null) return null;
    if (a === 0 && b === 0) return { indeterminado: true, texto: 'Indeterminado: complexo isobifásico (soma zero) em DI e em aVF. Procure outra derivação.' };
    let g = Math.round(Math.atan2(2 * b / Math.sqrt(3), a) * 180 / Math.PI);
    if (g === -180) g = 180;
    if (Object.is(g, -0)) g = 0;
    const quadrante = a >= 0 && b >= 0 ? 'inferior esquerdo (0° a +90°)' : a >= 0 ? 'superior esquerdo (0° a −90°)' : b >= 0 ? 'inferior direito (+90° a ±180°)' : 'superior direito (−90° a ±180°, "terra de ninguém")';
    return { graus: g, quadrante, texto: `${g > 0 ? '+' : ''}${g}°`.replace('-', '−') };
}

/** Julgamento com o limite citado pela diretriz (-30° a +90°). */
export function eixoQrsNaFaixa(graus) {
    if (!Number.isFinite(graus)) return null;
    return graus >= -30 && graus <= 90 ? 'dentro de −30° a +90° (limites normais citados na SBC 2022, seção 5.1.2)' : 'fora de −30° a +90° (limites normais citados na SBC 2022, seção 5.1.2)';
}
