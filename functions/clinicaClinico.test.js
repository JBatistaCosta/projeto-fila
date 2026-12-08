const test = require('node:test');
const assert = require('node:assert/strict');
const c = require('./clinicaClinico');

test('papéis: atendente e só-admin não leem nem gravam; técnico lê mas não grava', () => {
    assert.ok(!c.podeLer(['atendente']) && !c.podeLer(['admin']) && !c.podeEscrever(['admin']));
    assert.ok(c.podeLer(['tecnico_enf']) && !c.podeEscrever(['tecnico_enf']));
    assert.ok(c.podeEscrever(['admin', 'medico']) && c.podeEscrever(['enfermeiro']) && c.podeEscrever(['odonto']));
});
test('valida alergias: vazias somem, situação inválida vira ativa, texto limitado', () => {
    const { dados, erros } = c.validarClinico({ alergias: [{ substancia: '  Dipirona ' }, { substancia: '' }, { substancia: 'x'.repeat(200), situacao: 'zzz' }] });
    assert.deepEqual(erros, []); assert.equal(dados.alergias.length, 2);
    assert.equal(dados.alergias[0].substancia, 'Dipirona'); assert.equal(dados.alergias[1].substancia.length, 80); assert.equal(dados.alergias[1].situacao, 'ativa');
});
test('valida medidas: vírgula decimal, ordena pela data, rejeita impossíveis', () => {
    const ok = c.validarClinico({ medidas: [{ data: '2026-01-01', pesoKg: '70,5' }, { data: '2026-06-01', alturaCm: 170 }] });
    assert.deepEqual(ok.erros, []); assert.equal(ok.dados.medidas[0].data, '2026-06-01'); assert.equal(ok.dados.medidas[1].pesoKg, 70.5);
    for (const m of [{ data: '2026-13-40', pesoKg: 70 }, { data: '2026-01-01', pesoKg: 900 }, { data: '2026-01-01', alturaCm: 5 }, { data: '2026-01-01' }]) assert.ok(c.validarClinico({ medidas: [m] }).erros.length, JSON.stringify(m));
});
test('temAlergia: só ativa ou latente conta', () => {
    assert.ok(c.temAlergia([{ situacao: 'latente' }])); assert.ok(!c.temAlergia([{ situacao: 'resolvida' }])); assert.ok(!c.temAlergia([]));
});
