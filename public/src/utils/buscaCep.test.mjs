// Rodar com: node --test public/src/utils/buscaCep.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buscarCep, URL_CEP, URL_CEP_RESERVA } from './buscaCep.js';

const memoria = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const brasil = { cep: '62170000', state: 'ce', city: 'Mucambo', neighborhood: ' Centro ', street: 'Rua A' };
const viacep = { logradouro: 'Rua B', bairro: 'Aldeota', localidade: 'Fortaleza', uf: 'CE', ibge: '2304400' };
const viacepMucambo = { logradouro: 'Rua A', bairro: 'Centro', localidade: 'Mucambo', uf: 'CE', ibge: '2309706' };
const fake = (mapa, chamadas = []) => async (u) => {
    chamadas.push(u);
    const h = Object.entries(mapa).find(([prefixo]) => u.startsWith(prefixo));
    if (!h || h[1] === 'erro') throw new Error('rede');
    if (h[1] === 'http') return { ok: false, json: async () => ({}) };
    return { ok: true, json: async () => h[1] };
};

test('BrasilAPI: devolve o endereço e envia só os 8 números do CEP', async () => {
    const chamadas = [];
    const r = await buscarCep('62170-000', { fetchFn: fake({ [URL_CEP]: brasil }, chamadas), armazenamento: memoria() });
    assert.deepEqual(r, { logradouro: 'Rua A', bairro: 'Centro', cidade: 'Mucambo', uf: 'CE', ibge: '' });   // ViaCEP fora: sem IBGE, mas o resto vale
    assert.ok(chamadas.every((u) => /62170000/.test(u) && !/\d{8}\D*\d/.test(u.replace(/62170000/, ''))));
});

test('cache: a segunda consulta do mesmo CEP não vai à internet; expira em 30 dias', async () => {
    const arm = memoria(); const chamadas = [];
    const f = fake({ [URL_CEP]: brasil }, chamadas);
    await buscarCep('62170000', { fetchFn: f, armazenamento: arm, agora: 1000 });
    const n = chamadas.length;
    await buscarCep('62170000', { fetchFn: f, armazenamento: arm, agora: 2000 });
    assert.equal(chamadas.length, n);
    await buscarCep('62170000', { fetchFn: f, armazenamento: arm, agora: 1000 + 31 * 24 * 3600 * 1000 });
    assert.ok(chamadas.length > n);
});

test('reserva: BrasilAPI fora do ar ou sem o CEP → ViaCEP', async () => {
    for (const falha of ['erro', 'http', { name: 'CepPromiseError' }]) {
        const chamadas = [];
        const r = await buscarCep('60115000', { fetchFn: fake({ [URL_CEP]: falha, [URL_CEP_RESERVA]: viacep }, chamadas), armazenamento: memoria() });
        assert.equal(r.cidade, 'Fortaleza');
        assert.equal(chamadas.length, 2);
    }
});

test('ViaCEP "erro": true e tudo fora do ar → null; CEP incompleto nem consulta', async () => {
    const arm = memoria();
    assert.equal(await buscarCep('60115000', { fetchFn: fake({ [URL_CEP]: 'erro', [URL_CEP_RESERVA]: { erro: true } }), armazenamento: arm }), null);
    assert.equal(await buscarCep('60115000', { fetchFn: fake({}), armazenamento: arm }), null);
    let chamou = false;
    assert.equal(await buscarCep('621', { fetchFn: async () => { chamou = true; }, armazenamento: arm }), null);
    assert.equal(chamou, false);
    assert.equal(arm.getItem('cepCache:v1'), null, 'falha não vai para o cache');
});

test('cache quebrado ou indisponível não atrapalha', async () => {
    const quebrado = { getItem: () => '{não é json', setItem: () => { throw new Error('cheio'); } };
    assert.equal((await buscarCep('62170000', { fetchFn: fake({ [URL_CEP]: brasil }), armazenamento: quebrado })).cidade, 'Mucambo');
});

test('código IBGE: vem do ViaCEP quando a BrasilAPI não o informa (mesma cidade); direto do ViaCEP na reserva', async () => {
    const r = await buscarCep('62170000', { fetchFn: fake({ [URL_CEP]: brasil, [URL_CEP_RESERVA]: viacepMucambo }), armazenamento: memoria() });
    assert.equal(r.ibge, '2309706'); assert.equal(r.logradouro, 'Rua A');   // o endereço continua o da BrasilAPI
    const outra = await buscarCep('62170000', { fetchFn: fake({ [URL_CEP]: brasil, [URL_CEP_RESERVA]: viacep }), armazenamento: memoria() });
    assert.equal(outra.ibge, '', 'cidade diferente: não aproveita o código');
    const reserva = await buscarCep('60115000', { fetchFn: fake({ [URL_CEP]: 'erro', [URL_CEP_RESERVA]: viacep }), armazenamento: memoria() });
    assert.equal(reserva.ibge, '2304400');
});
