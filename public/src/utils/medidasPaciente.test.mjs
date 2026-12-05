// Rodar com: node --test public/src/utils/medidasPaciente.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarMedida, normalizarMedidas, registrarMedida, removerMedida, ultimaMedida, sincronizarMedidas, imc } from './medidasPaciente.js';
import { normalizarPaciente, atualizarDatasMedidas, avisoPesoAntigo } from './pacientesMedico.js';

test('registro limpo: data ISO, só campos conhecidos; sem nenhum valor vira nada', () => {
    assert.deepEqual(normalizarMedida({ data: '2026-12-01', peso: ' 70 ', fc: '80', lixo: 'x' }).peso, '70');
    assert.equal('lixo' in normalizarMedida({ data: '2026-12-01', peso: '70', lixo: 'x' }), false);
    assert.equal(normalizarMedida({ data: '2026-12-01' }), null);
    assert.equal(normalizarMedida({ data: 'ontem', peso: '70' }).data, '');
});
test('lista: mais recente primeiro, sem data por último; mesmo dia completa o registro', () => {
    let l = registrarMedida([], { data: '2026-01-10', peso: '70' });
    l = registrarMedida(l, { data: '2026-03-05', peso: '72', altura: '170' });
    l = registrarMedida(l, { data: '', peso: '60' });
    l = registrarMedida(l, { data: '2026-03-05', fc: '88' });
    assert.deepEqual(l.map((m) => m.data), ['2026-03-05', '2026-01-10', '']);
    assert.equal(l[0].peso, '72'); assert.equal(l[0].fc, '88'); assert.equal(l[0].altura, '170');
    assert.deepEqual(removerMedida(l, 0).map((m) => m.data), ['2026-01-10', '']);
});
test('última medida de cada campo, com a data', () => {
    const l = normalizarMedidas([{ data: '2026-03-05', peso: '72' }, { data: '2026-02-01', peso: '71', altura: '170' }]);
    assert.deepEqual(ultimaMedida(l, 'peso'), { valor: '72', data: '2026-03-05' });
    assert.deepEqual(ultimaMedida(l, 'altura'), { valor: '170', data: '2026-02-01' });
    assert.deepEqual(ultimaMedida(l, 'fc'), { valor: '', data: '' });
});
test('cadastro antigo vira o primeiro registro (sem data não finge ser de hoje); peso novo entra como registro novo', () => {
    const a = sincronizarMedidas({ weight: '70', height: '170' });
    assert.equal(a.medidas.length, 1); assert.equal(a.medidas[0].data, ''); assert.equal(a.weight, '70'); assert.equal(a.pesoData, '');
    const b = sincronizarMedidas({ medidas: a.medidas, weight: '72', pesoData: '2026-12-05', height: '170' });
    assert.equal(b.weight, '72'); assert.equal(b.pesoData, '2026-12-05'); assert.equal(b.medidas.length, 2);
    const c = sincronizarMedidas({ medidas: b.medidas, weight: '72', height: '170' });
    assert.equal(c.medidas.length, 2, 'igual à mais recente: nada novo');
});
test('peso e altura do cadastro vêm do histórico; peso em branco no campo não apaga o histórico', () => {
    const p = normalizarPaciente({ name: 'Ana', medidas: [{ data: '2026-03-05', peso: '72', altura: '170' }, { data: '2025-01-01', peso: '60' }], weight: '', height: '' });
    assert.equal(p.weight, '72'); assert.equal(p.height, '170'); assert.equal(p.pesoData, '2026-03-05'); assert.equal(p.medidas.length, 2);
});
test('fluxo do cadastro: mudar o peso guarda o antigo no histórico e o aviso de peso antigo usa a data da última medida', () => {
    const antigo = normalizarPaciente({ name: 'Ana', weight: '70', pesoData: '2025-01-10' });
    const novo = { ...antigo, weight: '75' };
    const p = normalizarPaciente({ ...novo, ...atualizarDatasMedidas(antigo, novo, '2026-12-05') });
    assert.deepEqual(p.medidas.map((m) => [m.data, m.peso]), [['2026-12-05', '75'], ['2025-01-10', '70']]);
    assert.equal(avisoPesoAntigo(p, new Date(2026, 11, 5)), '');
    assert.match(avisoPesoAntigo(antigo, new Date(2026, 11, 5)), /há 22 meses/);
});
test('IMC', () => { assert.equal(imc('70', '170'), '24,2'); assert.equal(imc('', '170'), ''); assert.equal(imc('70,5', '170'), '24,4'); });

test('registro sem data com o mesmo valor ganha a data informada depois (sem duplicar)', () => {
    const a = sincronizarMedidas({ weight: '8,5' });                       // normalizado antes de a data existir
    const b = sincronizarMedidas({ ...a, weight: '8,5', pesoData: '2026-12-05' });
    assert.deepEqual(b.medidas.map((m) => [m.data, m.peso]), [['2026-12-05', '8,5']]);
    assert.equal(b.pesoData, '2026-12-05');
});
