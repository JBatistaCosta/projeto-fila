// src/utils/caseItem.js
// Item da receita com CASOS (árvore condição → prescrição): escolhe o caso aplicável ao paciente e devolve o item
// já com a prescrição desse caso (usage, total, posologia) e o `case_result` (qual caso valeu e por quê).
// Usado ao adicionar o item, ao aplicar um modelo (protocolo) e ao escolher uma posologia do catálogo.
// Só o caso aceito é copiado para o item: é o que a tela mostra e o que é impresso.

import { evaluateTree } from './caseLogic.js';
import { composeTotalString } from './prescUnits.js';

/** Resultado da avaliação + dados do paciente usados (para gravar no item; sem undefined, válido no Firestore). */
export function buildCaseResult(ev, patient) {
    return {
        name: ev.path.map(p => p.name).join(' › '),
        reason: ev.path.map(p => p.reason).join(' · '),
        patient: {
            idade: patient.idade == null ? null : Math.round(patient.idade * 10) / 10,
            peso: patient.peso ?? null,
            altura: patient.altura ?? null,
            sc: patient.sc ?? null,
            alergias: patient.alergias?.informed ? patient.alergias.list : null,
        },
    };
}

/**
 * @param {object} item  item da receita ou do modelo; sem `cases` volta igual
 * @param {object} patient  { idade, peso, altura, sc, alergias: { informed, list } }
 * @returns {{ ok: true, item: object, overlaps: string[] } | { ok: false, message: string }}
 */
export function applyCasesToItem(item, patient) {
    if (!item?.cases) return { ok: true, item, overlaps: [] };
    const ev = evaluateTree(item.cases, patient);
    if (!ev.ok) return { ok: false, message: ev.message };
    const rx = ev.rx || {};
    const usage = String(rx.usage || '').trim();
    if (!usage) return { ok: false, message: `${ev.path.map(p => p.name).join(' › ')}: a prescrição deste caso está vazia.` };
    const total = composeTotalString(rx.qty || '', rx.unit || '');
    return {
        ok: true,
        overlaps: ev.overlaps,
        item: { ...item, usage, originalUsage: usage, total, originalTotal: total, posology: rx.posology || null, case_result: buildCaseResult(ev, patient) },
    };
}
