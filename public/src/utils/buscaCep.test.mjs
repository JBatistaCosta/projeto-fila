// Rodar com: node --test public/src/utils/buscaCep.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buscarCep, URL_CEP } from './buscaCep.js';

const resp = (corpo, ok = true) => async () => ({ ok, json: async () => corpo });

test('devolve rua, bairro, cidade e UF e envia só os 8 números do CEP', async () => {
    let url = '';
    const f = async (u) => { url = u; return { ok: true, json: async () => ({ cep: '62170000', state: 'ce', city: 'Mucambo', neighborhood: ' Centro ', street: 'Rua A' }) }; };
    assert.deepEqual(await buscarCep('62170-000', { fetchFn: f }), { logradouro: 'Rua A', bairro: 'Centro', cidade: 'Mucambo', uf: 'CE' });
    assert.equal(url, URL_CEP + '62170000');
});
test('CEP incompleto não consulta; erro, não achou ou rede fora devolvem null', async () => {
    let chamou = false;
    assert.equal(await buscarCep('621', { fetchFn: async () => { chamou = true; } }), null);
    assert.equal(chamou, false);
    assert.equal(await buscarCep('62170000', { fetchFn: resp({}, false) }), null);
    assert.equal(await buscarCep('62170000', { fetchFn: async () => { throw new Error('rede'); } }), null);
    assert.equal(await buscarCep('62170000', { fetchFn: resp({ name: 'CepPromiseError' }) }), null);
});
