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
