import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEmissionPayload, attachCodes, emitirDocumentos, qrDataUrl } from './receitaEmissionService.js';

const docs = [
    { id: 'notifB', key: 'notifB', items: [{ name: 'Diazepam', total: '30 comprimidos', cid: 'F41' }, { name: 'obs', isObs: true }] },
    { id: 'simples', key: 'simples', items: [{ name: 'Dipirona', total: '1 caixa' }] },
];

test('payload: só nome e total dos medicamentos (sem observações nem CID)', () => {
    const p = buildEmissionPayload({ institutionId: 'i1', prescricaoId: 'rx1', documents: docs, patient: { name: 'Maria  Silva', cpf: '123' }, emitente: { nome: 'Dr X', numero: '1' } });
    assert.equal(p.documentos.length, 2);
    assert.deepEqual(p.documentos[0], { ref: 'notifB', grupo: 'notifB', itens: [{ name: 'Diazepam', total: '30 comprimidos' }] });
    assert.equal(p.paciente.nome, 'Maria Silva');
    assert.equal(JSON.stringify(p).includes('F41'), false);
});
test('attachCodes: casa por grupo; sem código vira verification = null', () => {
    const codes = [{ ref: 'simples', grupo: 'simples', url: 'https://x/v/a', codigoCurto: 'AAAA-BBBB-CCCC', hash8: 'abcd1234', validoAte: '2027-01-01T00:00:00Z' }];
    const out = attachCodes(docs, codes, ['qr0', 'qr1']);
    assert.equal(out[0].verification, null);
    assert.equal(out[1].verification.codigoCurto, 'AAAA-BBBB-CCCC');
    assert.equal(out[1].verification.qr, 'qr1');
    assert.deepEqual(out[1].verification.assinatura, { digital: false });   // sem o campo: nunca vira "assinada"
    assert.ok(attachCodes(docs, null).every(d => d.verification === null));
});
test('offline: não lança e avisa', async () => {
    const orig = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
    const r = await emitirDocumentos({});
    assert.deepEqual(r, { ok: false, offline: true });
    if (orig) Object.defineProperty(globalThis, 'navigator', orig); else delete globalThis.navigator;
});
test('qrDataUrl sem biblioteca devolve vazio', async () => {
    assert.equal(await qrDataUrl('https://x'), '');
});
