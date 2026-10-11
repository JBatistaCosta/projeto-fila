// src/utils/bodySurface.js
// Superfície corporal (SC, m²) a partir de peso (kg) e altura (cm).
// Mosteller (padrão): √(altura × peso / 3600). DuBois: 0,007184 × peso^0,425 × altura^0,725.

const valid = (w, h) => Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0;
const round2 = (n) => Math.round(n * 100) / 100;

export const BSA_FORMULAS = [
    { value: 'mosteller', label: 'Mosteller' },
    { value: 'dubois',    label: 'DuBois' },
];

export function mosteller(weightKg, heightCm) {
    const w = Number(weightKg), h = Number(heightCm);
    return valid(w, h) ? round2(Math.sqrt((h * w) / 3600)) : null;
}

export function dubois(weightKg, heightCm) {
    const w = Number(weightKg), h = Number(heightCm);
    return valid(w, h) ? round2(0.007184 * Math.pow(w, 0.425) * Math.pow(h, 0.725)) : null;
}

/** SC pela fórmula escolhida (padrão Mosteller); null se faltar peso ou altura. */
export function bodySurfaceArea(weightKg, heightCm, formula = 'mosteller') {
    return formula === 'dubois' ? dubois(weightKg, heightCm) : mosteller(weightKg, heightCm);
}
