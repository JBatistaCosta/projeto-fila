import test from 'node:test';
import assert from 'node:assert/strict';
import { humanizePresentation as h } from './presentationText.js';

test('xarope com seringa dosadora (Desalex)', () => {
    assert.equal(h('0,5 Mg/ml Xpe CT FR Vd Amb X 60 mL + Ser Dos'), 'Xarope, frasco de vidro âmbar de 60 mL, com seringa dosadora');
});
test('comprimido revestido em cartela', () => {
    assert.equal(h('500 mg Com Rev Ct Bl Al Plas Inc X 20'), 'Comprimido revestido, cartela com 20');
});
test('pomada oftálmica em bisnaga', () => {
    assert.equal(h('3,0 mg/g + 1,0 mg/g Pom Oft Ct Bg Al X 3,5 g'), 'Pomada oftálmica, bisnaga de alumínio de 3,5 g');
});
test('ampola injetável', () => {
    assert.equal(h('10 mg/mL Sol Inj Ct 5 Amp Vd Amb X 2 mL'), 'Solução injetável, ampola de vidro âmbar de 2 mL');
});
test('texto já legível ou desconhecido fica como veio', () => {
    assert.equal(h('Pomada Oftálmica, Bisnaga 3,5 g'), 'Pomada Oftálmica, Bisnaga 3,5 g');
    assert.equal(h('Frasco   120 mL'), 'Frasco 120 mL');
});
test('vazio', () => { assert.equal(h(''), ''); assert.equal(h(null), ''); });
test('não mostra códigos da CMED', () => {
    assert.doesNotMatch(h('0,5 Mg/ml Xpe CT FR Vd Amb X 60 mL + Ser Dos'), /\b(Xpe|CT|FR|Vd|Amb|Ser|Dos)\b/);
});

test('packaging: false devolve só a forma (receita impressa), sem recipiente nem quantidade por embalagem', () => {
    assert.equal(h('500 mg Com Rev Ct Bl Al Plas Inc X 20', { packaging: false }), 'Comprimido revestido');
    assert.equal(h('0,5 Mg/ml Xpe CT FR Vd Amb X 60 mL + Ser Dos', { packaging: false }), h('0,5 Mg/ml Xpe CT FR Vd Amb X 60 mL + Ser Dos').split(',')[0]);
    assert.ok(!/cartela|frasco|seringa|\d/.test(h('50 mg Com Rev CT BL AL Plas Opc X 60', { packaging: false })));
    // o padrão continua completo (tela e cartão de seleção)
    assert.equal(h('500 mg Com Rev Ct Bl Al Plas Inc X 20'), 'Comprimido revestido, cartela com 20');
    assert.equal(h('', { packaging: false }), '');
});
