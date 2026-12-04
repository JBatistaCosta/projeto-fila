// Exporta a posologia estruturada (utils/posology.js) para HL7 FHIR R4: MedicationRequest.dosageInstruction[].
// Só dados: não envia nada a lugar nenhum. Códigos de via em SNOMED CT (a conferir); a unidade vai em UCUM quando existe.
import { normalizePosology } from './posology.js';

const SNOMED = 'http://snomed.info/sct';
const UCUM = 'http://unitsofmeasure.org';

/** Via → SNOMED CT (código e nome em inglês). Vias fora da lista saem só com texto. */
export const VIA_SNOMED = {
    oral: ['26643006', 'Oral route'], sublingual: ['37839007', 'Sublingual route'], intramuscular: ['78421000', 'Intramuscular route'],
    intravenosa: ['47625008', 'Intravenous route'], subcutanea: ['34206005', 'Subcutaneous route'], topica: ['6064005', 'Topical route'],
    oftalmica: ['54485002', 'Ophthalmic route'], otologica: ['10547007', 'Otic route'], nasal: ['46713006', 'Nasal route'],
    inalatoria: ['447694001', 'Respiratory tract route'], retal: ['37161004', 'Rectal route'], vaginal: ['16857009', 'Vaginal route'],
    transdermica: ['45890007', 'Transdermal route'],
};

/** Unidade da dose → UCUM (unidades de massa e volume) ou unidade anotada {…} (contáveis). */
const UCUM_UNIT = { mL: 'mL', mg: 'mg', g: 'g', mcg: 'ug', UI: '[IU]', gota: '{drop}', comprimido: '{tablet}', 'cápsula': '{capsule}', ampola: '{ampoule}', 'sachê': '{sachet}', 'supositório': '{suppository}', adesivo: '{patch}', jato: '{puff}', 'aplicação': '{application}' };
const DIA = { dias: 'd', semanas: 'wk', meses: 'mo' };
const WHEN = { jejum: 'AC', antes_refeicoes: 'AC', apos_refeicoes: 'PC', manha: 'MORN', noite: 'NIGHT', ao_deitar: 'HS' };

const num = (s) => { const n = parseFloat(String(s ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };

function timing(p) {
    const repeat = {};
    const f = p.frequency, d = p.duration;
    if (f?.kind === 'interval') Object.assign(repeat, { frequency: 1, period: num(f.value), periodUnit: 'h' });
    else if (f?.kind === 'daily') Object.assign(repeat, { frequency: num(f.value), period: 1, periodUnit: 'd' });
    else if (f?.kind === 'days') Object.assign(repeat, { frequency: 1, period: num(f.value), periodUnit: 'd' });
    else if (f?.kind === 'weekly') Object.assign(repeat, { frequency: num(f.value), period: 1, periodUnit: 'wk' });
    else if (f?.kind === 'monthly') Object.assign(repeat, { frequency: num(f.value), period: 1, periodUnit: 'mo' });
    else if (f?.kind === 'weekdays') {
        const nomes = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
        repeat.dayOfWeek = String(f.value).split(',').map((x) => nomes[Number(x) - 1]).filter(Boolean);
        Object.assign(repeat, { frequency: 1, period: 1, periodUnit: 'd' });
    } else if (f?.kind === 'once') Object.assign(repeat, { frequency: 1, period: 1, periodUnit: 'd' });
    if (d && d.unit !== 'continuo' && DIA[d.unit] && num(d.value)) repeat.boundsDuration = { value: num(d.value), unit: d.unit, system: UCUM, code: DIA[d.unit] };
    if (f?.kind === 'once') repeat.count = 1;
    if (p.timing && WHEN[p.timing]) repeat.when = [WHEN[p.timing]];
    return Object.keys(repeat).length ? { repeat } : undefined;
}

/**
 * `posology` → um elemento de `dosageInstruction`. `texto` (o que vai impresso na receita) entra em `text`.
 * Dose com fórmula (${...}) não tem valor fixo: sai só no texto, sem `doseQuantity`.
 */
export function posologiaParaFhir(posology, texto = '', sequence = 1) {
    const p = normalizePosology({ ...(posology || {}) });
    if (!p) return null;
    const out = { sequence };
    if (texto) out.text = texto;
    const t = timing(p); if (t) out.timing = t;
    if (p.frequency?.kind === 'prn' || p.condition) out.asNeededBoolean = true;
    if (p.condition) { delete out.asNeededBoolean; out.asNeededCodeableConcept = { text: p.condition }; }
    if (p.route) {
        const v = VIA_SNOMED[p.route];
        out.route = v ? { coding: [{ system: SNOMED, code: v[0], display: v[1] }], text: p.route } : { text: p.route };
    }
    const v = num(p.dose?.qty);
    if (p.dose && v !== null && !String(p.dose.qty).includes('${')) {
        out.doseAndRate = [{ doseQuantity: { value: v, unit: p.dose.unit, system: UCUM, code: UCUM_UNIT[p.dose.unit] || p.dose.unit } }];
    }
    if (p.notes?.length) out.additionalInstruction = p.notes.map((text) => ({ text }));
    return out;
}

/** Item da receita → MedicationRequest (rascunho, sem paciente nem prescritor). */
export function itemParaMedicationRequest(item) {
    const di = posologiaParaFhir(item.posology, item.usage);
    return { resourceType: 'MedicationRequest', status: 'draft', intent: 'order', medicationCodeableConcept: { text: item.name }, dosageInstruction: di ? [di] : [] };
}

/** Várias fases → vários `dosageInstruction` com `sequence` 1, 2, 3 (FHIR liga as fases em ordem). */
export function fasesParaFhir(posologias, frases = []) {
    return posologias.map((p, i) => posologiaParaFhir(p, frases[i] || '', i + 1)).filter(Boolean);
}
