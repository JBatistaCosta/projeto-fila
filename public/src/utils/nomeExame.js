// Nome completo e contraste dos exames de imagem (a lista e a impressão usam o mesmo texto).
const PREFIXO = { TC: 'Tomografia computadorizada de', RNM: 'Ressonância magnética de', RM: 'Ressonância magnética de', RX: 'Radiografia de', USG: 'Ultrassonografia de', US: 'Ultrassonografia de' };
const JA_COMPLETO = /^(angio|eco|estudo|perfus|espectro|endoscop|pet|cintilo|tomografia|ressonância|ressonancia|radiografia|ultrassonografia|ultra-sonografia)/i;

/** "Tórax" (TC) → "Tomografia computadorizada de tórax". Nomes que já são completos ficam como estão. */
export function nomeCompletoExame(ex = {}) {
    const parte = String(ex.bodyPart || '').trim();
    const prefixo = PREFIXO[ex.modality];
    if (!parte || !prefixo || JA_COMPLETO.test(parte)) return parte;
    const meio = /^[A-ZÀ-Ý][a-zà-ÿ]/.test(parte) ? parte.charAt(0).toLowerCase() + parte.slice(1) : parte;
    return `${prefixo} ${meio}`;
}

export const usaContraste = (ex = {}) => ex.modality === 'TC' || ex.modality === 'RNM' || ex.modality === 'RM';

/** Em TC e RM sempre diz se é com ou sem contraste; nos demais só quando há contraste. */
export function textoContraste(ex = {}) {
    const c = ex.contrast || 'sem';
    if (c === 'com') return 'Com contraste';
    if (c === 'com-sem') return 'Com e sem contraste';
    return usaContraste(ex) ? 'Sem contraste' : '';
}
