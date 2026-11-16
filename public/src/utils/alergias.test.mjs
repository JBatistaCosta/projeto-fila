import test from 'node:test';
import assert from 'node:assert/strict';
import { buscarAlergias, adicionarAlergia, listaAlergias, alergiasDoItem } from './alergias.js';

const catalogo = [
    { id: 'a_dipirona', kind: 'ativo', nome: 'Dipirona' },
    { id: 'a_penicilina_g', kind: 'ativo', nome: 'Penicilina G' },
    { id: 'a_amoxicilina', kind: 'ativo', nome: 'Amoxicilina' },
    { id: 'x_amoxicilina__clavulanato', kind: 'associacao', nome: 'Amoxicilina + Clavulanato', membros: [] },
];

test('buscarAlergias: ativos do catálogo (sem associações) e classes comuns, sem acento', () => {
    assert.deepEqual(buscarAlergias('dipir', catalogo).map((s) => s.nome), ['Dipirona']);
    const p = buscarAlergias('penicilin', catalogo).map((s) => s.nome);
    assert.ok(p.includes('Penicilinas') && p.includes('Penicilina G'));
    assert.ok(!buscarAlergias('amoxi', catalogo).some((s) => s.nome.includes('+')));
    assert.deepEqual(buscarAlergias('d', catalogo), []);
    assert.ok(buscarAlergias('latex', catalogo).some((s) => s.nome === 'Látex'));
});

test('adicionarAlergia: soma sem repetir, tira "Nega" e mantém o texto livre', () => {
    assert.equal(adicionarAlergia('', 'Dipirona'), 'Dipirona');
    assert.equal(adicionarAlergia('Dipirona', 'dipirona'), 'Dipirona');
    assert.equal(adicionarAlergia('Nega', 'Látex'), 'Látex');
    assert.equal(adicionarAlergia('Dipirona; frutos do mar', 'Penicilinas'), 'Dipirona, frutos do mar, Penicilinas');
    assert.deepEqual(listaAlergias('nega alergias'), []);
});

test('alergiasDoItem: mesmo ativo (nome ou ids do catálogo) ou ativo de classe citada; observação e sem alergia = vazio', () => {
    assert.deepEqual(alergiasDoItem({ name: 'Dipirona 500 mg' }, 'Dipirona, látex'), ['Dipirona']);
    assert.deepEqual(alergiasDoItem({ name: 'Novalgina', catalog: { ativos_ids: ['a_dipirona'] } }, 'dipirona'), ['dipirona']);
    assert.deepEqual(alergiasDoItem({ name: 'Amoxil', catalog: { ativos_ids: ['a_amoxicilina'] } }, 'Penicilinas'), ['Penicilinas']);
    assert.deepEqual(alergiasDoItem({ name: 'Ibuprofeno 600 mg' }, 'Anti-inflamatórios (AINEs)'), ['Anti-inflamatórios (AINEs)']);
    assert.deepEqual(alergiasDoItem({ name: 'Paracetamol' }, 'Dipirona, Penicilinas'), []);
    assert.deepEqual(alergiasDoItem({ name: 'Dipirona', isObs: true }, 'Dipirona'), []);
    assert.deepEqual(alergiasDoItem({ name: 'Dipirona' }, 'Nega'), []);
    assert.deepEqual(alergiasDoItem({ name: 'Dipirona' }, ''), []);
});
