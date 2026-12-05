// Rodar com: node --test public/src/utils/dadosSus.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { dadosPacienteSus, documentoPadraoLme, faltandoPacienteApac } from './dadosSus.js';
import { montarApac } from './apac.js';

const cad = { cpf: '123.456.789-09', cns: '700 0000 0000 0005', nomeMae: 'Maria', telefone: '(88) 99999-0000', contatoNome: 'João', contatoTelefone: '(88) 98888-0000',
    enderecoDet: { logradouro: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Mucambo', uf: 'ce', cep: '62170-000', ibge: '2309706' } };

test('lê CPF, CNS, mãe, telefones e o endereço em campos do cadastro', () => {
    const d = dadosPacienteSus(cad);
    assert.equal(d.cpf, '12345678909'); assert.equal(d.cns, '700000000000005'); assert.equal(d.mae, 'Maria');
    assert.equal(d.endereco, 'Rua A, 10 — Centro'); assert.equal(d.municipio, 'Mucambo'); assert.equal(d.uf, 'CE'); assert.equal(d.cep, '62170000'); assert.equal(d.ibge, '2309706');
    assert.equal(d.responsavel, 'João'); assert.equal(d.telefoneResp, '(88) 98888-0000');
});
test('cadastro antigo (só a linha de endereço): usa a linha e não inventa município, UF nem CEP', () => {
    const d = dadosPacienteSus({ address: 'Rua Velha, 5' });
    assert.equal(d.endereco, 'Rua Velha, 5'); assert.equal(d.municipio, ''); assert.equal(d.uf, ''); assert.equal(d.cep, '');
});
test('documento do LME: CPF; sem CPF, CNS', () => {
    assert.equal(documentoPadraoLme({ cpf: '1', cns: '2' }), 'CPF');
    assert.equal(documentoPadraoLme({ cpf: '', cns: '700000000000005' }), 'CNS');
    assert.equal(documentoPadraoLme({}), 'CPF');
});
test('APAC: avisa o que falta do paciente (CNS de 15 números, mãe, endereço, município, UF, CEP)', () => {
    const d = dadosPacienteSus(cad);
    const completo = montarApac({ paciente: { nome: 'Ana', cns: d.cns, mae: d.mae }, extras: { endereco: d.endereco, municipio: d.municipio, uf: d.uf, cep: d.cep, ibge: d.ibge } });
    assert.deepEqual(faltandoPacienteApac(completo), []);
    const vazio = montarApac({ paciente: { nome: 'Ana' } });
    assert.equal(faltandoPacienteApac(vazio).length, 7);
});
