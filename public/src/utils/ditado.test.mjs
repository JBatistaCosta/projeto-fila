import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarDitado, comandoDeVoz, mesclarFala, gramaticaDitado } from './ditado.js';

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

test('siglas faladas letra a letra', () => {
    assert.equal(normalizarDitado('tê ésse agá dois vírgula um'), 'tsh 2,1');
    assert.equal(normalizarDitado('pê cê erre vinte e nove'), 'pcr 29');
    assert.equal(normalizarDitado('tê quatro livre um vírgula quatro'), 't4 livre 1,4');
    assert.equal(normalizarDitado('hb e ht'), 'hb e ht');   // "e" sozinho continua "e"
    assert.equal(normalizarDitado('dê dois'), 'de 2');      // uma letra só não vira sigla
});

test('mescla: vocabulário de exames + português livre, pela confiança', () => {
    const P = (txt) => txt.split(' ').map((x) => { const [w, c] = x.split('='); return { w, c: Number(c) }; });
    // G só ouviu "traços" (confiança baixa) onde havia fala livre: entra o texto livre
    assert.equal(mesclarFala(P('traços=0.18 hemoglobina=1 onze=1'), P('o=1 paciente=1 refere=0.83 a=0.5 dor=1 torácica=1 hemoglobina=0.86 use=0.4')), 'o paciente refere a dor torácica hemoglobina onze');
    // F entendeu mal um termo técnico ("eu considero os" no lugar de "leucócitos"): vale G
    assert.equal(mesclarFala(P('leucócitos=1 nove=1 mil=1'), P('eu=0.57 considero=0.26 os=0.41 nove=1 mil=1')), 'leucócitos nove mil');
    assert.equal(mesclarFala(P('creatinina=1 um=1 vírgula=1 vinte=1 cinco=1'), P('creatinina=1 um=1 veículo=0.5 a=0.5 vinte=1 e=1 cinco=1')), 'creatinina um vírgula vinte cinco');
    assert.equal(mesclarFala('', 'texto livre'), 'texto livre');
    assert.equal(mesclarFala('hb dez', ''), 'hb dez');
    assert.equal(mesclarFala('hemoglobina dez', 'hemoglobina dez'), 'hemoglobina dez');
});

test('gramática é JSON com o vocabulário e [unk]', () => {
    const g = JSON.parse(gramaticaDitado());
    assert.ok(g.includes('[unk]') && g[0].includes('hemoglobina') && g[0].includes('vírgula') && g[0].includes('creatinina'));
});
