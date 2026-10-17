const test = require('node:test');
const assert = require('node:assert/strict');
const { planProfileRegexmed } = require('./medicationProfiles.js');

const cmed = (over = {}) => ({
    name: 'Losartana Potássica', trade_name: 'Cozaar', registro_anvisa: '1000000010011', ean_list: ['789'],
    form: 'Comprimido', concentration: '50mg', presentation: '50 mg Com CT BL X 30', base_cost: 8, ...over,
});
const profile = (c, regexmed) => ({ cmed: { ...c, source_version_id: 'v8' }, ...(regexmed ? { regexmed } : {}) });

test('perfil novo: nome do sistema vem do CMED e fica ativo', () => {
    const r = planProfileRegexmed(cmed(), null, 'v9');
    assert.equal(r.kind, 'added');
    assert.deepEqual(r.regexmed, {
        status: 'active', inactivated_at: null, inactivated_in_version: null,
        name: 'Losartana Potássica', trade_name: 'Cozaar', first_seen_version: 'v9',
    });
});

test('perfil antigo sem regexmed: o nome que o sistema já mostrava vira o nome do sistema', () => {
    const c = cmed();
    const r = planProfileRegexmed(cmed({ name: 'LOSARTANA (NOVO)' }), profile(c), 'v9');
    assert.equal(r.regexmed.name, 'Losartana Potássica');
    assert.equal(r.regexmed.first_seen_version, 'v8');
});

test('nome do sistema nunca é sobrescrito; nome novo da CMED vai para revisão', () => {
    const c = cmed();
    const p = profile(c, { name: 'Losartana Potássica', trade_name: 'Cozaar', status: 'active', first_seen_version: 'v5' });
    const r = planProfileRegexmed(cmed({ trade_name: 'Cozaar Novo' }), p, 'v9');
    assert.equal('name' in r.regexmed, false);
    assert.equal('trade_name' in r.regexmed, false);
    assert.equal(r.nameReview, true);
    assert.equal(r.regexmed.name_review.cmed_trade_name, 'Cozaar Novo');
});

test('alterado, igual e reativado', () => {
    const c = cmed();
    const ativo = profile(c, { name: 'x', trade_name: 'y', status: 'active', first_seen_version: 'v5' });
    assert.equal(planProfileRegexmed(cmed(), ativo, 'v9').kind, 'unchanged');
    assert.equal(planProfileRegexmed(cmed({ base_cost: 9 }), ativo, 'v9').kind, 'changed');
    const inativo = profile(c, { name: 'x', trade_name: 'y', status: 'inactive', first_seen_version: 'v5' });
    const r = planProfileRegexmed(cmed(), inativo, 'v9');
    assert.equal(r.kind, 'reactivated');
    assert.equal(r.regexmed.status, 'active');
});
