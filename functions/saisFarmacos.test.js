'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { mEqPorGramaBase, SAIS, chaveDoNome, doseEmGramas, calcularSaisFarmaco } = require('./saisFarmacos');

const inj = (nomes, conc, vol = null, pres = '1 G Po Liof Sol Inj IV Cx 50 FA Vd Trans') => ({
    presentation: pres, substances_detailed: nomes.map((name) => ({ name })), concentration_list: conc, unit_volume: vol,
});

test('ceftriaxona: 3,61 mEq de Na por grama de base (bula: 3,6)', () => {
    assert.strictEqual(mEqPorGramaBase(SAIS.ceftriaxona), 3.61);
    const r = calcularSaisFarmaco(inj(['Ceftriaxona Sódica'], ['1g']));
    assert.deepStrictEqual(r.total, { Na: 3.61 });
    assert.strictEqual(calcularSaisFarmaco(inj(['Ceftriaxona Sódica'], ['2g'])).total.Na, 7.21);
});

test('nome do catálogo com o sal grudado ou grafia errada de hidratação', () => {
    assert.strictEqual(chaveDoNome('Ceftriaxona Dissódica Hemieptaidratada'), 'ceftriaxona');
    assert.strictEqual(chaveDoNome('Benzilpenicilina Potássica'), 'benzilpenicilina');
    assert.strictEqual(chaveDoNome('Clavulanato De Potássio'), 'clavulanato');
    assert.strictEqual(chaveDoNome('Ácido Clavulânico'), 'clavulanato');
    assert.strictEqual(chaveDoNome('Benzilpenicilina Benzatina'), null);
    assert.strictEqual(chaveDoNome('Ampicilina Trihidratada Pó'), null);
});

test('só injetáveis: comprimido não calcula', () => {
    assert.strictEqual(calcularSaisFarmaco(inj(['Pantoprazol Sódico'], ['40mg'], null, '40 Mg Com Rev Ct Bl Al Plas Trans X 28')), null);
    assert.ok(calcularSaisFarmaco(inj(['Pantoprazol Sódico'], ['40mg'], null, '40 Mg Po Liof Sol Inj IV Cx 1 FA Vd Trans')));
});

test('dose por mL usa o volume; UI e unidade desconhecida ficam em branco', () => {
    assert.strictEqual(doseEmGramas('50mg/mL', 10), 0.5);
    assert.strictEqual(doseEmGramas('1000mcg', null), 0.001);
    assert.strictEqual(doseEmGramas('5000000UI', null), null);
    assert.strictEqual(calcularSaisFarmaco(inj(['Benzilpenicilina Potássica'], ['5000000UI'])), null);
});

test('associação com ordem trocada: o antibiótico fica com a maior dose', () => {
    const certa = calcularSaisFarmaco(inj(['Piperacilina Sódica', 'Tazobactam Sódico'], ['4g', '0.5g']));
    const trocada = calcularSaisFarmaco(inj(['Piperacilina Sódica', 'Tazobactam Sódico'], ['0.5g', '4g']));
    assert.deepStrictEqual(certa.itens.map((i) => [i.nome, i.dose_g]), [['Piperacilina', 4], ['Tazobactam', 0.5]]);
    assert.deepStrictEqual(trocada, certa);
    assert.strictEqual(certa.total.Na, 9.39);
});

test('amoxicilina + clavulanato soma Na e K separados', () => {
    const r = calcularSaisFarmaco(inj(['Amoxicilina Sódica', 'Clavulanato De Potássio'], ['1g', '0.2g']));
    assert.strictEqual(r.total.Na, 2.74);
    assert.strictEqual(r.total.K, 1);
});

test('associação desconhecida, doses iguais ou nomes repetidos: em branco', () => {
    assert.strictEqual(calcularSaisFarmaco(inj(['Cefazolina Sódica', 'Ceftriaxona Sódica'], ['1g', '0.5g'])), null);
    assert.strictEqual(calcularSaisFarmaco(inj(['Ampicilina Sódica', 'Sulbactam Sódico'], ['1g', '1g'])), null);
});
