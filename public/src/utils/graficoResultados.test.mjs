import test from 'node:test';
import assert from 'node:assert/strict';
import { svgResultados } from './graficoResultados.js';

test('gráfico: precisa de 2 pontos; mostra valores, datas e faixa', () => {
    assert.equal(svgResultados({ titulo: 'Hb', pontos: [{ data: '2026-12-09', valor: 13, estado: 'dentro' }] }), '');
    const s = svgResultados({ titulo: 'Hemoglobina', unidade: 'g/dL', pontos: [{ data: '2026-12-09', valor: 13.5, estado: 'dentro' }, { data: '2026-12-11', valor: 10.2, estado: 'abaixo' }], faixa: { min: 12, max: 16, fonte: 'laboratorio' } });
    assert.match(s, /<svg/);
    assert.match(s, /13,5/);
    assert.match(s, /09\/12\/26/);
    assert.match(s, /abaixo da referência/);
    assert.match(s, /Referência do laboratório/);
});

test('gráfico: escapa o título', () => {
    const s = svgResultados({ titulo: '<b>x</b>', pontos: [{ data: '2026-01-01', valor: 1 }, { data: '2026-01-02', valor: 2 }] });
    assert.ok(!s.includes('<b>x'));
});
