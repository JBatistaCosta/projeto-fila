import test from 'node:test';
import assert from 'node:assert/strict';
import { termoAtual, aplicarCid, sugerirJustificativa, nomeCidSuave } from './cidPedido.js';

test('termoAtual pega só o que vem depois da última vírgula', () => {
  assert.equal(termoAtual('J18.9 - Pneumonia, pneu'), 'pneu');
  assert.equal(termoAtual('  j18 '), 'j18');
  assert.equal(termoAtual(''), '');
});
test('aplicarCid troca o trecho digitado e mantém os anteriores', () => {
  assert.equal(aplicarCid('pneu', { code: 'J18.9', name: 'Pneumonia não especificada' }), 'J18.9 - Pneumonia não especificada');
  assert.equal(aplicarCid('J18.9 - Pneumonia, R05', { code: 'R05', name: 'Tosse' }), 'J18.9 - Pneumonia, R05 - Tosse');
  assert.equal(aplicarCid('', { code: 'R05' }), 'R05');
});
test('justificativa sugerida', () => {
  assert.equal(sugerirJustificativa({ name: 'Pneumonia não especificada' }), 'Investigação de pneumonia não especificada');
  assert.equal(sugerirJustificativa({}), '');
});

test('nome do CID em MAIÚSCULAS vira caixa de frase', () => {
  assert.equal(nomeCidSuave('ACHADOS ANORMAIS, DE EXAMES'), 'Achados anormais, de exames');
  assert.equal(nomeCidSuave('Pneumonia não especificada'), 'Pneumonia não especificada');
  assert.equal(sugerirJustificativa({ name: 'ACHADOS ANORMAIS DE EXAME' }), 'Investigação de achados anormais de exame');
  assert.equal(aplicarCid('', { code: 'R91', name: 'ACHADOS ANORMAIS' }), 'R91 - Achados anormais');
});
