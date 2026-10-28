// src/utils/recalcReceita.js
// Recalcula os itens da receita comum quando o peso (ou a altura, ou a idade) do paciente muda depois de o item
// já estar na lista. O item guarda o texto original com as fórmulas `${...}` (originalUsage / originalTotal) e,
// se tiver casos, a árvore de casos; aqui só refazemos a conta, sem mexer em item sem fórmula nem caso.
// Funções puras: quem chama entrega `resolve` (resolve fórmulas) e `applyCases` (escolhe o caso do paciente).

import { dosesPerDay } from './doseFormulas.js';

const temFormula = (s) => String(s || '').includes('${');

/** O item depende do paciente? (fórmula no texto, no total, na dose estruturada, ou casos) */
export function itemDependeDoPaciente(item) {
    if (!item || item.isObs) return false;
    return !!item.cases
        || temFormula(item.originalUsage) || temFormula(item.originalTotal)
        || temFormula(item.originalDoseQty) || temFormula(item.posology?.dose?.qty);
}

/**
 * @param {object[]} items  itens da receita
 * @param {{ resolve: (text:string, posCtx:object) => {text:string, problems:string[]}, applyCases?: (item:object) => object }} ctx
 * @returns {{ items: object[], changes: {name,before,after}[], skipped: {name,reason}[], alerts: {name,message}[], unchanged: number }}
 */
export function recalcReceitaItems(items, { resolve, applyCases } = {}) {
    const changes = [], skipped = [], alerts = [];
    let unchanged = 0;
    const out = (items || []).map((original) => {
        if (!itemDependeDoPaciente(original)) return original;
        let item = original;
        if (item.cases) {
            const r = applyCases ? applyCases(item) : { ok: false, message: 'casos indisponíveis.' };
            if (!r.ok) { skipped.push({ name: original.name, reason: r.message }); return original; }
            (r.overlaps || []).forEach((o) => alerts.push({ name: original.name, message: `${o} valem juntos; usei o primeiro.` }));
            item = r.item;
        }
        const baseUsage = item.originalUsage || item.usage || '';
        const baseTotal = item.originalTotal || item.total || '';
        const posCtx = { doses_dia: dosesPerDay(item.posology?.frequency) };
        const problems = [];
        let usage = baseUsage, total = baseTotal, posology = item.posology || null;
        let originalDoseQty = item.originalDoseQty;

        if (temFormula(baseUsage)) { const r = resolve(baseUsage, posCtx); problems.push(...r.problems); usage = r.text; }
        if (temFormula(baseTotal)) { const r = resolve(baseTotal, posCtx); problems.push(...r.problems.map((p) => `Total: ${p}`)); total = r.text; }

        const doseBase = temFormula(originalDoseQty) ? originalDoseQty : (temFormula(posology?.dose?.qty) ? posology.dose.qty : null);
        if (doseBase) {
            const r = resolve(doseBase, posCtx);
            problems.push(...r.problems.map((p) => `Dose: ${p}`));
            posology = { ...posology, dose: { ...posology.dose, qty: r.text } };
            originalDoseQty = doseBase;
        } else if (posology && temFormula(baseUsage)) {
            alerts.push({ name: original.name, message: 'item antigo: a dose em blocos (posologia estruturada) não foi refeita, só o texto. Confira.' });
        }

        if (problems.length) { skipped.push({ name: original.name, reason: problems[0] }); return original; }

        const merged = { ...item, usage, originalUsage: baseUsage, total, originalTotal: baseTotal, posology };
        if (originalDoseQty !== undefined) merged.originalDoseQty = originalDoseQty;
        const mudou = usage !== original.usage || total !== original.total;
        if (!mudou) { unchanged++; return original; }
        const resumo = (u, t) => [u, t].filter(Boolean).join(' · Qtd: ');
        changes.push({ name: original.name, before: resumo(original.usage, original.total), after: resumo(usage, total) });
        return merged;
    });
    return { items: out, changes, skipped, alerts, unchanged };
}
