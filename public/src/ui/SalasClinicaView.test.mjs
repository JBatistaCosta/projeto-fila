import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlSalas, htmlFormSala, lerFormSala } from './SalasClinicaView.js';
import { normalizarSala } from '../utils/clinicaSalas.js';

const salas = [
    { id: 'a', nome: 'Sala <1>', tipo: 'procedimento', ativa: true, equipamentos: ['ECG', 'Maca'], observacao: 'térreo' },
    { id: 'b', nome: 'Antiga', tipo: 'consultorio', ativa: false, equipamentos: [] },
];

test('lista: admin vê botões; HTML escapado; desativada marcada', () => {
    const h = htmlSalas({ salas, souAdmin: true });
    assert.match(h, /Sala &lt;1&gt;/); assert.ok(!h.includes('<1>'));
    assert.ok(h.includes('data-editar-sala="a"') && h.includes('data-desativar-sala="a"') && h.includes('data-reativar-sala="b"') && h.includes('btn-add-sala'));
    assert.match(h, /1 ativa · 1 desativada/); assert.match(h, /Equipamentos: ECG, Maca/);
});
test('lista: quem não é admin só lê; vazia e paginada', () => {
    const h = htmlSalas({ salas, souAdmin: false });
    assert.ok(!h.includes('data-editar-sala') && !h.includes('btn-add-sala'));
    assert.match(htmlSalas({ salas: [], souAdmin: false }), /Nenhuma sala cadastrada/);
    const muitas = Array.from({ length: 12 }, (_, i) => ({ id: 's' + i, nome: 'Sala ' + i, tipo: 'consultorio', ativa: true }));
    assert.match(htmlSalas({ salas: muitas, souAdmin: false, pagina: 2 }), /11–12 de 12/);
});
test('formulário preenche; equipamentos fora da lista vão para "Outros"', () => {
    const h = htmlFormSala({ nome: 'S1', tipo: 'procedimento', observacao: 'x', equipamentos: ['ECG', 'Bisturi elétrico'] });
    assert.ok(h.includes('value="S1"') && h.includes('<option value="procedimento" selected>') && h.includes('data-equip="ECG" checked'));
    assert.ok(h.includes('id="s-outros" value="Bisturi elétrico"') && !/data-equip="Maca" checked/.test(h));
});
test('ler formulário junta marcados e "outros" e normaliza', () => {
    const marc = (e) => ({ dataset: { equip: e } });
    const raiz = { querySelector: (q) => ({ '#s-nome': { value: ' S1 ' }, '#s-tipo': { value: 'consultorio' }, '#s-obs': { value: '' }, '#s-outros': { value: 'Maca, Lupa' } }[q]),
        querySelectorAll: () => [marc('Maca'), marc('ECG')] };
    const s = normalizarSala(lerFormSala(raiz));
    assert.deepEqual(s.equipamentos, ['Maca', 'ECG', 'Lupa']); assert.equal(s.nome, 'S1');
});
