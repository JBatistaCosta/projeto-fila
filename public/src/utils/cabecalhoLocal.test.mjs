// Rodar com: node --test public/src/utils/cabecalhoLocal.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { linhasEmitente } from './cabecalhoLocal.js';

test('unidade (sem semPadroes) fica exatamente como era: sem CEP, sem CNES, um telefone', () => {
    const r = linhasEmitente({ endereco: 'Rua A', cidade: 'Santos', uf: 'SP', contato1: '1', contato2: '2', cep: '11000000', cnes: '1234567' });
    assert.equal(r.endereco, 'Rua A - Santos - SP');
    assert.equal(r.contato, '1');
    assert.equal(r.cnes, '');
});

test('médico sem unidade: CEP, dois telefones com WhatsApp e CNES', () => {
    const r = linhasEmitente({ semPadroes: true, endereco: 'Rua A, 10', cidade: 'Mucambo', uf: 'CE', cep: '62170000', contato1: '(88) 99999-0000', contato1Whats: true, contato2: '(88) 3000-0000', cnes: '1234567' });
    assert.equal(r.endereco, 'Rua A, 10 - Mucambo - CE, CEP 62170-000');
    assert.equal(r.contato, '(88) 99999-0000 (WhatsApp) / (88) 3000-0000');
    assert.equal(r.cnes, '1234567');
});
