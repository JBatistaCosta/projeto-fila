// Exporta a posologia estruturada (utils/posology.js) para HL7 FHIR R4: MedicationRequest.dosageInstruction[].
// Só dados: não envia nada a lugar nenhum. Códigos de via em SNOMED CT (a conferir); a unidade vai em UCUM quando existe.
import { normalizePosology, composePosology, durationText } from './posology.js';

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

const ehPausa = (p) => !!p?.dose && Number(String(p.dose.qty).replace(',', '.')) === 0;
const horaDoHorario = (v) => (v === 'ao_deitar' ? 'HS' : v === 'manha' ? 'MORN' : v === 'noite' ? 'NIGHT' : null);

/** Fase de pausa: sem dose; só o texto e a duração (a ordem `sequence` mostra quando as outras voltam). */
function pausaParaFhir(p, sequence) {
    const out = { sequence, text: `Não tomar ${durationText(p.duration)} (pausa).` };
    const t = timing({ ...p, frequency: null, timing: '' });
    if (t) out.timing = t;
    return out;
}

/**
 * Item da receita → MedicationRequest (rascunho, sem paciente nem prescritor). Entende o que o item guarda de composto:
 * - `fases`: um `dosageInstruction` por fase, `sequence` 1, 2, 3 (pausa vira instrução só com texto e duração);
 * - `horarios` (doses em horários do dia): uma instrução por dose, sem `sequence` (tomadas no mesmo dia, cada uma no seu horário);
 * - `ciclo` e `dias_mes`: uma instrução com o texto inteiro e a regra em `additionalInstruction` (FHIR R4 não tem campo próprio);
 * - `inicio_data`: `timing.event` da primeira instrução.
 * Tudo a conferir; o texto impresso (`text`) é a referência.
 */
export function itemParaMedicationRequest(item) {
    const usage = String(item.originalUsage || item.usage || '').trim();
    let di = [];
    if (item.horarios?.doses?.length) {
        const { doses, rota, duracao } = item.horarios;
        di = doses.map((d) => {
            const p = { dose: d.dose, route: rota, frequency: { kind: 'daily', value: '1' }, duration: duracao, timing: horaDoHorario(d.horario) ? d.horario : '' };
            const x = posologiaParaFhir(p, `${d.dose.qty} ${d.dose.unit} ${d.frase}`);
            delete x.sequence;
            if (!horaDoHorario(d.horario)) x.additionalInstruction = [...(x.additionalInstruction || []), { text: d.frase }];
            return x;
        });
        if (di[0]) di[0].additionalInstruction = [...(di[0].additionalInstruction || []), { text: usage }];
    } else if (item.ciclo || item.dias_mes) {
        const x = posologiaParaFhir(item.fases?.[0] || item.posology, usage);
        if (x) {
            if (item.ciclo) x.additionalInstruction = [{ text: `Ciclo: ${item.ciclo.com} dias tomando e ${item.ciclo.sem} dias de pausa, repetido ${item.ciclo.vezes} vezes.` }, ...(x.additionalInstruction || [])];
            else {
                x.additionalInstruction = [{ text: `Nos dias ${item.dias_mes.dias.join(', ')} de cada mês.` }, ...(x.additionalInstruction || [])];
                if (x.timing?.repeat) { delete x.timing.repeat.frequency; delete x.timing.repeat.period; delete x.timing.repeat.periodUnit; }
            }
            di = [x];
        }
    } else if (Array.isArray(item.fases) && item.fases.length > 1) {
        di = item.fases.map((p, i) => (ehPausa(p) ? pausaParaFhir(p, i + 1) : posologiaParaFhir(p, composePosology(p), i + 1))).filter(Boolean);
    } else {
        const x = posologiaParaFhir(item.posology, item.usage);
        di = x ? [x] : [];
    }
    if (item.inicio_data && di[0]) di[0].timing = { ...(di[0].timing || {}), event: [item.inicio_data] };
    return { resourceType: 'MedicationRequest', status: 'draft', intent: 'order', medicationCodeableConcept: { text: item.name }, dosageInstruction: di };
}

/** Várias fases → vários `dosageInstruction` com `sequence` 1, 2, 3 (FHIR liga as fases em ordem). */
export function fasesParaFhir(posologias, frases = []) {
    return posologias.map((p, i) => posologiaParaFhir(p, frases[i] || '', i + 1)).filter(Boolean);
}
