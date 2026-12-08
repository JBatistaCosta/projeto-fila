import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlDadosClinicos, htmlHistoricoMedidas, lerDadosClinicos, podeLerClinico, podeEditarClinico } from './DadosClinicosView.js';

test('papéis: atendente não vê; técnico lê sem editar', () => {
    assert.ok(!podeLerClinico(['atendente', 'admin'])); assert.ok(podeLerClinico(['tecnico_enf'])); assert.ok(!podeEditarClinico(['tecnico_enf'])); assert.ok(podeEditarClinico(['admin', 'medico']));
});
test('leitura: sem campos de edição, alergia ativa em destaque, escapado', () => {
    const h = htmlDadosClinicos({ alergias: [{ substancia: '<b>Dipirona</b>', situacao: 'ativa' }], medidas: [], podeEditar: false });
    assert.ok(!h.includes('cl-add-alergia') && !h.includes('cl-m-data')); assert.match(h, /&lt;b&gt;Dipirona/); assert.match(h, /1 ativa/);
});
test('edição: linhas de alergia, campos da medida nova', () => {
    const h = htmlDadosClinicos({ alergias: [{ substancia: 'Penicilina', situacao: 'latente' }], podeEditar: true });
    assert.ok(h.includes('cl-add-alergia') && h.includes('cl-m-peso') && h.includes('value="Penicilina"') && /<option value="latente" selected>/.test(h));
});
test('medidas paginadas em 10', () => {
    const ms = Array.from({ length: 12 }, (_, i) => ({ data: `2026-01-${String(i + 1).padStart(2, '0')}`, pesoKg: 70 + i }));
    assert.match(htmlHistoricoMedidas(ms), /1–10 de 12/); assert.match(htmlHistoricoMedidas(ms, 2), /11–12 de 12/);
    assert.match(htmlHistoricoMedidas([]), /Nenhuma medida/);
});
test('ler formulário: ignora alergia vazia e só acrescenta medida se preenchida', () => {
    const el = (value) => ({ value });
    const linha = (n, s) => ({ querySelector: (q) => (q === '[data-al-nome]' ? el(n) : el(s)) });
    const mk = (campos) => ({ querySelectorAll: () => [linha('Dipirona', 'ativa'), linha('  ', 'ativa')], querySelector: (q) => (campos[q.slice(1)] ? el(campos[q.slice(1)]) : null) });
    const antigas = [{ data: '2026-01-01', pesoKg: 70 }];
    let r = lerDadosClinicos(mk({}), antigas); assert.equal(r.alergias.length, 1); assert.equal(r.medidas.length, 1);
    r = lerDadosClinicos(mk({ 'cl-m-data': '2026-02-02', 'cl-m-peso': '71,5' }), antigas); assert.equal(r.medidas.length, 2); assert.equal(r.medidas[1].pesoKg, '71,5');
});
