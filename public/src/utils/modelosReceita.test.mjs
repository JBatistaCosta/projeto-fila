import test from 'node:test';
import assert from 'node:assert/strict';
import { caminhoModelosPessoais, montarExportacao, lerImportacao, nomeLivre, FORMATO_MODELOS } from './modelosReceita.js';

test('os modelos pessoais ficam no perfil do usuário', () => {
    assert.equal(caminhoModelosPessoais('u1'), 'user_profiles/u1/modelos_receita');
});

test('exportação leva só os modelos pessoais e tira dados internos', () => {
    const lista = [
        { id: 'a', scope: 'Pessoal', name: 'Gripe', items: [{ name: 'Dipirona', usage: '1 cp' }], dbPath: 'x', color: 'c', usageCount: 3 },
        { id: 'b', scope: 'Clínica', name: 'Da unidade', items: [{ name: 'X' }] },
        { id: 'c', scope: 'Sistema', name: 'Global', items: [{ name: 'Y' }] },
        { id: 'd', scope: 'Meu', templateName: 'Antigo', items: [{ name: 'Z' }] },
    ];
    const e = montarExportacao(lista, new Date('2026-10-22T00:00:00Z'));
    assert.equal(e.formato, FORMATO_MODELOS);
    assert.deepEqual(e.modelos.map((m) => m.name), ['Gripe', 'Antigo']);
    assert.deepEqual(Object.keys(e.modelos[0]).sort(), ['items', 'name', 'usageCount']);
    assert.equal(e.exportado_em, '2026-10-22T00:00:00.000Z');
});

test('exportar e importar de volta devolve os mesmos modelos', () => {
    const e = montarExportacao([{ scope: 'Pessoal', name: 'Gripe', items: [{ name: 'Dipirona', usage: '1 cp', cases: { aspect: 'idade' } }], usageCount: 9 }]);
    const r = lerImportacao(JSON.stringify(e));
    assert.deepEqual(r.avisos, []);
    assert.deepEqual(r.modelos, [{ name: 'Gripe', items: [{ name: 'Dipirona', usage: '1 cp', cases: { aspect: 'idade' } }], usageCount: 0 }]);
});

test('importação recusa arquivo que não é do sistema e ignora modelos ruins', () => {
    assert.match(lerImportacao('não é json').erro, /JSON/);
    assert.match(lerImportacao('{"a":1}').erro, /exportação de modelos/);
    assert.match(lerImportacao({ formato: FORMATO_MODELOS, versao: 99, modelos: [] }).erro, /mais nova/);
    const r = lerImportacao({ formato: FORMATO_MODELOS, versao: 1, modelos: [
        { name: '', items: [{ name: 'a' }] }, { name: 'Sem itens', items: [] }, { name: 'Item ruim', items: ['x'] }, { name: 'Bom', items: [{ name: 'a' }] },
    ] });
    assert.deepEqual(r.modelos.map((m) => m.name), ['Bom']);
    assert.equal(r.avisos.length, 3);
});

test('importação descarta chaves perigosas e corta textos enormes', () => {
    const r = lerImportacao('{"formato":"regexmed-modelos-receita","versao":1,"modelos":[{"name":"M","items":[{"name":"a","__proto__":{"x":1},"usage":"' + 'z'.repeat(30000) + '"}]}]}');
    assert.equal(r.modelos[0].items[0].usage.length, 20000);
    assert.equal(({}).x, undefined);
});

test('nomeLivre acrescenta (2), (3) sem diferenciar maiúscula', () => {
    assert.equal(nomeLivre('Gripe', ['Outro']), 'Gripe');
    assert.equal(nomeLivre('Gripe', ['gripe']), 'Gripe (2)');
    assert.equal(nomeLivre('Gripe', ['Gripe', 'Gripe (2)']), 'Gripe (3)');
});
