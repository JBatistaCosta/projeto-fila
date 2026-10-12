const test = require('node:test');
const assert = require('node:assert/strict');
const r = require('./receitaDocs.js');

test('doc_id: 128 bits, único e sem caracteres inseguros para URL', () => {
    const a = r.makeDocId(), b = r.makeDocId();
    assert.notEqual(a, b);
    assert.match(a, /^[A-Za-z0-9_-]{22}$/);
});
test('código curto: 3 blocos de 4, sem caracteres ambíguos', () => {
    for (let i = 0; i < 200; i++) assert.match(r.makeShortCode(), /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
});
test('iniciais do paciente', () => {
    assert.equal(r.patientInitials('NATALIA LINHARES AGUIAR'), 'N.L.A.');
    assert.equal(r.patientInitials('Maria de Souza'), 'M.S.');
    assert.equal(r.patientInitials(''), '');
});
test('resumo público: só nome e quantidade', () => {
    assert.deepEqual(r.sanitizeSummary({ name: ' Desalex ', total: '1 frasco', cid: 'J30', usage: 'x', cpf: '1' }), { nome: 'Desalex', quantidade: '1 frasco' });
});
test('hash: estável e muda com qualquer alteração', () => {
    const base = { grupo: 'notifB', itens: [{ nome: 'Diazepam', quantidade: '30 comprimidos' }], emitente: { nome: 'Dr X', conselho: 'CRM', numero: '1', uf: 'SP' }, emitidoEm: '2026-10-12T10:00:00Z', iniciais: 'N.L.A.' };
    const h = r.sha256Hex(r.canonicalContent(base));
    assert.equal(h, r.sha256Hex(r.canonicalContent({ ...base })));
    assert.equal(h.length, 64);
    assert.notEqual(h, r.sha256Hex(r.canonicalContent({ ...base, itens: [{ nome: 'Diazepam', quantidade: '60 comprimidos' }] })));
    assert.notEqual(h, r.sha256Hex(r.canonicalContent({ ...base, grupo: 'simples' })));
});
test('validade: padrões por tipo e configuração da instituição', () => {
    assert.equal(r.validityDays('antimicrobiano'), 10);
    assert.equal(r.validityDays('simples'), 180);
    assert.equal(r.validityDays('simples', { simples: 90 }), 90);
    assert.equal(r.validityDays('simples', { simples: -5 }), 180);
    assert.equal(r.computeValidoAte('2026-10-12T00:00:00Z', 'antimicrobiano').toISOString(), '2026-10-22T00:00:00.000Z');
});
test('identificação: CPF, passaporte ou justificativa', () => {
    assert.deepEqual(r.normalizeIdentification({ cpf: '123.456.789-09' }), { tipo: 'cpf', numero: '12345678909' });
    assert.deepEqual(r.normalizeIdentification({ passaporte: 'AB123', passaportePais: 'Peru' }), { tipo: 'passaporte', numero: 'AB123', pais: 'Peru' });
    assert.equal(r.normalizeIdentification({ justificativaSemCpf: 'criança sem CPF' }).tipo, 'justificativa');
    assert.equal(r.normalizeIdentification({}).tipo, 'nenhuma');
});
test('pedido de emissão: valida grupos e itens', () => {
    const ok = { institutionId: 'i', prescricaoId: 'p', documentos: [{ grupo: 'simples', itens: [{ name: 'a' }] }] };
    assert.deepEqual(r.validateEmissionRequest(ok), []);
    assert.ok(r.validateEmissionRequest({ ...ok, documentos: [{ grupo: 'xyz', itens: [] }] }).length >= 2);
    assert.ok(r.validateEmissionRequest({}).length >= 3);
});
