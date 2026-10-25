import test from 'node:test';
import assert from 'node:assert/strict';
import { profileToMedData } from './profileAdapter.js';

const base = () => ({
    cmed: {
        name: 'DIPIRONA; CAFEINA', trade_name: 'NOVALGINA', registro_anvisa: '123', form: 'comprimido',
        concentration: '500 mg', search_terms: ['dipirona'],
        parsed: { unit_volume: { value: 10, unit: 'mL' }, unit_quantity: { value: 20 } },
        substances_detailed: [{}, {}],
    },
    regexmed: { name: 'Dipirona – Cafeína', trade_name: 'Novalgina', status: 'active' },
});

test('usa o nome do sistema e mantém o resto do espelho CMED', () => {
    const d = profileToMedData(base());
    assert.equal(d.name, 'Dipirona – Cafeína');
    assert.equal(d.trade_name, 'Novalgina');
    assert.equal(d.registro_anvisa, '123');
    assert.deepEqual(d.search_terms, ['dipirona']);
});

test('deriva volume, embalagem e composto do parsed', () => {
    const d = profileToMedData(base());
    assert.equal(d.unit_volume, '10mL');
    assert.equal(d.package_factor, 20);
    assert.equal(d.is_compound, true);
});

test('perfil inativo ou malformado não aparece', () => {
    const p = base(); p.regexmed.status = 'inactive';
    assert.equal(profileToMedData(p), null);
    assert.equal(profileToMedData(null), null);
    assert.equal(profileToMedData({ regexmed: {} }), null);
});

test('sem regexmed cai no nome da CMED', () => {
    const p = base(); delete p.regexmed;
    assert.equal(profileToMedData(p).name, 'DIPIRONA; CAFEINA');
});

test('perfil com ativos: devolve os identificadores do catálogo de ativos (a_..., x_... em ordem alfabética)', () => {
    const d = profileToMedData({ cmed: { name: 'X' }, regexmed: { ativos: [
        { nome: 'Clavulanato de Potássio', tipo: 'ativo' }, { nome: 'Amoxicilina', tipo: 'ativo' }, { nome: 'Água', tipo: 'veiculo' },
    ] } });
    assert.deepEqual(d.ativos_ids, ['a_amoxicilina', 'a_clavulanato_de_potassio']);
    assert.equal(d.associacao_id, 'x_amoxicilina__clavulanato_de_potassio');
    const um = profileToMedData({ cmed: { name: 'X' }, regexmed: { ativos: [{ nome: 'Dipirona', tipo: 'ativo' }] } });
    assert.deepEqual(um.ativos_ids, ['a_dipirona']);
    assert.equal(um.associacao_id, null);
    assert.deepEqual(profileToMedData({ cmed: { name: 'X' } }).ativos_ids, []);
});
