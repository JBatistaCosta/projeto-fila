import test from 'node:test';
import assert from 'node:assert/strict';
import { LAB_FREQUENTES, LAB_CATALOGO } from '../data/examesLabTuss.js';
import { buscarExames, montarVocabulario, SIGLAS, distancia, maisPedidos, normalizar, corrigirPalavras } from './buscaExames.js';
import { inserirCidNaJustificativa } from './cidPedido.js';

const mk = (category) => ([tuss, name, sus, susNome, nomeTuss, apelidos]) => ({ name, tuss, sus, susNome, nomeTuss: nomeTuss || '', apelidos: apelidos || '', category });
const itens = [...LAB_FREQUENTES.flatMap(([c, l]) => l.map(mk(c))), ...LAB_CATALOGO.map(mk('Catálogo TUSS'))]
    .map(e => ({ ...e, _search: normalizar(e.name + ' ' + e.nomeTuss + ' ' + e.apelidos + ' ' + (e.susNome || '')) + ' ' + e.tuss + ' ' + (e.sus || '') }));
const vocab = montarVocabulario(itens);

test('toda sigla do dicionário acha algo no catálogo real', () => {
    for (const [sigla, exp] of Object.entries(SIGLAS)) {
        const r = buscarExames(itens, sigla, { vocab });
        assert.ok(r.total > 0, `sigla ${sigla} (${exp}) sem resultado`);
    }
});

test('sigla vem primeiro: EAS acha urina rotina antes', () => {
    const r = buscarExames(itens, 'EAS', { vocab });
    assert.match(normalizar(r.achados[0].name), /urina rotina/);
});

test('TSH e hemograma acham', () => {
    assert.ok(buscarExames(itens, 'tsh', { vocab }).total > 0);
    assert.match(normalizar(buscarExames(itens, 'hemograma', { vocab }).achados[0].name), /hemograma/);
});

test('erro de digitação é corrigido só quando não há resultado', () => {
    const r = buscarExames(itens, 'hemogrma', { vocab });
    assert.ok(r.total > 0);
    assert.equal(r.corrigidoPara, 'hemograma');
    const ok = buscarExames(itens, 'hemograma', { vocab });
    assert.equal(ok.corrigidoPara, '');
    assert.equal(buscarExames(itens, 'xqzwv', { vocab }).total, 0);
});

test('distância de edição', () => {
    assert.equal(distancia('abc', 'abc'), 0);
    assert.equal(distancia('abc', 'acb'), 1);
    assert.equal(distancia('abcdef', 'xyz', 2) > 2, true);
});

test('palavra curta ou número não é "corrigido"', () => {
    assert.equal(corrigirPalavras(['abc'], vocab, itens).corrigido, false);
    assert.equal(corrigirPalavras(['99999999'], vocab, itens).corrigido, false);
});

test('maisPedidos conta, ignora imagem e personalizados, empata pelo mais recente', () => {
    const reg = [
        { tipo: 'lab', pedido: { exams: [{ name: 'A', tuss: '1' }, { name: 'B', tuss: '2' }] } },
        { tipo: 'imagem', pedido: { exams: [{ name: 'RX', tuss: '9' }] } },
        { tipo: 'lab', pedido: { exams: [{ name: 'B', tuss: '2' }, { name: 'C', isCustom: true }] } },
    ];
    const r = maisPedidos(reg, 5);
    assert.deepEqual(r.map(x => [x.name, x.vezes]), [['B', 2], ['A', 1]]);
    assert.equal(maisPedidos([], 5).length, 0);
});

test('inserirCidNaJustificativa', () => {
    const cid = { code: 'J18.9', name: 'Pneumonia não especificada' };
    assert.match(inserirCidNaJustificativa('', cid), /Investigação de pneumonia.*\(CID-10 J18\.9\)/);
    assert.equal(inserirCidNaJustificativa('Tosse há 5 dias', cid), 'Tosse há 5 dias / CID-10 J18.9 - Pneumonia não especificada');
    assert.equal(inserirCidNaJustificativa('já tem J18.9', cid), 'já tem J18.9');
});
