import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELOS_PRESCRICAO } from '../data/modelosPrescricao.js';
import { estadoModelo, aplicarRevisaoLote, validarMeta, impressaoModelo, LOTES } from './revisaoModelos.js';

test('lotes e estados', () => {
    assert.deepEqual(LOTES(MODELOS_PRESCRICAO), [1, 2, 3, 4]);
    assert.ok(MODELOS_PRESCRICAO.every((m) => m.lote >= 1));
    const m = MODELOS_PRESCRICAO[0];
    assert.equal(estadoModelo(m, undefined), 'a_conferir');
    const [{ doc }] = aplicarRevisaoLote([m], true, { revisor: 'João', data: '2026-12-01' });
    assert.equal(estadoModelo(m, doc), 'revisado');
    assert.equal(estadoModelo({ ...m, titulo: m.titulo + ' x' }, doc), 'desatualizado');
    const [{ doc: volta }] = aplicarRevisaoLote([m], false, { revisor: 'João', data: '2026-12-01' });
    assert.equal(estadoModelo(m, volta), 'a_conferir');
});

test('revisor e data são obrigatórios; impressão muda com a dose', () => {
    assert.ok(validarMeta({ revisor: '', data: '2026-12-01' }));
    assert.ok(validarMeta({ revisor: 'x', data: '' }));
    assert.equal(validarMeta({ revisor: 'x', data: '2026-12-01' }), '');
    const m = MODELOS_PRESCRICAO[0];
    assert.notEqual(impressaoModelo(m), impressaoModelo({ ...m, posology: { ...m.posology, dose: { qty: '2', unit: 'comprimido' } } }));
});

test('exportarModelosMarkdown: agrupa por medicação e mostra estado e receita', async () => {
    const { exportarModelosMarkdown, textoModelo } = await import('./revisaoModelos.js');
    const { MODELOS_PRESCRICAO } = await import('../data/modelosPrescricao.js');
    const m = MODELOS_PRESCRICAO.slice(0, 3);
    const md = exportarModelosMarkdown(m, {}, { filtro: 'lote 1', geradoEm: 'agora' });
    assert.match(md, /^# Modelos de prescrição/);
    assert.match(md, /3 modelo\(s\) · filtro: lote 1/);
    assert.match(md, /A conferir: 3 · desatualizados: 0 · revisados: 0/);
    assert.ok(md.includes(`Receita gerada: ${textoModelo(m[0]).replace(/\s+/g, ' ').trim()}`));
});
