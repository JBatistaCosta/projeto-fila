const test = require('node:test');
const assert = require('node:assert/strict');
const { mgPorMl, mEqPorMl, resolverApelido, mEqPorLitroPorIon } = require('./solucoes.js');

test('concentração vira mg/mL', () => {
    assert.equal(mgPorMl('0,9%'), 9);
    assert.equal(mgPorMl('9 mg/mL'), 9);
    assert.equal(mgPorMl('6 g/L'), 6);
    assert.equal(mgPorMl('10 g/100 mL'), 100);
    assert.equal(mgPorMl('20%'), 200);
    assert.equal(mgPorMl('algo estranho'), null);
});

test('soro fisiológico 0,9%: 0,154 mEq/mL = 154 mEq/L de sódio', () => {
    assert.equal(resolverApelido('Soro Fisiológico').descricao, 'Cloreto de sódio 0,9%');
    assert.equal(mEqPorMl('Cloreto de Sódio', mgPorMl('0,9%')), 0.154);
    assert.equal(mEqPorLitroPorIon('soro fisiológico').Na, 154);
});

test('ampolas: NaCl 20% = 3,42 mEq/mL; sulfato de magnésio 50% = 4,06 mEq/mL; cloreto de cálcio 10% = 1,36 mEq/mL', () => {
    assert.equal(mEqPorMl('Cloreto de Sódio', mgPorMl('20%')), 3.422);
    assert.equal(mEqPorMl('Sulfato de Magnésio', mgPorMl('50%')), 4.055);
    assert.equal(mEqPorMl('Cloreto de Cálcio', mgPorMl('10%')), 1.36);
});

test('Ringer lactato bate com a USP (Na ≈ 130, K ≈ 4, Ca ≈ 2,7 mEq/L)', () => {
    const r = mEqPorLitroPorIon('Ringer Lactato');
    assert.ok(Math.abs(r.Na - 130.3) < 0.5, `Na ${r.Na}`);
    assert.ok(Math.abs(r.K - 4) < 0.2, `K ${r.K}`);
    assert.ok(Math.abs(r.Ca - 2.7) < 0.1, `Ca ${r.Ca}`);
});

test('sem dado, não chuta', () => {
    assert.equal(mEqPorMl('Metformina', 10), null);
    assert.equal(resolverApelido('soro xyz'), null);
});
