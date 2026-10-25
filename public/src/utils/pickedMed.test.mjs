// Rodar com: node --test public/src/utils/pickedMed.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickedMedFromDataset, isLinkedItem, restorePickedMed, pickedCardModel, getTherapeuticClassShort } from './pickedMed.js';

const display = {
    brand: 'Assert', generic: 'Sertralina', concentration: '25 mg', presentation: 'Comprimido Revestido',
    form: 'Comprimido Revestido', substances: [{ name: 'Sertralina', dosage: '25 mg' }], volume: '', packaging: '',
};
const dataset = {
    id: 'med-123', source: 'catalog', registro: ' 1234567 ', controlType: 'C1',
    therapeuticClass: '10 - Antidepressivos', isHighAlert: 'true', hospitalOnly: 'false',
    display: JSON.stringify(display),
};

test('pickedMedFromDataset guarda o código do medicamento e os dados do catálogo', () => {
    const p = pickedMedFromDataset(dataset);
    assert.equal(p.id, 'med-123');
    assert.equal(p.registro_anvisa, '1234567');
    assert.equal(p.control_type, 'C1');
    assert.equal(p.is_high_alert, true);
    assert.equal(p.hospital_only, false);
    assert.deepEqual(p.display, display);
});

test('pickedMedFromDataset tolera display inválido e dados vazios', () => {
    assert.equal(pickedMedFromDataset({ id: 'x', display: '{quebrado' }).display, null);
    assert.equal(pickedMedFromDataset({}).id, null);
});

test('editar: item vinculado mantém o código e o display', () => {
    const p = pickedMedFromDataset(dataset);
    const { display: d, ...catalog } = p;
    const item = { name: 'Assert 25 mg Comprimido Revestido', display: d, catalog, isObs: false };
    assert.equal(isLinkedItem(item), true);
    assert.deepEqual(restorePickedMed(item), p);
});

test('editar: texto livre e receitas antigas (sem código) continuam texto livre', () => {
    assert.equal(restorePickedMed({ name: 'Dipirona', catalog: null }), null);
    assert.equal(restorePickedMed({ name: 'Dipirona' }), null);
    assert.equal(restorePickedMed({ name: 'Antigo', catalog: { control_type: 'C1' } }), null);
    assert.equal(isLinkedItem({ isObs: true, catalog: { id: 'x' } }), false);
});

test('card do item editado traz nome, substâncias e selos (tarja, lista, alto risco)', () => {
    const m = pickedCardModel(pickedMedFromDataset(dataset), 'Assert 25 mg Comprimido Revestido');
    assert.equal(m.title, 'Assert 25 mg');            // mesmo layout da receita: concentração junto do nome
    assert.equal(m.substances, 'Sertralina');          // sem repetir a concentração
    const kinds = m.badges.map(b => b.kind);
    assert.deepEqual(kinds, ['class', 'tarja', 'receita', 'alert']);
    assert.equal(m.badges[0].text, 'Antidepressivos');
    assert.equal(m.badges[1].text, 'Tarja Preta');
});

test('card sem tarja não mostra selo de tarja; favorito pessoal é indicado', () => {
    const m = pickedCardModel({ id: 'f1', source: 'personal', display: null }, 'Dipirona 500 mg');
    assert.equal(m.title, 'Dipirona 500 mg');
    assert.equal(m.favorite, true);
    assert.deepEqual(m.badges, []);
});

test('getTherapeuticClassShort remove o código numérico', () => {
    assert.equal(getTherapeuticClassShort('10 - Antidepressivos'), 'Antidepressivos');
    assert.equal(getTherapeuticClassShort('Analgésicos'), 'Analgésicos');
    assert.equal(getTherapeuticClassShort(null), '');
});

test('guarda os identificadores das substâncias junto do código do medicamento', () => {
    const p = pickedMedFromDataset({
        ...dataset, ativosIds: 'a_amoxicilina|a_clavulanato_de_potassio', associacaoId: 'x_a_amoxicilina__a_clavulanato_de_potassio',
        ativoCatalogoId: 'x_a_amoxicilina__a_clavulanato_de_potassio', primarySubstanceId: 'dcb_0040', substanceIds: 'dcb_0040|der_clavulanato',
    });
    assert.deepEqual(p.ativos_ids, ['a_amoxicilina', 'a_clavulanato_de_potassio']);
    assert.equal(p.associacao_id, 'x_a_amoxicilina__a_clavulanato_de_potassio');
    assert.equal(p.primary_substance_id, 'dcb_0040');
    assert.deepEqual(p.substance_ids, ['dcb_0040', 'der_clavulanato']);
    // item salvo (receita/modelo) volta com os mesmos identificadores ao editar
    const { display: d, ...catalog } = p;
    assert.deepEqual(restorePickedMed({ name: 'x', display: d, catalog, isObs: false }), p);
});

test('sem identificadores de substância: listas vazias e null (receitas antigas continuam válidas)', () => {
    const p = pickedMedFromDataset(dataset);
    assert.deepEqual(p.ativos_ids, []);
    assert.equal(p.associacao_id, null);
    assert.deepEqual(p.substance_ids, []);
});
