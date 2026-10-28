import test from 'node:test';
import assert from 'node:assert/strict';
import { recalcReceitaItems, itemDependeDoPaciente } from './recalcReceita.js';

// resolve de mentirinha: troca ${peso*N} pelo peso atual vezes N
const mk = (peso) => ({
    resolve: (text) => peso > 0
        ? { text: text.replace(/\$\{peso\*(\d+)\}/g, (_, n) => String(peso * Number(n))), problems: [] }
        : { text, problems: ['Informe o peso do paciente para calcular a fórmula.'] },
});

test('recalcula uso e total com o novo peso, sem mexer em item fixo', () => {
    const itens = [
        { name: 'Dipirona', usage: '200 mg', originalUsage: '${peso*10} mg', total: '1 frasco', originalTotal: '1 frasco' },
        { name: 'Amoxicilina', usage: '1 comp', originalUsage: '1 comp', total: '1 cx', originalTotal: '1 cx' },
        { name: 'obs', isObs: true, usage: 'x' },
    ];
    const r = recalcReceitaItems(itens, mk(25));
    assert.equal(r.items[0].usage, '250 mg');
    assert.equal(r.items[0].originalUsage, '${peso*10} mg');
    assert.equal(r.items[1], itens[1]);
    assert.deepEqual(r.changes.map((c) => [c.name, c.before, c.after]), [['Dipirona', '200 mg · Qtd: 1 frasco', '250 mg · Qtd: 1 frasco']]);
});

test('mesmo peso: nada muda; sem peso: item é pulado e fica como estava', () => {
    const it = { name: 'A', usage: '200 mg', originalUsage: '${peso*10} mg', total: '', originalTotal: '' };
    assert.equal(recalcReceitaItems([it], mk(20)).changes.length, 0);
    assert.equal(recalcReceitaItems([it], mk(20)).unchanged, 1);
    const r = recalcReceitaItems([it], mk(0));
    assert.equal(r.skipped.length, 1);
    assert.equal(r.items[0], it);
});

test('dose estruturada com fórmula é refeita; item antigo sem original só avisa', () => {
    const novo = { name: 'B', usage: '100 mg', originalUsage: '${peso*5} mg', total: '', originalTotal: '', originalDoseQty: '${peso*5}', posology: { dose: { qty: '100' } } };
    const r = recalcReceitaItems([novo], mk(30));
    assert.equal(r.items[0].posology.dose.qty, '150');
    const antigo = { ...novo, originalDoseQty: undefined };
    const r2 = recalcReceitaItems([antigo], mk(30));
    assert.equal(r2.alerts.length, 1);
    assert.equal(r2.items[0].usage, '150 mg');
});

test('item com casos reavalia o caso do paciente', () => {
    const it = { name: 'C', cases: {}, usage: 'adulto', originalUsage: 'adulto', total: '', originalTotal: '' };
    const applyCases = (i) => ({ ok: true, overlaps: [], item: { ...i, usage: 'criança 5 mg', originalUsage: 'criança 5 mg' } });
    const r = recalcReceitaItems([it], { ...mk(10), applyCases });
    assert.equal(r.items[0].usage, 'criança 5 mg');
    assert.equal(r.changes.length, 1);
    assert.equal(recalcReceitaItems([it], { ...mk(10), applyCases: () => ({ ok: false, message: 'sem caso' }) }).skipped[0].reason, 'sem caso');
});

test('itemDependeDoPaciente', () => {
    assert.equal(itemDependeDoPaciente({ originalUsage: '1 comp' }), false);
    assert.equal(itemDependeDoPaciente({ originalTotal: '${peso}' }), true);
    assert.equal(itemDependeDoPaciente({ isObs: true, cases: {} }), false);
});
