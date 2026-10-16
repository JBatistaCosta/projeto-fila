const test = require('node:test');
const assert = require('node:assert/strict');
const { parsePresentation } = require('./cmedTransform.js');

test('associação com unidade compartilhada: cada dose vira um item, na ordem', () => {
    const r = parsePresentation('(100 + 25) mg Com Rev CT BL AL Plas Opc X 30');
    assert.deepEqual(r.concentrationList, ['100mg', '25mg']);
    assert.equal(r.concentration, '100mg + 25mg');
});

test('doses repetidas são mantidas (cada uma pertence a uma substância)', () => {
    const r = parsePresentation('(10 + 10) mg Com CT BL AL AL X 30');
    assert.deepEqual(r.concentrationList, ['10mg', '10mg']);
});

test('vírgula decimal e três substâncias', () => {
    assert.deepEqual(parsePresentation('(3 + 0,02) mg Com Rev CT BL AL Plas Pvc/pvdc Opc X 24').concentrationList, ['3mg', '0.02mg']);
    assert.deepEqual(parsePresentation('(400 + 4 + 4) mg Cap Dura Cx BL AL Plas Pvc/pvdc Trans X 100').concentrationList, ['400mg', '4mg', '4mg']);
});

test('unidade composta no grupo: (mg/mL)', () => {
    assert.deepEqual(parsePresentation('(40 + 8) mg/ml Susp Oral CT FR Vd Amb X 100 mL').concentrationList.slice(0, 2), ['40mg/mL', '8mg/mL']);
});

test('formatos que já funcionavam continuam iguais', () => {
    assert.deepEqual(parsePresentation('6 mcg + 100 mcg Cap Dura Po Inal CT FR Plas Opc X 60 + Inal').concentrationList.slice(0, 2), ['6mcg', '100mcg']);
    assert.deepEqual(parsePresentation('10 mg Com Rev CT BL AL AL X 30').concentrationList, ['10mg']);
    assert.deepEqual(parsePresentation('5 Mg/ml Sol Dil Inj CT FR AMP Vd Trans X 1 mL').concentrationList.slice(0, 1), ['5mg/mL']);
});
