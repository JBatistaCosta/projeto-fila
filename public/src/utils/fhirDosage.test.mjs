import test from 'node:test';
import assert from 'node:assert/strict';
import { posologiaParaFhir, itemParaMedicationRequest } from './fhirDosage.js';

test('amoxicilina 1 cápsula oral 8/8 h por 7 dias', () => {
    const d = posologiaParaFhir({ dose: { qty: '1', unit: 'cápsula' }, route: 'oral', frequency: { kind: 'interval', value: '8' }, duration: { value: '7', unit: 'dias' } }, 'Tomar 1 cápsula por via oral, de 8/8 horas, por 7 dias.');
    assert.deepEqual(d.timing.repeat, { frequency: 1, period: 8, periodUnit: 'h', boundsDuration: { value: 7, unit: 'dias', system: 'http://unitsofmeasure.org', code: 'd' } });
    assert.equal(d.route.coding[0].code, '26643006');
    assert.deepEqual(d.doseAndRate[0].doseQuantity, { value: 1, unit: 'cápsula', system: 'http://unitsofmeasure.org', code: '{capsule}' });
    assert.equal(d.sequence, 1);
});

test('SOS com condição, momento, vírgula decimal e fórmula', () => {
    const d = posologiaParaFhir({ dose: { qty: '0,25', unit: 'mg' }, route: 'sc', frequency: { kind: 'weekly', value: '1' }, timing: 'apos_refeicoes', condition: 'se dor' });
    assert.equal(d.doseAndRate[0].doseQuantity.value, 0.25);
    assert.deepEqual(d.timing.repeat.when, ['PC']);
    assert.equal(d.asNeededCodeableConcept.text, 'se dor');
    const f = posologiaParaFhir({ dose: { qty: '${10*peso}', unit: 'mL' }, route: 'oral', frequency: { kind: 'interval', value: '6' } });
    assert.equal(f.doseAndRate, undefined);
});

test('uso contínuo não tem duração e item vira MedicationRequest', () => {
    const r = itemParaMedicationRequest({ name: 'Losartana 50 mg', usage: 'x', posology: { dose: { qty: '1', unit: 'comprimido' }, route: 'oral', frequency: { kind: 'interval', value: '24' }, duration: { value: '', unit: 'continuo' } } });
    assert.equal(r.resourceType, 'MedicationRequest');
    assert.equal(r.dosageInstruction[0].timing.repeat.boundsDuration, undefined);
});

import { parseFases } from './fasesPosologia.js';
import { itemParaMedicationRequest as _mr } from './fhirDosage.js';
const itemDe = (txt, extra = {}) => { const r = parseFases(txt); return { name: 'X', usage: r.frase, fases: r.posologias, ciclo: r.ciclo, dias_mes: r.diasMes, horarios: r.horarios, ...extra }; };

test('FHIR: todas as fases, com pausa e início', () => {
    const mr = _mr(itemDe('4cp vo 24h 5d > 0cp 6d > 1cp 5d', { inicio_data: '2026-12-20' }));
    const di = mr.dosageInstruction;
    assert.equal(di.length, 3);
    assert.deepEqual(di.map((d) => d.sequence), [1, 2, 3]);
    assert.equal(di[0].doseAndRate[0].doseQuantity.value, 4);
    assert.match(di[1].text, /^Não tomar por 6 dias/);
    assert.equal(di[1].doseAndRate, undefined);
    assert.deepEqual(di[0].timing.event, ['2026-12-20']);
});
test('FHIR: doses por horário, ciclo e dias do mês', () => {
    const h = _mr(itemDe('6ui sc manhã + 14ui sc noite uc')).dosageInstruction;
    assert.equal(h.length, 2);
    assert.equal(h[0].sequence, undefined);
    assert.deepEqual([h[0].timing.repeat.when, h[1].timing.repeat.when], [['MORN'], ['NIGHT']]);
    assert.equal(h[1].doseAndRate[0].doseQuantity.value, 14);
    const c = _mr(itemDe('1cp vo 24h ciclo:21/7x6')).dosageInstruction;
    assert.equal(c.length, 1);
    assert.match(c[0].additionalInstruction[0].text, /21 dias tomando e 7 dias de pausa, repetido 6 vezes/);
    const d = _mr(itemDe('1cp vo dias:1,15 6m')).dosageInstruction[0];
    assert.match(d.additionalInstruction[0].text, /dias 1, 15 de cada mês/);
    assert.equal(d.timing.repeat.period, undefined);
});
