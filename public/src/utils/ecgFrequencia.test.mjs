import test from 'node:test';
import assert from 'node:assert/strict';
import { fcPorRRmm, fcPorRRms, fcPorContagem, resultadosFrequencia } from './ecgFrequencia.js';
import { htmlResultadoFc } from '../ui/LaudoUsView.js';

test('RR em mm: 25 mm/s e 50 mm/s', () => {
    assert.equal(fcPorRRmm('20', '25'), 75);
    assert.equal(fcPorRRmm('25', '25'), 60);
    assert.equal(fcPorRRmm('50', '50'), 60);
    assert.equal(fcPorRRmm('18,5', '25'), 81);
    assert.equal(fcPorRRmm('', '25'), null);
    assert.equal(fcPorRRmm('0', '25'), null);
});
test('RR em ms', () => { assert.equal(fcPorRRms('800'), 75); assert.equal(fcPorRRms('abc'), null); });
test('contagem na tira: 150 mm a 25 mm/s = 6 s (x10); tira de 300 mm = 12 s', () => {
    assert.equal(fcPorContagem('9', '150', '25'), 90);
    assert.equal(fcPorContagem('9', '', '25'), null);
    assert.equal(fcPorContagem('18', '300', '25'), 90);
    assert.equal(fcPorContagem('9', '300', '50'), 90);
});
test('resultados e tela', () => {
    const r = resultadosFrequencia({ rrMm: '20', rrMs: '', n: '7', tiraMm: '', vel: '25' });
    assert.deepEqual(r.map((x) => [x.id, x.bpm]), [['rrmm', 75], ['cont', 70]]);
    assert.match(htmlResultadoFc({ rrMm: '20', vel: '25' }), /data-fc-usar="75"/);
    assert.match(htmlResultadoFc({}), /Preencha/);
});

import { normalizarEcg, trocarUnidade } from './ecgCriterios.js';
test('entradas das ajudas persistem no estado do ECG e sobrevivem à troca de unidade', () => {
    const e = normalizarEcg({ aux: { eixo: { di: '4', avf: '-10' }, fc: { rrmm: '20', rrms: 'abc', n: '', tira: '150' } } });
    assert.deepEqual(e.aux, { eixo: { di: '4', avf: '-10' }, fc: { rrmm: '20', tira: '150' } });
    assert.deepEqual(trocarUnidade(e, false).aux, e.aux);
    assert.deepEqual(normalizarEcg({}).aux, { eixo: {}, fc: {} });
});
