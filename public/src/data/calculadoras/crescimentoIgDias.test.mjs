import { test } from 'node:test';
import assert from 'node:assert/strict';
import calc from './crescimento-oms.js';

const base = { sexo: 'M', nascimento: '2026-01-01', dataMedida: '2026-04-11', peso: '5' };   // 100 dias de vida
const idade = (v) => calc.extras(v).find((e) => e.rotulo === 'Idade corrigida usada nas curvas')?.texto;

test('IG ao nascer com dias: 32 semanas e 4 dias (228 dias) faltavam 52 dias para o termo', () => {
    // 100 dias - 52 = 48 dias = 1 mês e 17 dias (mês de 30,4375)
    assert.match(idade({ ...base, igNascer: '32', igDias: '4' }), /1 mês e 18 dias \(nasceu com 32 semanas e 4 dias\)/);
});
test('36 semanas e 6 dias ainda é pré-termo (258 dias < 259); 37+0 não corrige', () => {
    assert.ok(idade({ ...base, igNascer: '36', igDias: '6' }));
    assert.equal(idade({ ...base, igNascer: '37', igDias: '0' }), undefined);
    assert.equal(idade({ ...base, igNascer: '36', igDias: '6' }) !== undefined, true);
});
test('sem dias o resultado é o de antes (semanas completas)', () => {
    assert.match(idade({ ...base, igNascer: '32' }), /nasceu com 32 semanas\)/);
});
