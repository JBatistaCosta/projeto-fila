import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlAbas, abasVisiveis, abaValida } from './AbasClinicaView.js';

test('Acessos só aparece para o administrador', () => {
    assert.ok(!abasVisiveis({ souAdmin: false }).some((a) => a.id === 'acessos'));
    assert.ok(abasVisiveis({ souAdmin: true }).some((a) => a.id === 'acessos'));
    assert.ok(!htmlAbas({ souAdmin: false }).includes('data-aba="acessos"'));
});
test('aba ativa marcada, só uma na ordem do teclado, selo da fila', () => {
    const h = htmlAbas({ ativa: 'pacientes', contagens: { agenda: 3 } });
    assert.match(h, /data-aba="pacientes" aria-selected="true" tabindex="0"/); assert.match(h, /data-aba="agenda" aria-selected="false" tabindex="-1"/);
    assert.match(h, /ab-n[^>]*>3</); assert.ok(!htmlAbas({ contagens: { agenda: 0 } }).includes('ab-n'));
    assert.equal((h.match(/role="tab"/g) || []).length, 5);
});
test('aba inválida ou proibida volta para a Agenda', () => {
    assert.equal(abaValida('acessos', { souAdmin: false }), 'agenda'); assert.equal(abaValida('acessos', { souAdmin: true }), 'acessos');
    assert.equal(abaValida('xx', {}), 'agenda'); assert.equal(abaValida('salas', {}), 'salas');
});
test('Caixa só para admin e atendente (financeiro)', () => {
    assert.ok(!abasVisiveis({}).some((a) => a.id === 'caixa'));
    assert.ok(abasVisiveis({ souFinanceiro: true }).some((a) => a.id === 'caixa'));
    assert.ok(!abasVisiveis({ souAdmin: true }).some((a) => a.id === 'caixa'), 'superadmin sem vínculo não lê o caixa');
    assert.equal(abaValida('caixa', {}), 'agenda'); assert.equal(abaValida('caixa', { souFinanceiro: true }), 'caixa');
});
