// Rodar com: node --test public/src/utils/prescUnits.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { inferPrescUnit as inf, composeTotalString as comp, parseTotalString as parse } from './prescUnits.js';

test('recipiente mais interno define a unidade (CMED: invólucro → interior)', () => {
    assert.equal(inf(['Caixa', 'Blister'], 'Comprimido'), 'comprimido');
    assert.equal(inf(['Caixa', 'Blister'], 'Cápsula dura'), 'cápsula');
    assert.equal(inf(['Caixa', 'Ampola'], 'Solução injetável'), 'ampola');
    assert.equal(inf(['Caixa', 'Frasco-ampola'], 'Pó liofilizado'), 'frasco-ampola');
    assert.equal(inf(['Caixa', 'Frasco'], 'Xarope'), 'frasco');
    assert.equal(inf(['Caixa', 'Bisnaga'], 'Pomada'), 'bisnaga');
    assert.equal(inf(['Caixa', 'Seringa'], 'Solução injetável'), 'seringa');
});

test('aceita siglas, texto com "|" e ignora invólucros desconhecidos', () => {
    assert.equal(inf('CT|BL|AL', 'Comprimido'), 'comprimido');
    assert.equal(inf(['CT', 'AMP'], ''), 'ampola');
    assert.equal(inf(['CT', 'FA'], ''), 'frasco-ampola');
    assert.equal(inf('Caixa|Frasco|PLAS', 'Solução oral'), 'frasco');
});

test('só caixa/invólucro: embalagem', () => {
    assert.equal(inf(['Caixa'], 'Comprimido'), 'embalagem');
    assert.equal(inf('CT', 'Solução'), 'embalagem');
    assert.equal(inf(['Caixa', 'Bolsa'], 'Solução'), 'embalagem');
});

test('sem embalagem informada: usa a forma farmacêutica', () => {
    assert.equal(inf('', 'Comprimido revestido'), 'comprimido');
    assert.equal(inf([], 'Drágea'), 'comprimido');
    assert.equal(inf('', 'Solução injetável'), 'ampola');
    assert.equal(inf('', 'Suspensão oral'), 'frasco');
    assert.equal(inf('', 'Creme'), 'bisnaga');
    assert.equal(inf('', 'Supositório'), 'supositório');
    assert.equal(inf('', ''), 'embalagem');
});

test('siglas curtas não casam por substring', () => {
    // "fa" dentro de "gelatinosa", "bl" dentro de "sublingual", "ct" em palavras
    assert.equal(inf(['Caixa', 'gelatinosa'], ''), 'embalagem');
    assert.equal(inf(['Caixa', 'Sublingual'], ''), 'embalagem');
});

test('compor e ler o total continuam funcionando', () => {
    assert.equal(comp('2', 'comprimido'), '2 comprimidos');
    assert.equal(comp('1', 'embalagem'), '1 embalagem');
    assert.equal(comp('30', 'mL'), '30 mL');
    assert.deepEqual(parse('2 comprimidos'), { qty: '2', unit: 'comprimido' });
    assert.deepEqual(parse('3 frascos-ampola'), { qty: '3', unit: 'frasco-ampola' });
    assert.deepEqual(parse('10'), { qty: '10', unit: '' });
});
