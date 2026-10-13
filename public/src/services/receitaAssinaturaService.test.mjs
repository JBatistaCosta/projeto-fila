import test from 'node:test';
import assert from 'node:assert/strict';
import { callSigning, friendlyError, parseCloudReturn, callbackUriFor, markSigned, prescriberCpf } from './receitaAssinaturaService.js';
import { mergeDocumentos } from './receitaEmissionService.js';

test('callSigning: sucesso devolve os dados; erro vira mensagem em português sem lançar', async () => {
    const ok = await callSigning('x', { a: 1 }, {}, { call: async (n, p) => ({ n, p }) });
    assert.deepEqual(ok, { ok: true, data: { n: 'x', p: { a: 1 } } });
    const err = await callSigning('x', {}, {}, { call: async () => { const e = new Error('Certificado fora da cadeia confiável.'); e.code = 'functions/failed-precondition'; throw e; } });
    assert.equal(err.ok, false);
    assert.equal(err.message, 'Certificado fora da cadeia confiável.');
});

test('friendlyError: erro técnico não vaza; erro esperado do servidor passa', () => {
    assert.equal(friendlyError({ code: 'functions/internal', message: 'INTERNAL stack...' }), 'Não foi possível concluir a assinatura agora. Tente novamente.');
    assert.equal(friendlyError({ code: 'functions/permission-denied', message: 'Só o médico que emitiu o documento pode assiná-lo.' }), 'Só o médico que emitiu o documento pode assiná-lo.');
});

test('parseCloudReturn: exige sessao e code', () => {
    assert.deepEqual(parseCloudReturn('?sessao=S1&code=C1&x=2'), { sessao: 'S1', credentialId: 'C1' });
    assert.deepEqual(parseCloudReturn('?sessao=S1&psc=VIDAAS&code=C1&state=S1'), { sessao: 'S1', credentialId: 'C1', psc: 'VIDAAS' });
    assert.equal(parseCloudReturn('?sessao=S1'), null);
    assert.equal(parseCloudReturn(''), null);
});

test('callbackUriFor: origem com uma barra no fim', () => {
    assert.equal(callbackUriFor('https://sistema.regexmed.com.br'), 'https://sistema.regexmed.com.br/');
    assert.equal(callbackUriFor('https://sistema.regexmed.com.br/'), 'https://sistema.regexmed.com.br/');
});

test('markSigned e mergeDocumentos: reimprimir não apaga a marca de assinada', () => {
    const docs = markSigned([{ doc_id: 'a' }, { doc_id: 'b' }], 'a');
    assert.deepEqual(docs, [{ doc_id: 'a', assinado: true }, { doc_id: 'b' }]);
    const merged = mergeDocumentos(docs, [{ doc_id: 'a', grupo: 'simples' }]);
    assert.equal(merged.find(d => d.doc_id === 'a').assinado, true);
    assert.equal(merged.find(d => d.doc_id === 'b').assinado, undefined);
});

test('prescriberCpf: só dígitos; sem dados => vazio', () => {
    assert.equal(prescriberCpf({ getItem: () => JSON.stringify({ cpf: '123.456.789-09' }) }), '12345678909');
    assert.equal(prescriberCpf({ getItem: () => 'lixo' }), '');
    assert.equal(prescriberCpf(null), '');
});
