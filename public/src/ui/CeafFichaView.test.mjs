import test from 'node:test';
import assert from 'node:assert/strict';
import { blocoFichaHtml, listaImpressaHtml, resumoFicha } from './CeafFichaView.js';
import { CEAF_FICHAS } from '../data/ceafFichas.js';

const f = CEAF_FICHAS.find((x) => x.id === 'adalimumabe__artrite_psoriasica');

test('lista impressa: título, caixinhas, 1ª solicitação e renovação diferentes', () => {
    const p = listaImpressaHtml(f, 'primeira', { paciente: 'Maria <b>' });
    assert.ok(p.includes('ADALIMUMABE – Artrite Psoriásica') && p.includes('Documentos para a 1ª solicitação'));
    assert.ok(p.includes('Maria &lt;b&gt;') && !p.includes('Maria <b>'));
    assert.ok((p.match(/☐/g) || []).length >= 10);
    const r = listaImpressaHtml(f, 'renovacao');
    assert.ok(r.includes('Documentos para a renovação') && r.length !== p.length);
});

test('bloco da janela: resumo e checklist; texto da ficha é escapado', () => {
    const falso = { ...f, observacoes: '<script>x</script>' };
    const h = blocoFichaHtml(falso, 'primeira');
    assert.ok(!h.includes('<script>') && h.includes('&lt;script&gt;'));
    assert.match(h, /Grupo de financiamento:<\/b> 1A/);
    assert.ok(h.includes('type="checkbox"'));
});

test('resumo só traz o que existe', () => {
    const r = resumoFicha({ medicamento: 'X', grupo: null, termoEsclarecimento: null });
    assert.deepEqual(r.map((x) => x[0]), ['Termo de Esclarecimento e Responsabilidade']);
});
