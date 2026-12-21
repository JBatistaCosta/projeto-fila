import test from 'node:test';
import assert from 'node:assert/strict';
import { validarNovidade, mudancasDoTexto, ordenarNovidades, visiveis, idsNaoLidos, contarNaoLidas, marcarLidas, lerLidas, gravarLidas, dataBr } from './novidades.js';
import { NOVIDADES_INICIAIS } from '../data/novidadesIniciais.js';
import { htmlNovidades } from '../ui/NovidadesDialog.js';

const ok = { titulo: 'Título', resumo: 'Resumo.', data: '2026-12-20', mudancas: ['a', 'b'] };

test('validarNovidade: aceita entrada correta e normaliza espaços', () => {
    const r = validarNovidade({ ...ok, titulo: '  Novo   título ', publicado: true });
    assert.equal(r.ok, true); assert.equal(r.doc.titulo, 'Novo título'); assert.equal(r.doc.publicado, true);
});

test('validarNovidade: exige título, resumo e data válida; limites de tamanho', () => {
    assert.equal(validarNovidade({}).ok, false);
    assert.equal(validarNovidade({ ...ok, data: '2026-13-45' }).ok, false);
    assert.equal(validarNovidade({ ...ok, data: '20/12/2026' }).ok, false);
    assert.equal(validarNovidade({ ...ok, titulo: 'x'.repeat(91) }).ok, false);
    assert.equal(validarNovidade({ ...ok, mudancas: Array(21).fill('m') }).ok, false);
    assert.equal(validarNovidade({ ...ok, publicado: 'sim' }).doc.publicado, false);   // só true de verdade publica
});

test('mudancasDoTexto: uma por linha, tira marcadores e linhas vazias', () => {
    assert.deepEqual(mudancasDoTexto('- a\n\n • b \n* c'), ['a', 'b', 'c']);
});

test('ordem e visibilidade: só publicadas, mais nova primeiro', () => {
    const l = [{ id: 'a', data: '2026-01-01', publicado: true }, { id: 'b', data: '2026-03-01', publicado: true }, { id: 'c', data: '2026-05-01', publicado: false }];
    assert.deepEqual(ordenarNovidades(l).map((x) => x.id), ['c', 'b', 'a']);
    assert.deepEqual(visiveis(l).map((x) => x.id), ['b', 'a']);
});

test('não lidas: contagem, marcar como lidas e rascunho nunca conta', () => {
    const l = [{ id: 'a', data: '2026-01-01', publicado: true }, { id: 'b', data: '2026-03-01', publicado: true }, { id: 'c', data: '2026-05-01', publicado: false }];
    assert.equal(contarNaoLidas(l, []), 2);
    assert.deepEqual(idsNaoLidos(l, ['a']), ['b']);
    assert.equal(contarNaoLidas(l, marcarLidas(l, [])), 0);
});

test('lidas no navegador: lê e grava; armazenamento quebrado não derruba', () => {
    const mem = {}; const st = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
    assert.deepEqual(lerLidas(st), []); gravarLidas(['x', 'y'], st); assert.deepEqual(lerLidas(st), ['x', 'y']);
    assert.deepEqual(lerLidas({ getItem: () => { throw new Error('x'); } }), []);
    gravarLidas(['x'], { setItem: () => { throw new Error('x'); } });
    mem.novidades_lidas = '{"a":1}'; assert.deepEqual(lerLidas(st), []);
});

test('dataBr', () => { assert.equal(dataBr('2026-12-20'), '20/12/2026'); assert.equal(dataBr('x'), ''); });

test('histórico inicial: entradas válidas, ids únicos e todas como rascunho', () => {
    const ids = NOVIDADES_INICIAIS.map((n) => n.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const n of NOVIDADES_INICIAIS) { assert.equal(validarNovidade(n).ok, true, n.id); assert.equal(n.publicado, false); }
});

test('janela: escapa HTML, marca "Novo", mostra mudanças só quando aberto, pagina de 5 em 5', () => {
    const l = [{ id: 'a', titulo: '<img src=x>', resumo: 'r', data: '2026-12-20', mudancas: ['m1'], publicado: true }];
    const h = htmlNovidades(l, { naoLidas: ['a'] });
    assert.doesNotMatch(h, /<img/); assert.match(h, /nv-novo/); assert.doesNotMatch(h, /<li>/); assert.match(h, /Ver as mudanças \(1\)/);
    assert.match(htmlNovidades(l, { abertas: ['a'] }), /<li>m1<\/li>/);
    const muitas = Array.from({ length: 7 }, (_, i) => ({ id: 'n' + i, titulo: 'T' + i, resumo: 'r', data: `2026-12-${10 + i}`, mudancas: [], publicado: true }));
    assert.match(htmlNovidades(muitas), /1–5 de 7/); assert.match(htmlNovidades(muitas, { pagina: 2 }), /6–7 de 7/);
    assert.match(htmlNovidades([]), /Ainda não há novidades/);
    assert.doesNotMatch(htmlNovidades([{ ...l[0], publicado: false }]), /nv-item/);   // rascunho nunca aparece
});
