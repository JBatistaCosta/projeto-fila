// Rodar com: node --test public/src/utils/importReceita.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { interpretarReceitas, nomeNaOrdemDCB, separarConcentracao, itemParaApp } from './importReceita.js';

const PEC = readFileSync(new URL('./fixtures/pec-exemplo.txt', import.meta.url), 'utf8');

test('detecta o PEC e separa as 3 receitas', () => {
    const r = interpretarReceitas(PEC);
    assert.equal(r.formato, 'pec');
    assert.deepEqual(r.receitas.map((x) => x.itens.length), [4, 2, 2]);
});

test('texto qualquer não é adivinhado', () => {
    const r = interpretarReceitas('Tomar dipirona se dor');
    assert.equal(r.formato, null);
    assert.equal(r.receitas.length, 0);
    assert.ok(r.avisos.length);
});

test('lítio: uso contínuo, recomendação própria, total mensal', () => {
    const it = interpretarReceitas(PEC).receitas[0].itens[0];
    assert.equal(it.nome, 'Carbonato de Lítio');
    assert.equal(it.concentracao, '300 mg');
    assert.equal(it.uso_continuo, true);
    assert.equal(it.usage, 'Tomar 3 comprimidos, 1 vez ao dia, via oral. 1 de manhã e 2 cps a noite. Uso contínuo.');
    assert.equal(it.total, '90 comprimidos');   // 3 por dia × 30 dias (uso contínuo = 1 mês)
    assert.match(it.totalMemoria, /1 mês/);
    assert.ok(it.avisos.some((a) => /30 dias/.test(a)));
});

test('dipirona: total calculado e "SE DOR" em minúsculas', () => {
    const it = interpretarReceitas(PEC).receitas[0].itens[2];
    assert.equal(it.total, '16 comprimidos');   // 1 × 4/dia × 4 dias
    assert.match(it.usage, /Se dor\./);
    assert.match(it.usage, /Usar por 4 dias\./);
});

test('budesonida nasal: usa "Aplicar" e não inventa total', () => {
    const it = interpretarReceitas(PEC).receitas[0].itens[1];
    assert.match(it.usage, /^Aplicar 2 aplicações, a cada 12 horas, via nasal\./);
    assert.equal(it.total, '');
});

test('levotiroxina "pela manhã" é 1 vez ao dia', () => {
    const it = interpretarReceitas(PEC).receitas[0].itens[3];
    assert.equal(it.frequencia, 'pela manhã');
});

test('sal na ordem da DCB e alprazolam avisa substância controlada', () => {
    const r = interpretarReceitas(PEC).receitas;
    assert.equal(r[1].itens[0].nome, 'Cloridrato de Propranolol');
    const alp = r[2].itens[0];
    assert.equal(alp.total, '30 comprimidos');
    assert.ok(alp.avisos.some((a) => /Portaria 344/.test(a)));
});

test('insulina: posologia completa preservada', () => {
    const it = interpretarReceitas(PEC).receitas[2].itens[1];
    assert.equal(it.nome, 'Insulina Humana Regular');
    assert.equal(it.concentracao, '100 ui/ml');
    assert.match(it.usage, /30 unidades a cada 1 dia, sendo: 20 unidades pela manhã e 10 unidades pela noite/);
});

test('auxiliares', () => {
    assert.equal(nomeNaOrdemDCB('Dipirona Sódica'), 'Dipirona Sódica');
    assert.deepEqual(separarConcentracao('Diosmina + Hesperidina 900 + 100 mg'), { base: 'Diosmina + Hesperidina', concentracao: '900 + 100 mg' });
});

test('item do app: texto livre quando não vinculado', () => {
    const it = interpretarReceitas(PEC).receitas[0].itens[2];
    const app = itemParaApp(it);
    assert.equal(app.name, 'Dipirona Sódica 500 mg');
    assert.equal(app.is_special_request, true);
    assert.equal(app.catalog, null);
});

const MEMED = readFileSync(new URL('./fixtures/memed-exemplo.txt', import.meta.url), 'utf8');

test('detecta o Memed e lê paciente e 3 itens', () => {
    const r = interpretarReceitas(MEMED);
    assert.equal(r.formato, 'memed');
    assert.equal(r.paciente, 'MARIA DE EXEMPLO DA SILVA');
    assert.equal(r.receitas[0].itens.length, 3);
});

test('Memed: marca, concentração, forma, posologia e quantidade', () => {
    const [a, b, c] = interpretarReceitas(MEMED).receitas[0].itens;
    assert.equal(a.nome, 'Atak Clav');
    assert.equal(a.concentracao, '');
    assert.equal(a.forma, 'Comprimido revestido');
    assert.equal(a.usage, 'Tomar 1 comprimido de 12 em 12 horas, durante 10 dias.');
    assert.equal(a.total, '1 embalagem');
    assert.equal(b.nome, 'Donaren');
    assert.equal(b.concentracao, '50mg');
    assert.equal(c.forma, 'Suspensão oral');
    assert.equal(c.embalagem, '1un de 70mL');
});

test('PEC continua sendo PEC e Memed não confunde texto solto', () => {
    assert.equal(interpretarReceitas(PEC).formato, 'pec');
    assert.equal(interpretarReceitas('1 - algo qualquer').formato, null);
});

const MEMED2 = readFileSync(new URL('./fixtures/memed-exemplo2.txt', import.meta.url), 'utf8');

test('Memed 2: unidades variadas (comprimidos, tubo, Cápsulas) e posologia em várias linhas', () => {
    const r = interpretarReceitas(MEMED2);
    assert.equal(r.formato, 'memed');
    const it = r.receitas[0].itens;
    assert.equal(it.length, 4);
    assert.equal(it[0].total, '30 comprimidos');
    assert.match(it[0].usage, /^Tomar 3 {1,2}comprimido ao dia.*Depois tomar 2 .*Depois tomar 1 .*5 dias\.$/);
    assert.equal(it[1].forma, 'Solução oftálmica');
    assert.equal(it[1].concentracao, '5mg/mL');
    assert.equal(it[2].nome, 'Ácido poliacrílico');
    assert.equal(it[2].total, '1 tubo');
    assert.equal(it[3].total, '30 cápsulas');
});

test('Memed sem a linha "Nome:" também é reconhecido (o paciente não é necessário)', () => {
    const semNome = MEMED.split('\n').slice(2).join('\n');
    const r = interpretarReceitas(semNome);
    assert.equal(r.formato, 'memed');
    assert.equal(r.paciente, '');
    assert.equal(r.receitas[0].itens.length, 3);
    assert.deepEqual(r.avisos, []);
});

test('"1 vez ao dia" entra na conta do total (loratadina por 10 dias = 10 comprimidos)', () => {
    const lorat = interpretarReceitas(PEC).receitas[0].itens.find((i) => i.nome === 'Loratadina') || interpretarReceitas(PEC).receitas[1].itens.find((i) => i.nome === 'Loratadina');
    assert.equal(lorat.total, '10 comprimidos');
});

const PROPRIO = readFileSync(new URL('./fixtures/proprio-exemplo.txt', import.meta.url), 'utf8');

test('texto do próprio sistema (Copiar texto): detecta e lê nome, total e posologia', () => {
    const r = interpretarReceitas(PROPRIO);
    assert.equal(r.formato, 'proprio');
    const it = r.receitas[0].itens;
    assert.equal(it.length, 8);
    assert.equal(it[0].total, '92 comprimidos');
    assert.equal(it[0].usage, 'Tomar 1 comprimido, 1 vez ao dia, via oral. Usar por 92 dias.');
    assert.equal(it[1].total, '');                       // sem quantidade: aviso
    assert.ok(it[1].avisos.some((a) => /Sem quantidade/.test(a)));
    assert.equal(it[3].nome, 'Dipirona Sódica');
    assert.equal(it[3].forma, 'Comprimido');
    assert.equal(it[4].uso_continuo, true);
    assert.equal(it[6].nome, 'Cloridrato de Metilfenidato');
    assert.equal(it[7].total, '1 frasco');
    assert.equal(it[7].concentracao, '100 ui/ml');
});

test('ida e volta: o que receitaParaTexto gera é lido de volta', async () => {
    const { receitaParaTexto } = await import('./receitaTexto.js');
    const texto = receitaParaTexto([
        { name: 'Losartana Potássica 50 mg', total: '60 comprimidos', usage: 'Tomar 1 comprimido, a cada 12 horas, via oral. Uso contínuo.' },
        { name: 'Orientação', usage: 'Retorno em 7 dias', isObs: true },
    ]);
    const r = interpretarReceitas(texto);
    assert.equal(r.formato, 'proprio');
    assert.equal(r.receitas[0].itens.length, 1);
    assert.equal(r.receitas[0].itens[0].nome, 'Losartana Potássica');
    assert.equal(r.receitas[0].itens[0].total, '60 comprimidos');
    assert.ok(r.avisos.some((a) => /Orientação/.test(a)));   // observação não é importada em silêncio
});
