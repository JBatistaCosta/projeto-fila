import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarDitado, comandoDeVoz } from './ditado.js';

test('números por extenso viram dígitos', () => {
    const n = normalizarDitado;
    assert.equal(n('hemoglobina dez vírgula oito'), 'hemoglobina 10,8');
    assert.equal(n('hematócrito trinta e dois'), 'hematócrito 32'.replace('ó', 'o'));
    assert.equal(n('leucócitos nove mil seiscentos e setenta'), 'leucocitos 9670');
    assert.equal(n('plaquetas duzentos e cinquenta mil'), 'plaquetas 250000');
    assert.equal(n('creatinina um vírgula vinte e cinco'), 'creatinina 1,25');
    assert.equal(n('tsh zero vírgula zero cinco'), 'tsh 0,05');
    assert.equal(n('pcr vinte e nove vírgula cinco miligramas por decilitro'), 'pcr 29,5 mg/dl');
    assert.equal(n('potássio quatro vírgula dois'), 'potassio 4,2');
    assert.equal(n('glicose cento e dez'), 'glicose 110');
    assert.equal(n('ferritina mil e duzentos'), 'ferritina 1200');
    assert.equal(n('hb dez vírgula oito ht trinta e dois'), 'hb 10,8 ht 32');
    assert.equal(n('sódio cento e quarenta e um'), 'sodio 141');
});

test('números separados não se juntam e texto sem número fica igual', () => {
    assert.equal(normalizarDitado('hb dez ht dez'), 'hb 10 ht 10');
    assert.equal(normalizarDitado('anti hiv não reagente'), 'anti hiv nao reagente');
    assert.equal(normalizarDitado(''), '');
    assert.equal(normalizarDitado('saturação noventa e oito por cento'), 'saturacao 98%');
});

test('comandos de voz', () => {
    assert.deepEqual(comandoDeVoz('hb dez aplicar'), { texto: 'hb dez', comando: 'aplicar' });
    assert.deepEqual(comandoDeVoz('aplicar'), { texto: '', comando: 'aplicar' });
    assert.deepEqual(comandoDeVoz('Limpar'), { texto: '', comando: 'limpar' });
    assert.deepEqual(comandoDeVoz('hb dez'), { texto: 'hb dez', comando: '' });
});
