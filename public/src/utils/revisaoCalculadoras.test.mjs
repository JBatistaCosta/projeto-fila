import test from 'node:test';
import assert from 'node:assert/strict';
import { itensRevisao, estadoRevisao, rotuloEstado, aplicarRevisao, validarRevisao } from './revisaoCalculadoras.js';
import { CALCULADORAS, calculadoraPorId } from '../data/calculadoras/index.js';

const curb = calculadoraPorId('curb65');
const ig = calculadoraPorId('idade-gestacional-dpp');

test('porções: padrão + pendências do arquivo; recomendações só se existirem', () => {
    const ids = itensRevisao(curb).map(i => i.id);
    assert.deepEqual(ids.slice(0, 2), ['regras', 'faixas']);
    assert.ok(ids.includes('recomendacoes') && ids.includes('avisos') && ids.includes('fontes'));
    assert.ok(itensRevisao(ig).some(i => i.id === 'calendario' && i.especifico));
    for (const c of CALCULADORAS) {
        const todos = itensRevisao(c).map(i => i.id);
        assert.equal(new Set(todos).size, todos.length, `${c.id}: ids de porção repetidos`);
    }
});

test('sem documento: a conferir; revisar tudo: revisada; versão nova: desatualizada', () => {
    assert.equal(estadoRevisao(curb, null).estado, 'a_conferir');
    const meta = { revisor: 'Dra. Ana', data: '2026-11-28', uid: 'u1', agora: 1000 };
    const marcas = Object.fromEntries(itensRevisao(curb).map(i => [i.id, { revisado: true, obs: '' }]));
    const { doc, historico } = aplicarRevisao(curb, null, marcas, meta);
    assert.equal(historico.length, itensRevisao(curb).length);
    assert.equal(historico[0].acao, 'revisou');
    const est = estadoRevisao(curb, doc);
    assert.equal(est.estado, 'revisada');
    assert.match(rotuloEstado(est), /revisada por Dra\. Ana em 28\/11\/2026/);
    const novaVersao = { ...curb, versao: '99' };
    const est2 = estadoRevisao(novaVersao, doc);
    assert.equal(est2.estado, 'parcial'); assert.equal(est2.desatualizadas, itensRevisao(curb).length);
});

test('revisão parcial, desfazer e observação geram histórico só do que mudou', () => {
    const meta = { revisor: 'João', data: '2026-11-28', agora: 5 };
    const a = aplicarRevisao(curb, null, { regras: { revisado: true, obs: '' }, faixas: { revisado: false, obs: 'conferir corte' } }, meta);
    assert.deepEqual(a.historico.map(h => [h.item, h.acao]), [['regras', 'revisou'], ['faixas', 'observacao']]);
    assert.equal(estadoRevisao(curb, a.doc).estado, 'parcial');
    const b = aplicarRevisao(curb, a.doc, { regras: { revisado: false, obs: '' }, faixas: { revisado: false, obs: 'conferir corte' } }, { ...meta, agora: 6 });
    assert.deepEqual(b.historico.map(h => [h.item, h.acao]), [['regras', 'desfez']]);
    assert.equal(estadoRevisao(curb, b.doc).estado, 'a_conferir');
    const c = aplicarRevisao(curb, b.doc, {}, { ...meta, obsGeral: 'ok no geral' });
    assert.equal(c.historico[0].item, '_geral');
});

test('validação: precisa de alteração, nome e data', () => {
    assert.match(validarRevisao({ revisor: 'x', data: '2026-11-28' }, false), /Nada/);
    assert.match(validarRevisao({ revisor: ' ', data: '2026-11-28' }, true), /revisor/);
    assert.match(validarRevisao({ revisor: 'x', data: '' }, true), /data/);
    assert.equal(validarRevisao({ revisor: 'x', data: '2026-11-28' }, true), '');
});

test('conteúdo revisável e impressão digital: mudar fórmula sem subir a versão invalida a revisão', async () => {
    const { conteudoItens, impressao } = await import('./revisaoCalculadoras.js');
    const sampson = calculadoraPorId('ldl-sampson');
    const c = conteudoItens(sampson);
    assert.match(c.regras, /Código:/); assert.match(c.regras, /Casos de teste/);
    assert.match(c.coeficientes, /Código e dados relacionados/);
    assert.match(conteudoItens(ig).calendario, /Ultrassom morfológico do 2º trimestre: 18\+0 a 24\+0/);
    assert.equal(impressao('abc'), impressao('abc')); assert.notEqual(impressao('abc'), impressao('abd'));
    const meta = { revisor: 'Dra. Ana', data: '2026-11-28', agora: 1 };
    const marcas = Object.fromEntries(itensRevisao(sampson).map(i => [i.id, { revisado: true, obs: '' }]));
    const { doc, historico } = aplicarRevisao(sampson, null, marcas, meta);
    assert.ok(doc.itens.regras.impressao && historico.find(h => h.item === 'regras').trecho.includes('Código:'));
    assert.equal(estadoRevisao(sampson, doc).estado, 'revisada');
    // mesma versão, mas a fórmula mudou: a porção volta a pendente
    const alterada = { ...sampson, calcular: (v) => sampson.calcular(v) + 1 };
    const est = estadoRevisao(alterada, doc);
    assert.equal(est.itens.find(i => i.id === 'regras').alterado, true);
    assert.equal(est.estado, 'parcial');
    // revisão antiga (sem impressão) continua valendo
    const velho = { itens: { regras: { revisado: true, revisor: 'x', data: '2026-11-01', versao: String(sampson.versao) } } };
    assert.equal(estadoRevisao(sampson, velho).itens[0].revisado, true);
});
