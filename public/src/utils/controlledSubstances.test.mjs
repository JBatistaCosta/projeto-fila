// Rodar com: node --test public/src/utils/controlledSubstances.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { listaDaSubstancia, findControlledList, FONTE_PORTARIA_344 } from './controlledSubstances.js';
import { PORTARIA_344 } from '../data/portaria344.js';

test('dados: listas A1..C5 do Anexo I (RDC 999/2025), sem lista C4 (revogada) nem D/E/F', () => {
    assert.deepEqual(Object.keys(PORTARIA_344.listas), ['A1', 'A2', 'A3', 'B1', 'B2', 'C1', 'C2', 'C3', 'C5']);
    assert.equal(FONTE_PORTARIA_344.norma, 'RDC 999/2025');
    assert.deepEqual(PORTARIA_344.listas.B2, ['Aminorex', 'Anfepramona', 'Femproporex', 'Fendimetrazina', 'Fentermina', 'Mazindol', 'Mefenorex', 'Sibutramina']);
    assert.ok(PORTARIA_344.listas.C1.includes('Trazodona'));
});

test('sibutramina (Sibus, cloridrato monoidratado) e demais anorexígenos são B2', () => {
    assert.equal(findControlledList({ name: 'Cloridrato De Sibutramina Monoidratado', form: 'Cápsula Dura' }), 'B2');
    assert.equal(findControlledList({ name: 'Sibutramina' }), 'B2');
    for (const n of ['Anfepramona', 'Femproporex', 'Fentermina', 'Mazindol', 'Cloridrato de Fendimetrazina']) assert.equal(listaDaSubstancia(n), 'B2', n);
});

test('trazodona está na lista C1 (Receita de Controle Especial)', () => {
    assert.equal(findControlledList({ name: 'Cloridrato De Trazodona' }), 'C1');
});

test('outros casos: benzodiazepínicos B1, metilfenidato A3, opioides A1, anabolizantes C5, retinoide oral C2, talidomida C3', () => {
    const casos = { Clonazepam: 'B1', 'Zolpidem': 'B1', Metilfenidato: 'A3', 'Cloridrato De Metilfenidato': 'A3', Morfina: 'A1', 'Sulfato de Morfina': 'A1', Fentanila: 'A1',
        'Enantato de Testosterona': 'C5', Oxandrolona: 'C5', Isotretinoína: 'C2', Talidomida: 'C3', 'Ftalimidoglutarimida (talidomida)': 'C3',
        'Oxalato de Escitalopram': 'C1', 'Cloridrato de Fluoxetina': 'C1', Pregabalina: 'C1', 'Carbonato de Lítio': 'C1', 'Valproato de Sódio': 'C1', 'Divalproato de Sódio': 'C1',
        'Fumarato de Quetiapina': 'C1', Carbamazepina: 'C1' };
    for (const [nome, lista] of Object.entries(casos)) assert.equal(listaDaSubstancia(nome), lista, nome);
});

test('A2 (tramadol, codeína): preparações até a dose do Adendo são Receita de Controle Especial (C1)', () => {
    assert.equal(findControlledList({ name: 'Cloridrato de Tramadol' }), 'C1');
    assert.equal(findControlledList({ name: 'Paracetamol + Fosfato de Codeína' }), 'C1');
});

test('associação de listas diferentes: vale a mais restritiva', () => {
    assert.equal(listaDaSubstancia('Clonazepam + Fluoxetina'), 'B1');
    assert.equal(findControlledList({ name: 'X', substances_detailed: [{ name: 'Fluoxetina' }, { name: 'Sibutramina' }] }), 'B2');
});

test('lê princípio ativo de substances_detailed e de ingredients (catálogo local)', () => {
    assert.equal(findControlledList({ name: 'Medicamento X', substances_detailed: [{ name: 'Trazodona', dosage: '50 mg' }] }), 'C1');
    assert.equal(findControlledList({ name: 'Remédio', ingredients: [{ name: 'Sibutramina' }] }), 'B2');
});

test('negativos: receita simples continua simples', () => {
    for (const n of ['Dipirona', 'Dipirona Sódica Monoidratada', 'Paracetamol', 'Amoxicilina', 'Ibuprofeno', 'Losartana Potássica', 'Omeprazol',
        'Cloridrato de Metformina', 'Prometazina', 'Cloridrato de Prometazina', 'Atorvastatina Cálcica', 'Sertralina' === '' ? '' : 'Diclofenaco Sódico', 'Enantato de Estradiol'])
        assert.equal(listaDaSubstancia(n), '', n);
    assert.equal(findControlledList({}), '');
    assert.equal(findControlledList(null), '');
});

test('não confunde palavras parecidas (casa por palavra inteira)', () => {
    assert.equal(listaDaSubstancia('Dexanfetamina'), 'A3');        // está na lista, por si só
    assert.equal(listaDaSubstancia('Nandrolona'), 'C5');
    assert.equal(listaDaSubstancia('Cetoprofeno'), '');            // "cetamina" é B1; cetoprofeno não
    assert.equal(listaDaSubstancia('Clonidina'), '');              // parecido com clonazepam, não é
    assert.equal(listaDaSubstancia('Ácido Acetilsalicílico'), '');
});

test('exceções do Adendo: tópicos, loperamida e benzidamina não recebem a lista', () => {
    assert.equal(findControlledList({ name: 'Tretinoína', form: 'Creme' }), '');
    assert.equal(findControlledList({ name: 'Adapaleno', form: 'Gel' }), '');
    assert.equal(findControlledList({ name: 'Tretinoína', presentation: '0,25 mg/g Pomada Dermatologica' }), '');
    assert.equal(findControlledList({ name: 'Loperamida', form: 'Comprimido' }), '');
    assert.equal(findControlledList({ name: 'Cloridrato de Benzidamina', form: 'Colutório' }), '');
    assert.equal(findControlledList({ name: 'Testosterona', form: 'Gel' }), '');
    assert.equal(findControlledList({ name: 'Isotretinoína', form: 'Cápsula Mole' }), 'C2');
});
