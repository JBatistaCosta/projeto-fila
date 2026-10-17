// Rodar com: node --test public/src/utils/ativosManual.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { montarAtivos, linhaVazia, linhasDoPerfil, mEqPorGrama } from './ativosManual.js';

const require = createRequire(import.meta.url);
const back = require(fileURLToPath(new URL('../../../functions/ativos.js', import.meta.url)));

test('ativo simples com sal: monta o item igual ao do Sync', () => {
    const r = montarAtivos([{ ...linhaVazia(), nome: ' Losartana ', sal: 'Potássica' }]);
    assert.equal(r.ok, true);
    assert.deepEqual(r.ativos, [{ nome: 'Losartana', sal: 'Potássica', forma_salina: 'Losartana Potássica', hidratacao: null, tipo: 'ativo' }]);
    const sync = back.ativoDaParte('Losartana Potássica');
    assert.equal(r.ativos[0].nome, sync.nome);
    assert.equal(r.ativos[0].sal, sync.sal);
});

test('linhas em branco são ignoradas e lista vazia é erro', () => {
    assert.equal(montarAtivos([linhaVazia(), { ...linhaVazia(), nome: 'Dipirona' }]).ativos.length, 1);
    const vazio = montarAtivos([linhaVazia()]);
    assert.equal(vazio.ok, false);
    assert.match(vazio.erros[0], /pelo menos um/);
});

test('falta o nome', () => {
    const r = montarAtivos([{ ...linhaVazia(), sal: 'Cloridrato' }]);
    assert.equal(r.ok, false);
    assert.match(r.erros[0], /Linha 1.*nome/);
});

test('eletrólito exige íon, valência e massa molar; aceita vírgula decimal', () => {
    const ruim = montarAtivos([{ ...linhaVazia(), nome: 'Cloreto de Sódio', tipo: 'eletrolito' }]);
    assert.equal(ruim.ok, false);
    const ok = montarAtivos([{ ...linhaVazia(), nome: 'Cloreto de Sódio', tipo: 'eletrolito', ion: 'Na', valencia: '1', massa_molar: '58,44' }]);
    assert.equal(ok.ok, true);
    assert.deepEqual([ok.ativos[0].ion, ok.ativos[0].valencia, ok.ativos[0].massa_molar], ['Na', 1, 58.44]);
    assert.equal(mEqPorGrama(ok.ativos[0]), 17.11);
    assert.equal(montarAtivos([{ ...linhaVazia(), nome: 'X', tipo: 'eletrolito', ion: 'Li', valencia: 1, massa_molar: 10 }]).ok, false);
    assert.equal(montarAtivos([{ ...linhaVazia(), nome: 'X', tipo: 'eletrolito', ion: 'Na', valencia: 1.5, massa_molar: 10 }]).ok, false);
});

test('mEq confere com a conta do servidor', () => {
    const sync = back.ativoDaParte('Sulfato de Magnésio Heptaidratado');
    assert.equal(mEqPorGrama(sync), back.mEqPorGrama(sync));
});

test('o que o Sync grava volta para o formulário sem perder nada', () => {
    const sync = back.ativosDoNome('Sulfato de Magnésio Heptaidratado').ativos;
    const r = montarAtivos(linhasDoPerfil(sync));
    assert.equal(r.ok, true);
    assert.equal(r.ativos[0].massa_molar, sync[0].massa_molar);
    assert.equal(r.ativos[0].hidratacao, 'Heptaidratado');
});

test('anionDoComposto: cloreto de sódio mostra Cl⁻; fármaco comum não tem ânion', async () => {
    const { anionDoComposto } = await import('./ativosManual.js');
    assert.equal(anionDoComposto('Cloreto de Sódio'), 'Cl');
    assert.equal(anionDoComposto('Sulfato de Magnésio'), 'SO4');
    assert.equal(anionDoComposto('Dipirona'), null);
});

test('montarAtivos grava cátion e ânion separados para eletrólito', async () => {
    const { montarAtivos } = await import('./ativosManual.js');
    const r = montarAtivos([{ nome: 'Cloreto de Sódio', tipo: 'eletrolito', ion: 'Na', valencia: '1', massa_molar: '58,44' }]);
    assert.equal(r.ok, true);
    assert.deepEqual(r.ativos[0].ions.map((i) => [i.simbolo, i.carga, i.mEq_por_g]), [['Na', 1, 17.11], ['Cl', -1, 17.11]]);
});
