// Rodar com: node --test public/src/utils/importCatalogo.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { candidatosDoCatalogo } from './importCatalogo.js';

const deps = { resolveControlType: (v) => v.control_type || '' };
const res = [
    { source: 'global', id: 'a', data: { name: 'Losartana Potássica', trade_name: 'Cozaar', concentration: '100 mg', form: 'Comprimido' } },
    { source: 'global', id: 'b', data: { name: 'Losartana Potássica', trade_name: 'Losartana Potássica', concentration: '50 mg', form: 'Comprimido', control_type: '' } },
    { source: 'global', id: 'c', data: { name: 'Carbonato de Lítio', trade_name: 'Carbolitium', concentration: '300 mg', form: 'Comprimido', control_type: 'tarja_preta' } },
];

test('marca automaticamente só quem confere nome e números da concentração', () => {
    const c = candidatosDoCatalogo({ nome: 'Losartana Potássica', concentracao: '50 mg' }, res, deps);
    assert.equal(c[0].vinculo.catalog.id, 'b');
    assert.equal(c[0].auto, true);
    assert.equal(c.filter((x) => x.auto).length, 1);
});

test('concentração diferente: nada marcado, médico escolhe', () => {
    const c = candidatosDoCatalogo({ nome: 'Losartana Potássica', concentracao: '25 mg' }, res, deps);
    assert.equal(c.some((x) => x.auto), false);
});

test('leva tarja/controle para o item vinculado', () => {
    const c = candidatosDoCatalogo({ nome: 'Carbonato de Lítio', concentracao: '300 mg' }, res, deps);
    assert.equal(c[0].vinculo.catalog.control_type, 'tarja_preta');
});

test('sem concentração (Memed): marca só se um único candidato confere nome e forma', () => {
    const unico = candidatosDoCatalogo({ nome: 'Carbolitium', concentracao: '', forma: 'Comprimido' }, res, deps);
    assert.equal(unico[0].auto, true);
    const varios = candidatosDoCatalogo({ nome: 'Losartana Potássica', concentracao: '', forma: 'Comprimido' }, res, deps);
    assert.equal(varios.some((x) => x.auto), false);
});

test('com concentração e forma no texto, forma diferente não marca sozinho', () => {
    const dados = [{ source: 'global', id: 'x', data: { name: 'Omeprazol', trade_name: 'Omeprazol', concentration: '20 mg', form: 'Comprimido' } }];
    assert.equal(candidatosDoCatalogo({ nome: 'Omeprazol', concentracao: '20mg', forma: 'Cápsula' }, dados, deps)[0].auto, false);
    assert.equal(candidatosDoCatalogo({ nome: 'Omeprazol', concentracao: '20mg', forma: 'Comprimido' }, dados, deps)[0].auto, true);
});

test('genérico aparece primeiro, rotulado, e linhas repetidas viram uma só', () => {
    const dados = [
        { source: 'global', id: '1', data: { name: 'Diosmina + Hesperidina', trade_name: 'Biovarixon', concentration: '900 + 100 mg', form: 'Comprimido Revestido' } },
        { source: 'global', id: '2', data: { name: 'Diosmina + Hesperidina', trade_name: 'Biovarixon', concentration: '900 + 100 mg', form: 'Comprimido Revestido' } },
        { source: 'generic', id: 'g', data: { name: 'Diosmina + Hesperidina', concentration: '900 + 100 mg', form: 'Comprimido' } },
    ];
    const c = candidatosDoCatalogo({ nome: 'Diosmina + Hesperidina', concentracao: '900 + 100 mg', forma: 'Comprimido' }, dados, deps);
    assert.equal(c.length, 2);
    assert.match(c[0].label, /^Genérico: Diosmina/);
    assert.equal(c[0].auto, true);
});

test('500 mg (comprimido) não casa com 500 mg/mL (solução); a forma certa vem antes', () => {
    const dados = [
        { source: 'global', id: 's', data: { name: 'Dipirona Sódica', trade_name: 'Dipirona Sódica', concentration: '500 mg/mL', form: 'Solução' } },
        { source: 'global', id: 'c', data: { name: 'Dipirona Sódica', trade_name: 'Dipirona Sódica', concentration: '500 mg', form: 'Comprimido' } },
    ];
    const c = candidatosDoCatalogo({ nome: 'Dipirona Sódica', concentracao: '500 mg', forma: 'Comprimido' }, dados, deps);
    assert.equal(c[0].vinculo.catalog.id, 'c');
    assert.equal(c[0].auto, true);
    assert.equal(c.find((x) => x.vinculo.catalog.id === 's').auto, false);
});

test('insulina: NPH e Regular acham o catálogo por apelido, mas nunca marcam sozinhos', () => {
    const dados = [
        { source: 'generic', id: 'i', data: { name: 'Insulina Isofana', concentration: '100 UI/mL', form: 'Solução injetável' } },
        { source: 'generic', id: 'h', data: { name: 'Insulina Humana', concentration: '100 UI/mL', form: 'Solução injetável' } },
    ];
    const nph = candidatosDoCatalogo({ nome: 'Insulina Humana NPH', concentracao: '100 ui/ml', forma: 'Solução injetável' }, dados, deps);
    assert.equal(nph.length, 2);
    assert.equal(nph.some((x) => x.auto), false);
    const reg = candidatosDoCatalogo({ nome: 'Insulina Humana Regular', concentracao: '100 ui/ml', forma: 'Solução injetável' }, dados, deps);
    assert.ok(reg.some((x) => /Insulina Humana/.test(x.label)));
    assert.equal(reg.some((x) => x.auto), false);
});
