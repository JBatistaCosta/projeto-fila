import test from 'node:test';
import assert from 'node:assert/strict';
import { idsDoExamePedido, situacaoDoPedido, situacaoDosPedidos, ultimoResultadoDoExame, textoUltimoResultado, pedidoDoLaudo, diaDoPedido } from './pedidosResultados.js';

const ms = (iso) => Date.parse(`${iso}T15:00:00Z`);
const pedido = (id, dia, exams, extra = {}) => ({ id, tipo: 'lab', emitida_em_ms: ms(dia), localNome: 'Consultório', pedido: { exams }, ...extra });
const col = (data, itens) => ({ data, itens });
const hb = (v) => ({ exameId: 'hb', nome: 'Hemoglobina', valor: v, unidade: 'g/dL' });

test('liga o exame pedido ao catálogo pelo código TUSS e pelo nome', () => {
    assert.ok(idsDoExamePedido({ name: 'Hemoglobina', tuss: '40304345' }).includes('hb'));
    assert.ok(idsDoExamePedido({ name: 'Hemograma completo', tuss: '40304361' }).includes('plaq'));   // pacote
    assert.ok(idsDoExamePedido({ name: 'Proteína C reativa', tuss: '' }).includes('pcr'));          // só pelo nome
    assert.deepEqual(idsDoExamePedido({ name: 'Exame inventado xyz', tuss: '' }), []);
});

test('pedido: resultado só vale na data do pedido ou depois; sem ligação não conta como pendente', () => {
    const p = pedido('p1', '2026-12-10', [{ name: 'Hemoglobina', tuss: '40304345' }, { name: 'TSH', tuss: '40316521' }, { name: 'Exame inventado xyz', tuss: '' }]);
    const antes = situacaoDoPedido(p, [col('2026-12-09', [hb(10)])]);
    assert.deepEqual(antes.exames.map((e) => e.estado), ['pendente', 'pendente', 'sem-ligacao']);
    const dep = situacaoDoPedido(p, [col('2026-12-09', [hb(10)]), col('2026-12-11', [hb(10.8)])]);
    assert.equal(dep.exames[0].estado, 'resultado');
    assert.equal(dep.exames[0].data, '2026-12-11');
    assert.equal(dep.exames[0].texto, '10,8 g/dL');
    assert.equal(dep.pendentes, 1);
    assert.equal(dep.semLigacao, 1);
    assert.equal(diaDoPedido(p), '2026-12-10');
});

test('pedidos de imagem não entram; ordem do mais recente', () => {
    const lista = situacaoDosPedidos([pedido('a', '2026-12-01', [{ name: 'Hemoglobina', tuss: '40304345' }]), pedido('b', '2026-12-05', [{ name: 'TSH', tuss: '40316521' }]), { ...pedido('c', '2026-12-06', [{ name: 'RX tórax' }]), tipo: 'imagem' }], []);
    assert.deepEqual(lista.map((x) => x.id), ['b', 'a']);
});

test('último resultado e aviso de exame feito há pouco tempo', () => {
    const u = ultimoResultadoDoExame({ name: 'Hemoglobina', tuss: '40304345' }, [col('2026-12-01', [hb(9)]), col('2026-12-11', [hb(10.8)])], '2026-12-14');
    assert.deepEqual([u.data, u.dias, u.texto], ['2026-12-11', 3, '10,8 g/dL']);
    assert.equal(textoUltimoResultado(u), 'último: 10,8 g/dL em 11/12/2026 (há 3 dias)');
    assert.equal(ultimoResultadoDoExame({ name: 'TSH', tuss: '40316521' }, [col('2026-12-11', [hb(10.8)])], '2026-12-14'), null);
    assert.equal(textoUltimoResultado(null), '');
});

test('laudo importado sugere o pedido com mais exames em comum, emitido até a data da coleta', () => {
    const ps = [pedido('a', '2026-12-01', [{ name: 'TSH', tuss: '40316521' }]), pedido('b', '2026-12-10', [{ name: 'Hemoglobina', tuss: '40304345' }, { name: 'Hemograma completo', tuss: '40304361' }])];
    const s = pedidoDoLaudo({ data: '2026-12-11', itens: [hb(11)] }, ps, []);
    assert.deepEqual([s.dia, s.comuns], ['2026-12-10', 1]);
    assert.equal(pedidoDoLaudo({ data: '2026-12-05', itens: [hb(11)] }, ps, []), null);
    assert.equal(pedidoDoLaudo({ data: '', itens: [hb(11)] }, ps, []), null);
});
