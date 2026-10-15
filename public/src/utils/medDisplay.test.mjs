// Rodar com: node --test public/src/utils/medDisplay.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { formatConcentration as fc, buildMedDisplay as build, medDisplayLines as lines, activeIngredientKeys as keys, findSharedIngredients as shared, normalizeKey } from './medDisplay.js';

test('formatConcentration: vírgula decimal, sem zeros à direita, espaço antes da unidade', () => {
    assert.equal(fc('3.0mg/g + 1.0mg/g'), '3 mg/g + 1 mg/g');
    assert.equal(fc('0.125mg/mL'), '0,125 mg/mL');
    assert.equal(fc('0.50 mg'), '0,5 mg');
    assert.equal(fc('2,5 mg'), '2,5 mg');
    assert.equal(fc('250mg/5mL'), '250 mg/5 mL');
    assert.equal(fc('500 mg'), '500 mg');
    assert.equal(fc('20 mg/mL'), '20 mg/mL');
    assert.equal(fc('3.5 g'), '3,5 g');
    assert.equal(fc('0.05%'), '0,05%');
    assert.equal(fc('5%'), '5%');
    assert.equal(fc('500mg+125mg'), '500 mg + 125 mg');
    assert.equal(fc(''), '');
    assert.equal(fc(null), '');
});

test('formatConcentration: milhar não vira decimal', () => {
    assert.equal(fc('1.000.000 UI'), '1.000.000 UI');
    assert.equal(fc('10.000 UI'), '10.000 UI');
    assert.equal(fc('1.000 UI'), '1.000 UI');
    assert.equal(fc('1.000,5 mg'), '1.000,5 mg');
});

const TOBRADEX = { name: 'Tobramicina; Dexametasona', trade_name: 'Tobradex', concentration: '3.0mg/g + 1.0mg/g', form: 'Pomada', presentation: 'Pomada Oftálmica, Bisnaga 3,5 g',
    substances_detailed: [{ name: 'Tobramicina', dosage: '3.0mg/g' }, { name: 'Dexametasona', dosage: '1.0mg/g' }] };

test('marca + concentração, apresentação e substâncias (caso Tobradex)', () => {
    const d = build(TOBRADEX);
    assert.equal(d.brand, 'Tobradex');
    assert.deepEqual(lines(d), {
        title: 'Tobradex',
        presentation: 'Pomada Oftálmica, Bisnaga 3,5 g',
        substances: 'Tobramicina 3 mg/g + Dexametasona 1 mg/g',
    });
});

test('genérico: título é a substância com a concentração; sem linha de substâncias', () => {
    const d = build({ name: 'Dipirona Sódica', concentration: '500mg', form: 'Comprimido', unit_volume: '10 un' });
    assert.equal(d.brand, null);
    assert.deepEqual(lines(d), { title: 'Dipirona Sódica 500 mg', presentation: 'Comprimido, 10 un', substances: '' });
});

test('nome comercial igual ao genérico não vira marca', () => {
    assert.equal(build({ name: 'Dipirona', trade_name: 'DIPIRONA', concentration: '500 mg' }).brand, null);
});

test('genérico composto usa cada substância com a sua concentração', () => {
    const d = build({ name: 'Amoxicilina + Clavulanato', concentration: '500mg + 125mg', form: 'Comprimido',
        substances_detailed: [{ name: 'Amoxicilina', dosage: '500mg' }, { name: 'Clavulanato de Potássio', dosage: '125mg' }] });
    assert.equal(lines(d).title, 'Amoxicilina 500 mg + Clavulanato de Potássio 125 mg');
});

test('catálogo local: marca, ingredientes e apresentação', () => {
    const d = build({ name: 'Amoxicilina', brandName: 'Amoxil', concentration: '500 mg', presentation: 'Cápsula', ingredients: [{ name: 'Amoxicilina', conc: '500', unit: 'mg' }] });
    assert.deepEqual(lines(d), { title: 'Amoxil', presentation: 'Cápsula', substances: 'Amoxicilina 500 mg' });
});

test('uma substância sem concentração própria herda a do produto', () => {
    const d = build({ name: 'Ibuprofeno', trade_name: 'Alivium', concentration: '50 mg/mL', form: 'Suspensão Oral' });
    assert.equal(lines(d).substances, 'Ibuprofeno 50 mg/mL');
});

test('sem display (digitado à mão ou item antigo): usa o nome salvo', () => {
    assert.deepEqual(lines(null, 'Dipirona 500 mg Comprimido'), { title: 'Dipirona 500 mg Comprimido', presentation: '', substances: '' });
    assert.equal(build(null), null);
    assert.equal(build({}), null);
});

test('princípio ativo repetido: acha itens com a mesma substância mesmo com nome comercial diferente', () => {
    const a = build({ name: 'Ibuprofeno', trade_name: 'Alivium', concentration: '50 mg/mL' });
    const b = build({ name: 'Ibuprofeno', trade_name: 'Advil', concentration: '600 mg' });
    const c = build({ name: 'Paracetamol', concentration: '750 mg' });
    const items = [{ name: 'Alivium', display: a }, { isObs: true, name: 'obs' }, { name: 'Paracetamol 750 mg', display: c }, { name: 'Dipirona' }];
    assert.deepEqual(shared(b, items), [{ index: 0, name: 'Alivium', shared: ['ibuprofeno'] }]);
    assert.deepEqual(shared(c, items), [{ index: 2, name: 'Paracetamol 750 mg', shared: ['paracetamol'] }]);
    assert.deepEqual(shared(build({ name: 'Dipirona', concentration: '500 mg' }), items), []);
    assert.deepEqual(keys(build(TOBRADEX)), ['tobramicina', 'dexametasona']);
    assert.equal(normalizeKey('  Ácido  Acetilsalicílico '), 'acido acetilsalicilico');
});

test('marca sem substâncias com concentração: a concentração fica no título', () => {
    const d = build({ name: 'Ibuprofeno', trade_name: 'Alivium', concentration: '50 mg/mL', substances_detailed: [{ name: 'Ibuprofeno', dosage: null }, { name: 'Cafeína', dosage: '30 mg' }] });
    const l = lines(d);
    assert.equal(l.title, 'Alivium 50 mg/mL');
    assert.equal(l.substances, 'Ibuprofeno + Cafeína 30 mg');
    assert.equal(lines({ brand: 'Marca', generic: 'X', concentration: '5 mg', presentation: '', substances: [] }).title, 'Marca 5 mg');
});

test('apresentação bruta da CMED sai legível (receitas antigas também)', () => {
    const d = { brand: 'Desalex', generic: 'Desloratadina', concentration: '0,5 mg/mL', presentation: '0,5 Mg/ml Xpe CT FR Vd Amb X 60 mL + Ser Dos',
        substances: [{ name: 'Desloratadina', dosage: '0,5 mg/mL' }] };
    const l = lines(d);
    assert.equal(l.presentation, 'Xarope, frasco de vidro âmbar de 60 mL, com seringa dosadora');
    assert.equal(l.title, 'Desalex');
    assert.equal(l.substances, 'Desloratadina 0,5 mg/mL');
});

test('medDisplayLines: packaging false tira a quantidade por embalagem; a concentração fica junto da substância', () => {
    const d = build({ name: 'Cloridrato De Trazodona', trade_name: 'Donaren', concentration: '50 mg', presentation: '50 mg Com Rev CT BL AL Plas Opc X 60', substances_detailed: [{ name: 'Cloridrato De Trazodona', dosage: '50 mg' }] });
    const tela = lines(d, 'Donaren');
    assert.match(tela.presentation, /cartela com 60/);                      // tela: completo
    const receita = lines(d, 'Donaren', { packaging: false });
    assert.equal(receita.title, 'Donaren');
    assert.equal(receita.presentation, 'Comprimido revestido');            // receita: só a forma
    assert.equal(receita.substances, 'Cloridrato de Trazodona 50 mg');     // concentração junto da substância
});

test('medDisplayLines: sem nome comercial a concentração também fica junto da substância (título)', () => {
    const d = build({ name: 'Dipirona Sódica', concentration: '500 mg', presentation: '500 mg Com CT BL AL X 20' });
    const l = lines(d, 'Dipirona', { packaging: false });
    assert.equal(l.title, 'Dipirona Sódica 500 mg');
    assert.equal(l.presentation, 'Comprimido');
});

test('medDisplayLines (receita): concentrationInTitle põe a concentração junto do nome comercial, sem repetir na substância', () => {
    const d = build({ name: 'Cloridrato De Trazodona', trade_name: 'Donaren', concentration: '50 mg', presentation: '50 mg Com Rev CT BL AL Plas Opc X 60', substances_detailed: [{ name: 'Cloridrato De Trazodona', dosage: '50 mg' }] });
    const l = lines(d, 'Donaren', { packaging: false, concentrationInTitle: true });
    assert.equal(l.title, 'Donaren 50 mg');
    assert.equal(l.presentation, 'Comprimido revestido');
    assert.equal(l.substances, 'Cloridrato de Trazodona');
    // sem a opção, o comportamento da tela não muda
    const tela = lines(d, 'Donaren');
    assert.equal(tela.title, 'Donaren');
    assert.equal(tela.substances, 'Cloridrato de Trazodona 50 mg');
});

test('medDisplayLines (receita): líquido mantém a concentração do produto no título; sem concentração, só a marca', () => {
    const liq = build({ name: 'Amoxicilina', trade_name: 'Amoxil', concentration: '250 mg/5 mL', presentation: '250 mg/5 ml Pó Susp Oral CT FR Vd Amb X 150 ml', substances_detailed: [{ name: 'Amoxicilina', dosage: '250 mg/5 mL' }] });
    assert.equal(lines(liq, 'Amoxil', { concentrationInTitle: true }).title, 'Amoxil 250 mg/5 mL');
    const sem = build({ name: 'Vitamina X', trade_name: 'Vitax', presentation: 'Cap Mole' });
    const l = lines(sem, 'Vitax', { concentrationInTitle: true });
    assert.equal(l.title, 'Vitax');
    assert.equal(l.substances, 'Vitamina X');
});

test('medDisplayLines (receita): associação mantém a dose de cada substância (a concentração não vai no título)', () => {
    const d = build({ name: 'Dipirona + Orfenadrina', trade_name: 'Dorflex', concentration: '300 mg + 35 mg', presentation: 'Com', substances_detailed: [{ name: 'Dipirona', dosage: '300 mg' }, { name: 'Orfenadrina', dosage: '35 mg' }] });
    const l = lines(d, 'Dorflex', { packaging: false, concentrationInTitle: true });
    assert.equal(l.title, 'Dorflex');
    assert.equal(l.substances, 'Dipirona 300 mg + Orfenadrina 35 mg');
});

test('medDisplayLines (receita): sem nome comercial continua "Substância concentração" no título', () => {
    const d = build({ name: 'Dipirona Sódica', concentration: '500 mg', presentation: '500 mg Com CT BL AL X 20' });
    const l = lines(d, 'Dipirona', { packaging: false, concentrationInTitle: true });
    assert.equal(l.title, 'Dipirona Sódica 500 mg');
    assert.equal(l.substances, '');
});
