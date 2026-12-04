import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlImpressao } from './impressaoCalculadora.js';
import { calculadoraPorId } from '../data/calculadoras/index.js';
import { calcular } from './calculadoras.js';

test('cartão de emergência: A5 em uma coluna e A4 em duas, com títulos de grupo e aviso', () => {
    const c = calculadoraPorId('emerg-cartao');
    const r = calcular(c, { publico: 'crianca', idade: '4' });
    const a5 = htmlImpressao(c, r, { formato: 'a5' }), a4 = htmlImpressao(c, r, { formato: 'a4', data: '04/12/2026' });
    assert.match(a5, /size: A5 portrait/); assert.match(a5, /column-count: 1/);
    assert.match(a4, /size: A4 portrait/); assert.match(a4, /column-count: 2/); assert.match(a4, /Emitido em 04\/12\/2026/);
    assert.match(a5, /<h2>Grupo: parada cardiorrespiratória<\/h2>/);
    assert.match(a5, /Adrenalina IM/); assert.match(a5, /a conferir/i);
});
test('escapa HTML do texto', () => {
    const html = htmlImpressao({ nome: '<x>', fontes: [], versao: '1', atualizadoEm: '' }, { extras: [{ rotulo: 'a', texto: '<b>' }] });
    assert.ok(!html.includes('<x>')); assert.match(html, /&lt;b&gt;/);
});
