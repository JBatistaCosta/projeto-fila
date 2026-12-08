import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as E from './clinicaExpediente.js';
const S = createRequire(import.meta.url)('../../../functions/clinicaAgenda.js');

test('paridade com o servidor: normalização do expediente e validação do bloqueio', () => {
    const I = (ini, fim) => ({ ini, fim });
    for (const e of [{}, null, { 1: [I(840, 1080), I(480, 720), I(700, 800), I(900, 100)], 2: 'x' }, { 0: [I(0, 1440)], 6: [I(1, 2), I(2, 3), I(3, 4), I(4, 5)] }])
        assert.deepEqual(E.normalizarExpediente(e), S.normalizarExpediente(e));
    const ok = { dia: '2026-12-10', alvo: 'sala', alvoId: 's1', inicioMin: 600, fimMin: 660, motivo: 'x' };
    for (const b of [ok, { ...ok, alvoId: '' }, { ...ok, fimMin: 600 }, { ...ok, alvo: 'x' }, { ...ok, dia: '10/12' }])
        assert.equal(E.validarBloqueio(b).length > 0, S.validarBloqueio(b).length > 0, JSON.stringify(b));
});
test('montar expediente: dois períodos, erros claros, vazios ignorados', () => {
    const r = E.montarExpediente({ 1: [['08:00', '12:00'], ['14:00', '18:00']], 2: [['', ''], ['', '']], 3: [['08:00', '']], 4: [['12:00', '08:00']], 5: [['08:00', '12:00'], ['11:00', '13:00']] });
    assert.deepEqual(r.expediente[1], [{ ini: 480, fim: 720 }, { ini: 840, fim: 1080 }]);
    assert.ok(!r.expediente[2]); assert.equal(r.erros.length, 3);
    assert.ok(r.erros.some((x) => /Quarta/.test(x)) && r.erros.some((x) => /Quinta/.test(x)) && r.erros.some((x) => /sobrepor/.test(x)));
});
test('texto do dia e bloqueios do dia', () => {
    const e = { 1: [{ ini: 480, fim: 720 }, { ini: 840, fim: 1080 }] };
    assert.equal(E.textoDia(e, '1'), '08:00–12:00 e 14:00–18:00'); assert.equal(E.textoDia(e, '2'), 'Fechado');
    const bl = [{ dia: 'a', inicioMin: 600 }, { dia: 'a', inicioMin: 500 }, { dia: 'b', inicioMin: 1 }, { dia: 'a', inicioMin: 1, ativo: false }];
    assert.deepEqual(E.bloqueiosDoDia(bl, 'a').map((b) => b.inicioMin), [500, 600]);
});
