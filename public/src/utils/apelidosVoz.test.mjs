import test from 'node:test';
import assert from 'node:assert/strict';
import { validarApelidos, aplicarApelidos, MAX_APELIDOS } from './apelidosVoz.js';
import { normalizarDitado, gramaticaDitado } from './ditado.js';

test('valida: sem acento, sem repetição, sem vazio', () => {
    const l = validarApelidos([{ fala: 'Função Renal', escrito: 'ureia creatinina' }, { fala: 'funcao renal', escrito: 'x' }, { fala: '', escrito: 'a' }, { fala: 'a', escrito: '' }, null]);
    assert.deepEqual(l, [{ fala: 'funcao renal', escrito: 'ureia creatinina', exibir: 'função renal' }]);
    assert.equal(validarApelidos(Array.from({ length: 300 }, (_, i) => ({ fala: `f${i}`, escrito: 'x' }))).length, MAX_APELIDOS);
    assert.deepEqual(validarApelidos('lixo'), []);
});

test('aplica: frase mais longa primeiro e palavra inteira', () => {
    const l = validarApelidos([{ fala: 'tireoide', escrito: 'tsh t4 livre' }, { fala: 'funcao renal', escrito: 'ureia creatinina' }, { fala: 'renal', escrito: 'rim' }]);
    assert.equal(aplicarApelidos('tireoide e funcao renal', l), 'tsh t4 livre e ureia creatinina');
    assert.equal(aplicarApelidos('renais renal', l), 'renais rim');
});

test('ditado usa os apelidos e a gramática inclui as palavras faladas', () => {
    const l = validarApelidos([{ fala: 'a gata', escrito: 'hb' }, { fala: 'função renal', escrito: 'ureia creatinina' }]);
    assert.equal(normalizarDitado('a gata treze vírgula dois', l), 'hb 13,2');
    assert.equal(normalizarDitado('função renal', l), 'ureia creatinina');
    const g = JSON.parse(gramaticaDitado(l))[0];
    assert.ok(g.includes('gata') && g.includes('função'));
});
