// Rodar com: node --test public/src/utils/receitaTexto.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { receitaParaTexto, itemParaTexto } from './receitaTexto.js';

test('medicação: nome, pontilhado, quantidade e posologia recuada com ponto final', () => {
    const t = itemParaTexto({ name: 'Dipirona 500 mg', total: '20 comprimidos', usage: 'Tomar 1 comprimido a cada 6 horas se dor' }, 1);
    const [l1, l2] = t.split('\n');
    assert.match(l1, /^1\. Dipirona 500 mg \.{3,} 20 comprimidos$/);
    assert.equal(l2, '   Tomar 1 comprimido a cada 6 horas se dor.');
});

test('posologia que já termina em ponto não ganha outro', () => {
    assert.equal(itemParaTexto({ name: 'X', total: '1 cx', usage: 'Uso contínuo.' }, 2).split('\n')[1], '   Uso contínuo.');
});

test('sem quantidade: só o nome e a posologia', () => {
    assert.equal(itemParaTexto({ name: 'Soro', usage: 'EV' }, 1), '1. Soro\n   EV.');
});

test('usa o nome da receita (concentração junto) quando há display', () => {
    const display = { brand: 'Donaren', generic: 'Trazodona', concentration: '50 mg', presentation: 'Comprimido', substances: [{ name: 'Trazodona', dosage: '50 mg' }] };
    assert.match(itemParaTexto({ name: 'x', display, total: '30 comprimidos', usage: 'À noite' }, 1), /^1\. Donaren 50 mg \.+ 30 comprimidos/);
});

test('observações não são numeradas e não quebram a numeração', () => {
    const t = receitaParaTexto([
        { name: 'A', total: '1', usage: 'u' },
        { name: 'Orientação', usage: 'Retorno em 7 dias', isObs: true },
        { name: 'B', total: '2', usage: 'v' },
    ]);
    const linhas = t.split('\n');
    assert.match(linhas[0], /^1\. A /);
    assert.equal(linhas[2], 'Orientação: Retorno em 7 dias.');
    assert.match(linhas[3], /^2\. B /);
});
