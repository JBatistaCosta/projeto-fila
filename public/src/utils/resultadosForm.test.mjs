import test from 'node:test';
import assert from 'node:assert/strict';
import { formVazio, formDeColeta, adicionarItem, adicionarPainel, removerItem, coletaDoForm } from './resultadosForm.js';
import { validarColeta } from './resultadosLab.js';

test('painel entra sem repetir exames já presentes', () => {
    const f = formVazio('2026-12-11');
    adicionarItem(f, { exameId: 'hb' });
    const n = adicionarPainel(f, 'hemograma');
    assert.equal(f.itens.filter((i) => i.exameId === 'hb').length, 1);
    assert.equal(n, 14);
    assert.equal(f.itens[0].unidade, 'g/dL');
});

test('exame livre e remoção', () => {
    const f = formVazio('2026-12-11');
    assert.equal(adicionarItem(f, { nome: '  ' }), false);
    adicionarItem(f, { nome: 'Cistatina C' });
    assert.equal(f.itens[0].tipo, 'livre');
    removerItem(f, 0);
    assert.equal(f.itens.length, 0);
});

test('coletaDoForm: número com vírgula, sinal, qualitativo, referência do laboratório, tempo', () => {
    const f = formVazio('2026-12-11');
    adicionarItem(f, { exameId: 'hb' }); f.itens[0].valorTxt = '13,2'; f.itens[0].refMin = '12'; f.itens[0].refMax = '16';
    adicionarItem(f, { exameId: 'pcr' }); f.itens[1].valorTxt = '<0,5';
    adicionarItem(f, { exameId: 'hiv' }); f.itens[2].valorTxt = 'não reagente';
    adicionarItem(f, { exameId: 'troponina' }); f.itens[3].valorTxt = '612'; f.itens[3].tempoH = '3';
    adicionarItem(f, { exameId: 'ht' });   // vazio: descartado
    f.identificacao = '  Amostra 77 ';
    const c = coletaDoForm(f);
    assert.equal(c.identificacao, 'Amostra 77');
    assert.equal(formDeColeta(c).identificacao, 'Amostra 77');
    assert.equal(c.itens.length, 4);
    assert.deepEqual([c.itens[0].valor, c.itens[0].refMin, c.itens[0].refFonte], [13.2, 12, 'laboratorio']);
    assert.deepEqual([c.itens[1].valor, c.itens[1].sinal], [0.5, '<']);
    assert.equal(c.itens[2].texto, 'não reagente');
    assert.equal(c.itens[3].tempoH, 3);
    assert.deepEqual(validarColeta(c, '2026-12-11'), []);
});

test('número ilegível em exame numérico vira erro', () => {
    const f = formVazio('2026-12-11');
    adicionarItem(f, { exameId: 'hb' }); f.itens[0].valorTxt = 'abc';
    assert.ok(validarColeta(coletaDoForm(f), '2026-12-11')[0].includes('pede um número'));
});

test('formDeColeta é o inverso (ida e volta)', () => {
    const f = formVazio('2026-12-11');
    adicionarItem(f, { exameId: 'hb' }); f.itens[0].valorTxt = '13,2'; f.itens[0].refMax = '16,5';
    adicionarItem(f, { nome: 'Cistatina C' }); f.itens[1].valorTxt = '0,9'; f.itens[1].unidade = 'mg/L';
    const c = coletaDoForm(f);
    const volta = coletaDoForm(formDeColeta({ ...c, id: 'x' }));
    assert.deepEqual(volta, c);
});

test('barra: devolve o que foi lido e o que não foi identificado', async () => {
    const { aplicarTextoNoForm } = await import('./resultadosForm.js');
    const f = formVazio('2026-12-11');
    const r = aplicarTextoNoForm(f, 'hb 12,3 ht 43 3,1');
    assert.deepEqual(r.lidos.map((l) => [l.nome, l.estado]), [['Hemoglobina', 'novo'], ['Hematócrito', 'novo']]);
    assert.ok(r.ignorados.length >= 1);
});
