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

test('packaging: false (receita): só a forma; em líquidos e semissólidos, também o volume/peso do conteúdo', () => {
    // sólidos: só a forma, sem cartela nem quantidade
    assert.equal(h('500 mg Com Rev Ct Bl Al Plas Inc X 20', { packaging: false }), 'Comprimido revestido');
    assert.equal(h('10 mg Cap Dura CT BL AL Plas Opc X 30', { packaging: false }), 'Cápsula dura');
    assert.ok(!/cartela|\d/.test(h('50 mg Com Rev CT BL AL Plas Opc X 60', { packaging: false })));
    // líquidos e semissólidos: forma + volume/peso, sem recipiente nem acessórios
    assert.equal(h('0,5 Mg/ml Xpe CT FR Vd Amb X 60 mL + Ser Dos', { packaging: false }), 'Xarope, 60 mL');
    assert.equal(h('50 Mg/g Crem Derm CT Bg AL X 10 g', { packaging: false }), 'Creme cutânea, 10 g');
    assert.equal(h('3 Mg/g + 1 Mg/g Pom Oft CT Bg Al X 3,5 g', { packaging: false }), 'Pomada oftálmica, 3,5 g');
    assert.ok(!/frasco|bisnaga|seringa|vidro/.test(h('0,5 Mg/ml Xpe CT FR Vd Amb X 60 mL + Ser Dos', { packaging: false })));
    // o padrão continua completo
    assert.equal(h('500 mg Com Rev Ct Bl Al Plas Inc X 20'), 'Comprimido revestido, cartela com 20');
    assert.equal(h('', { packaging: false }), '');
});
