import test from 'node:test';
import assert from 'node:assert/strict';
import { codigoSigtap, listarCids, escolherProcedimentos, montarApac, MAX_SECUNDARIOS } from './apac.js';

test('código SIGTAP: 10 dígitos, completa zeros, recusa lixo', () => {
  assert.equal(codigoSigtap('0206020031'), '0206020031');
  assert.equal(codigoSigtap('206020031'), '0206020031');
  assert.equal(codigoSigtap('abc'), '');
  assert.equal(codigoSigtap('12345678901'), '');
});

test('CIDs de texto livre', () => {
  assert.deepEqual(listarCids('R91 - Achados anormais, J18.9 - Pneumonia'), [{ code: 'R91', name: 'Achados anormais' }, { code: 'J18.9', name: 'Pneumonia' }]);
  assert.deepEqual(listarCids(''), []);
  assert.equal(listarCids('c34.1')[0].code, 'C34.1');
});

test('procedimentos: só com código SUS, principal escolhido, máximo de 5 secundários', () => {
  const ex = (n, sus, tuss) => ({ bodyPart: 'E' + n, sus, susNome: 'NOME ' + n, tuss });
  const lista = [ex(1, '0206020031', 't1'), ex(2, '', 't2'), ex(3, '0206010079', 't3'), ex(4, '0204030153', 't4'), ex(5, '0205020097', 't5'), ex(6, '0206030010', 't6'), ex(7, '0207010013', 't7'), ex(8, '0208010020', 't8')];
  const r = escolherProcedimentos(lista);
  assert.equal(r.principal.codigo, '0206020031');
  assert.equal(r.secundarios.length, MAX_SECUNDARIOS);
  assert.equal(r.excedentes.length, 1);
  assert.equal(r.semCodigo.length, 1);
  const r2 = escolherProcedimentos(lista, { principalTuss: 't4' });
  assert.equal(r2.principal.codigo, '0204030153');
  assert.ok(!r2.secundarios.some((s) => s.codigo === '0204030153'));
  assert.equal(escolherProcedimentos([]).principal, null);
});

test('montarApac: sexo, CNS e CID principal/secundário', () => {
  const a = montarApac({
    paciente: { nome: 'Ana', cns: '707 4040 6252 2975 0', sexo: 'Feminino', nascimento: '1986-02-03' },
    procedimentos: { principal: { codigo: '0206020031', nome: 'TOMOGRAFIA', qtde: 0 }, secundarios: [] },
    cid: 'R91 - Achados anormais, J18.9 - Pneumonia', observacoes: 'texto',
    extras: { cep: '62-840-000', uf: 'ce', raca: 'Parda', raca2: 'x' },
  });
  assert.equal(a.paciente.sexo, 'F');
  assert.equal(a.paciente.cns, '707404062522975');
  assert.equal(a.paciente.cep, '62840000');
  assert.equal(a.paciente.uf, 'CE');
  assert.equal(a.paciente.raca, 'Parda');
  assert.equal(a.cidPrincipal, 'R91');
  assert.equal(a.cidSecundario, 'J18.9');
  assert.equal(a.diagnostico, 'Achados anormais');
  assert.equal(a.principal.qtde, 1);
});

test('procedimentos: mesmo código SUS em dois itens soma a quantidade', () => {
  const r = escolherProcedimentos([{ sus: '0206010079', susNome: 'TC CRANIO', tuss: 'a' }, { sus: '0206010079', susNome: 'TC CRANIO', tuss: 'a' }, { sus: '0204030153', tuss: 'b' }]);
  assert.equal(r.principal.qtde, 2);
  assert.equal(r.secundarios.length, 1);
});

test('APAC: TC/RM levam o contraste no nome do procedimento; códigos iguais só somam com o mesmo contraste', () => {
  const ex = (o) => ({ sus: '0207010064', susNome: 'RESSONANCIA MAGNETICA DE CRANIO', modality: 'RNM', ...o });
  const r = escolherProcedimentos([ex({ tuss: 'a' }), ex({ tuss: 'b', contrast: 'com' }), ex({ tuss: 'c' })]);
  assert.equal(r.principal.nome, 'RESSONANCIA MAGNETICA DE CRANIO - SEM CONTRASTE');
  assert.equal(r.principal.qtde, 2);
  assert.equal(r.secundarios[0].nome, 'RESSONANCIA MAGNETICA DE CRANIO - COM CONTRASTE');
  const rx = escolherProcedimentos([{ sus: '0204010010', susNome: 'RADIOGRAFIA DE TORAX', modality: 'RX' }]);
  assert.equal(rx.principal.nome, 'RADIOGRAFIA DE TORAX');
});
