// src/utils/totalCalc.js
// Cálculo automático do campo "Total" da receita (botão Σ): dose × doses no período, convertido em
// embalagens quando a dose é em mL ou g e o catálogo informa o volume da embalagem.
// É só uma sugestão com a conta à mostra (memória de cálculo): o médico confere e pode ajustar a fórmula.

import { DOSE_UNITS, countDoses, dosesPerDayOf } from './posology.js';
import { PRESC_UNITS, inferPrescUnit } from './prescUnits.js';
import { exigeReceitaEspecial } from './controlType.js';

// Uso contínuo não tem duração; o total sugerido cobre o prazo máximo de tratamento da receita.
// Fácil de ajustar: mude os números abaixo.
export const MAX_DAYS_SPECIAL = 60;   // receita especial / controlada (listas A, B, C, tarja preta)
export const MAX_DAYS_COMMON = 30;    // demais receitas

/** Dias de tratamento que o Total cobre em uso contínuo, conforme o tipo de receita do medicamento. */
export function maxTreatmentDays(controlType) {
    return exigeReceitaEspecial(controlType) ? MAX_DAYS_SPECIAL : MAX_DAYS_COMMON;
}

const fmt = (n) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2, useGrouping: false }).format(n);
const plural = (unit, qty) => {
    const u = PRESC_UNITS.find(x => x.value === unit);
    return u && qty > 1 ? u.plural : unit;
};

/**
 * Volume/peso por embalagem a partir de `display.volume` (unit_volume do catálogo) ou, se faltar, da apresentação
 * ("Frasco 120 mL", "Bisnaga 3,5 g"). Litro vira mL.
 * @returns {{ value: number, unit: 'mL'|'g' } | null}
 */
export function parsePackVolume(display) {
    const texts = [display?.volume, display?.presentation].filter(Boolean);
    for (const t of texts) {
        const all = [...String(t).matchAll(/(\d+(?:[.,]\d+)?)\s*(ml|l|g)\b/gi)];
        if (!all.length) continue;
        const m = all[all.length - 1];
        let value = Number(m[1].replace(',', '.'));
        let unit = m[2].toLowerCase();
        if (!(value > 0)) continue;
        if (unit === 'l') { value *= 1000; unit = 'ml'; }
        return { value, unit: unit === 'g' ? 'g' : 'mL' };
    }
    return null;
}

/**
 * Calcula o Total sugerido.
 * @param {{ posology: object, doseValue: number, display?: object|null, controlType?: string }} input
 *   posology: estrutura validada; doseValue: dose numérica (já resolvida se era fórmula);
 *   controlType: tipo do medicamento, define os dias cobertos em uso contínuo
 * @returns {{ ok: boolean, qty: number|null, unit: string, memory: string, message: string,
 *             vars: { dose: number, doses_dia: number|null, dias: number|null, doses_total: number|null, volume_embalagem: number|null } }}
 */
export function computeTotal({ posology, doseValue, display = null, controlType = '' } = {}) {
    const dose = Number(doseValue);
    const continuous = posology?.duration?.unit === 'continuo';
    const contDays = continuous ? maxTreatmentDays(controlType) : null;
    const cd = countDoses(continuous
        ? { ...posology, duration: { unit: 'dias', value: String(contDays) } }
        : posology);
    const pack = parsePackVolume(display);
    const vars = {
        dose: dose > 0 ? dose : 0,
        doses_dia: dosesPerDayOf(posology?.frequency),
        dias: cd?.days ?? null,
        doses_total: cd?.doses ?? null,
        volume_embalagem: pack?.value ?? null,
    };
    const fail = (message) => ({ ok: false, qty: null, unit: '', memory: '', message, vars });

    if (!posology?.dose?.unit || !(dose > 0)) return fail('Preencha a dose (quantidade e unidade) para calcular o total.');
    if (!cd) return fail('Defina a frequência e a duração (ou dose única) para calcular o total. Em uso contínuo, o total cobre o prazo máximo da receita (60 dias na especial, 30 nas demais).');

    const unit = posology.dose.unit;
    const totalDose = Number((dose * cd.doses).toFixed(6));
    const du = DOSE_UNITS.find(u => u.value === unit);
    const doseText = `${fmt(dose)} ${dose > 1 && du ? du.plural : unit}`;
    const dosesText = `${fmt(cd.doses)} ${cd.doses === 1 ? 'dose' : 'doses'}`;
    const contNote = continuous && cd.days ? ` (uso contínuo: ${contDays} dias, prazo máximo da receita; ajuste se o médico decidir outro)` : '';

    // unidades contáveis (comprimido, cápsula, ampola...): o total é o número de unidades
    if (du?.pack) {
        const qty = Math.ceil(totalDose);
        const totalText = `${fmt(totalDose)} ${totalDose > 1 ? du.plural : du.value}`;
        return {
            ok: true, qty, unit: du.pack, vars,
            memory: `${doseText} × ${dosesText} = ${totalText}` + (qty !== totalDose ? ` → ${qty} ${plural(du.pack, qty)} (arredondado para cima)` : '') + contNote,
            message: '',
        };
    }

    // líquidos e semissólidos (mL, g) com o volume da embalagem conhecido: o total é o número de embalagens
    if ((unit === 'mL' || unit === 'g') && pack && pack.unit === unit) {
        const raw = totalDose / pack.value;
        const qty = Math.ceil(Number(raw.toFixed(6)));
        const packUnit = inferPrescUnit(display?.packaging || '', display?.form || '') || 'embalagem';
        const packName = packUnit === 'embalagem' || packUnit === 'comprimido' || packUnit === 'cápsula' ? (unit === 'mL' ? 'frasco' : 'bisnaga') : packUnit;
        return {
            ok: true, qty, unit: packName, vars,
            memory: `${doseText} × ${dosesText} = ${fmt(totalDose)} ${unit} ÷ ${fmt(pack.value)} ${unit} por ${packName} = ${fmt(raw)} → ${qty} ${plural(packName, qty)} (arredondado para cima)` + contNote,
            message: '',
        };
    }

    // mL/g sem o volume da embalagem: sugere o volume total
    if (unit === 'mL' || unit === 'g') {
        return {
            ok: true, qty: totalDose, unit, vars,
            memory: `${doseText} × ${dosesText} = ${fmt(totalDose)} ${unit}. O catálogo não informa o tamanho da embalagem: ajuste a fórmula se quiser o total em frascos.` + contNote,
            message: '',
        };
    }

    return fail(`Para dose em ${unit} o total não é calculado sozinho (depende do medicamento). Digite o total ou use "Ajustar fórmula".`);
}
