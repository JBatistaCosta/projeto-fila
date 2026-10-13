'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const cs = require('./certSession');

const NOW = new Date('2026-10-13T12:00:00Z');
const sess = (extra = {}) => ({ tokenCifrado: 'v1.x.y.z', psc: 'VIDAAS', cpf: '12345678909', institutionId: 'i1', expiraEm: new Date(NOW.getTime() + 3600e3), ...extra });

test('computeExpiry usa o expires_in do provedor, com teto de 24 h e sem valores inválidos', () => {
    assert.equal(cs.computeExpiry(900, NOW).toISOString(), '2026-10-13T12:15:00.000Z');
    assert.equal(cs.computeExpiry(999999, NOW).getTime() - NOW.getTime(), 24 * 3600e3);
    for (const v of [0, -5, NaN, undefined, 'x']) assert.equal(cs.computeExpiry(v, NOW).getTime(), NOW.getTime());
});

test('isActive: token presente, não expirado, mesma unidade e CPF', () => {
    assert.equal(cs.isActive(sess(), NOW), true);
    assert.equal(cs.isActive(sess(), NOW, { institutionId: 'i1', cpf: '123.456.789-09' }), true);
    assert.equal(cs.isActive(sess(), NOW, { institutionId: 'outra' }), false);
    assert.equal(cs.isActive(sess(), NOW, { cpf: '11144477735' }), false);
    assert.equal(cs.isActive(sess({ expiraEm: new Date(NOW.getTime() - 1) }), NOW), false);
    assert.equal(cs.isActive(sess({ expiraEm: NOW }), NOW), false);
    assert.equal(cs.isActive(sess({ tokenCifrado: '' }), NOW), false);
    assert.equal(cs.isActive(null, NOW), false);
    assert.equal(cs.isActive(sess({ expiraEm: { toDate: () => new Date(NOW.getTime() + 1000) } }), NOW), true);   // Timestamp do Firestore
});

test('publicView nunca expõe o token e mostra provedor, validade e tempo restante', () => {
    const v = cs.publicView(sess({ aliasLabel: 'Certificado A3 Nuvem' }), NOW);
    assert.equal(v.ativo, true);
    assert.equal(v.provedor, 'VIDAAS');
    assert.equal(v.certificado, 'Certificado A3 Nuvem');
    assert.equal(v.cpfMascarado, '***.456.789-**');
    assert.equal(v.segundosRestantes, 3600);
    assert.equal(JSON.stringify(v).includes('v1.x.y.z'), false);
    assert.deepEqual(cs.publicView(sess({ expiraEm: new Date(NOW.getTime() - 1) }), NOW), { ativo: false });
    assert.deepEqual(cs.publicView(null, NOW), { ativo: false });
});

test('summarizeAccounts lista só provedores com certificado e seus certificados (slots)', () => {
    const r = cs.summarizeAccounts([
        { psc: 'VIDAAS', status: 'S', slots: [{ slot_alias: 'a1', label: 'Dra Ana A3' }, { slot_alias: 'a2' }] },
        { psc: 'SAFEID', status: 'N' },
        { psc: 'REMOTEID', status: 'S' },
    ]);
    assert.deepEqual(r, [
        { psc: 'VIDAAS', certificados: [{ alias: 'a1', rotulo: 'Dra Ana A3' }, { alias: 'a2', rotulo: 'a2' }] },
        { psc: 'REMOTEID', certificados: [] },
    ]);
});

test('documento legado com accessToken em texto é inativo', () => {
    const { tokenCifrado, ...legado } = sess();
    assert.equal(cs.isActive({ ...legado, accessToken: 'TEXTO' }, NOW), false);
});
