// Rodar com: node --test public/src/utils/completarIbge.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pacientesSemIbge, buscarIbgeEmLote, comIbge } from './completarIbge.js';

const p = (id, det, extra = {}) => ({ id, name: id, enderecoDet: det, ...extra });
const lista = [
    p('a', { cep: '62170000', cidade: 'Mucambo' }),
    p('b', { cep: '62170-000', cidade: '' }),                 // mesmo CEP do "a"
    p('c', { cep: '62170000', ibge: '2309706' }),             // já tem
    p('d', { cep: '6217' }),                                  // CEP incompleto
    p('e', {}),                                               // sem endereço em campos
    p('f', { cep: '60115000', cidade: 'Sobral' }),            // cidade diferente da do CEP
    p('g', { cep: '99999999' }, { arquivado: true }),         // CEP que não existe
];

test('só entram cadastros com CEP de 8 números e sem IBGE', () => {
    assert.deepEqual(pacientesSemIbge(lista).map((x) => x.id), ['a', 'b', 'f', 'g']);
    assert.deepEqual(pacientesSemIbge(lista, { arquivados: false }).map((x) => x.id), ['a', 'b', 'f']);
});

test('uma consulta por CEP; separa achados, divergentes e sem resultado', async () => {
    const chamadas = [];
    const buscar = async (cep) => { chamadas.push(cep); return cep === '62170000' ? { cidade: 'Mucambo', ibge: '2309706' } : cep === '60115000' ? { cidade: 'Fortaleza', ibge: '2304400' } : null; };
    const r = await buscarIbgeEmLote(pacientesSemIbge(lista), { buscar, pausaMs: 0 });
    assert.deepEqual(chamadas, ['62170000', '60115000', '99999999']);
    assert.deepEqual(r.achados.map((x) => x.paciente.id), ['a', 'b', 'f']);
    assert.equal(r.achados[2].cidadeAntes, 'Sobral'); assert.equal(r.achados[2].cidade, 'Fortaleza');
    assert.deepEqual(r.divergentes.map((x) => x.id), ['f']);
    assert.deepEqual(r.semResultado.map((x) => x.id), ['g']);
});

test('parar interrompe e o progresso é informado', async () => {
    const prog = [];
    let n = 0;
    await buscarIbgeEmLote(pacientesSemIbge(lista), { buscar: async () => null, pausaMs: 0, aoProgresso: (f, t) => prog.push([f, t]), parar: () => n++ >= 1 });
    assert.deepEqual(prog, [[1, 3]]);
});

test('comIbge grava o código e a cidade/UF do CEP; o resto do endereço fica', () => {
    const r = comIbge(p('b', { cep: '62170000', bairro: 'Centro' }), { ibge: '2309706', cidade: 'Mucambo', uf: 'CE' });
    assert.equal(r.enderecoDet.ibge, '2309706'); assert.equal(r.enderecoDet.cidade, 'Mucambo'); assert.equal(r.enderecoDet.uf, 'CE'); assert.equal(r.enderecoDet.bairro, 'Centro');
    assert.equal(comIbge(p('a', { cep: '62170000', cidade: 'Sobral', uf: 'CE' }), { ibge: '2304400', cidade: 'Fortaleza', uf: 'CE' }).enderecoDet.cidade, 'Fortaleza');
    assert.equal(comIbge(p('a', { cep: '62170000', cidade: 'Mucambo' }), { ibge: '1' }).enderecoDet.cidade, 'Mucambo');
});
