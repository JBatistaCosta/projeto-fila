import test from 'node:test';
import assert from 'node:assert/strict';
import { mascaraCep, cepValido, normalizarEndereco, temEndereco, validarEndereco, enderecoEmLinha, ruaDoLocal } from './enderecoMedico.js';

test('CEP: máscara, colar formatado, validação', () => {
  assert.equal(mascaraCep('62170000'), '62170-000');
  assert.equal(mascaraCep('62170-000'), '62170-000');
  assert.equal(mascaraCep('621'), '621');
  assert.equal(mascaraCep('62170-0001234'), '62170-000');
  assert.equal(cepValido('62170-000'), true); assert.equal(cepValido('6217'), false);
});
test('normalizar: só campos conhecidos, CEP em números, UF maiúscula', () => {
  const e = normalizarEndereco({ cep: '62170-000', logradouro: '  Rua  X ', uf: 'ce', lixo: 'x' });
  assert.deepEqual(e, { cep: '62170000', logradouro: 'Rua X', numero: '', complemento: '', bairro: '', cidade: '', uf: 'CE', referencia: '', ibge: '' });
  assert.equal(temEndereco({}), false); assert.equal(temEndereco({ bairro: 'Centro' }), true);
});
test('validar só confere o formato do que foi preenchido', () => {
  assert.deepEqual(validarEndereco({}), []);
  assert.deepEqual(validarEndereco({ cep: '6217', uf: 'C' }), ['CEP deve ter 8 números.', 'UF deve ter 2 letras (ex.: CE).']);
  assert.deepEqual(validarEndereco({ cep: '62170-000', uf: 'ce' }), []);
});
test('linha montada', () => {
  assert.equal(enderecoEmLinha({ logradouro: 'Rua João Ribeiro Campos', numero: '483', complemento: 'sala 2', bairro: 'Centro', cidade: 'Mucambo', uf: 'ce', cep: '62170000', referencia: 'perto da praça' }),
    'Rua João Ribeiro Campos, 483, sala 2 — Centro — Mucambo/CE — CEP 62170-000 — ref.: perto da praça');
  assert.equal(enderecoEmLinha({}), '');
  assert.equal(enderecoEmLinha({ logradouro: 'LAGES DO AÇUDE, S/N, BAIRRO: VILA' }), 'LAGES DO AÇUDE, S/N, BAIRRO: VILA');   // texto antigo posto na rua: sai igual
});
test('rua do local: sem cidade, UF e CEP', () => {
  assert.equal(ruaDoLocal({ logradouro: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'X', uf: 'CE', cep: '62170000' }), 'Rua A, 10 — Centro');
});
