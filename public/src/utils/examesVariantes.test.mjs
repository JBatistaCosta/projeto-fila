import test from 'node:test';
import assert from 'node:assert/strict';
import { alternativas, expandirImagem, chaveBusca } from './examesVariantes.js';
import { IMAGEM_CATALOGO } from '../data/examesImagemTuss.js';

test('alternativas simples e com vírgula/sufixo', () => {
  assert.deepEqual(alternativas('Mão ou quirodáctilo'), ['Mão', 'Quirodáctilo']);
  assert.deepEqual(alternativas('Crânio ou sela túrcica ou órbitas'), ['Crânio', 'Sela túrcica', 'Órbitas']);
  assert.deepEqual(alternativas('Orelha, mastóides ou rochedos - bilateral'), ['Orelha - bilateral', 'Mastóides - bilateral', 'Rochedos - bilateral']);
  assert.deepEqual(alternativas('Incidência adicional de crânio ou face'), ['Incidência adicional de crânio', 'Incidência adicional de face']);
  assert.deepEqual(alternativas('Laringe ou hipofaringe ou pescoço (partes moles)'), ['Laringe', 'Hipofaringe', 'Pescoço (partes moles)']);
  assert.deepEqual(alternativas('Retroperitônio (grandes vasos ou adrenais)'), ['Retroperitônio (grandes vasos)', 'Retroperitônio (adrenais)']);
});

test('substantivo comum e frases que não devem ser divididas', () => {
  assert.deepEqual(alternativas('Coluna cervical ou dorsal ou lombar'), ['Coluna cervical', 'Coluna dorsal', 'Coluna lombar']);
  assert.deepEqual(alternativas('Coluna cervical ou dorsal ou lombo-sacra (até 3 segmentos)'), ['Coluna cervical', 'Coluna dorsal', 'Coluna lombo-sacra (até 3 segmentos)']);
  assert.deepEqual(alternativas('Ampliação ou magnificação de lesão mamária'), []);
  assert.deepEqual(alternativas('Obstétrica 1º trimestre com punção: biópsia ou aspirativa'), []);
  assert.deepEqual(alternativas('Reconstrução tridimensional de qualquer órgão ou estrutura - acrescentar ao exame de base'), []);
});

test('não divide quando "ou" faz parte da definição', () => {
  assert.deepEqual(alternativas('Abreugrafia 35 ou 70 mm'), []);
  assert.deepEqual(alternativas('Transvaginal para controle de ovulação (3 ou mais exames)'), []);
  assert.deepEqual(alternativas('Cintilografia das glândulas salivares com ou sem estímulo'), []);
  assert.deepEqual(alternativas('Tórax'), []);
});

test('expandir: mesmo código, itens distintos; sem prefixo de modalidade não mexe', () => {
  const r = expandirImagem([['40801128', 'RX - Adenóides ou cavum', '0204010012', 'X', 'RX'], ['40902021', 'Ecodopplercardiograma ou outro', '', '', 'USG']]);
  assert.equal(r.length, 3);
  assert.deepEqual(r.slice(0, 2).map((x) => [x[0], x[1]]), [['40801128', 'RX - Adenóides'], ['40801128', 'RX - Cavum']]);
  assert.equal(r[2][1], 'Ecodopplercardiograma ou outro');
});

test('busca pelo nome completo e por sinônimos', () => {
  const k = chaveBusca(['41001010', 'TC - Sela túrcica', '0206010079', '', 'TC', '', 'TC - Crânio ou sela túrcica ou órbitas']);
  for (const q of ['tomografia computadorizada de sela turcica', 'tc de sela', 'tomografia cranio', 'tc orbitas']) assert.ok(q.split(' ').every((p) => k.includes(p)), q);
});

test('catálogo real: cada TUSS mantém o código SUS e há alternativas novas', () => {
  const novo = expandirImagem(IMAGEM_CATALOGO);
  assert.ok(novo.length > IMAGEM_CATALOGO.length);
  const porTuss = new Map(IMAGEM_CATALOGO.map((e) => [e[0], e]));
  for (const e of novo) assert.equal(e[2], porTuss.get(e[0])[2], e[0]);
  assert.ok(novo.some((e) => e[1] === 'TC - Sela túrcica'));
  const cranio = novo.filter((e) => e[0] === '41001010').map((e) => e[1]);
  assert.deepEqual(cranio, ['TC - Crânio', 'TC - Sela túrcica', 'TC - Órbitas']);
});

test('sinônimos da modalidade no catálogo real: RNM/RM/ressonância, USG/ultrassonografia, RX/raio x/radiografia', () => {
  const idx = expandirImagem(IMAGEM_CATALOGO).map((e) => ({ e, k: chaveBusca(e) }));
  const acha = (q) => idx.filter((x) => q.split(' ').every((p) => x.k.includes(p))).map((x) => x.e);
  const mesmos = (qs, filtro) => { const lis = qs.map((q) => acha(q).filter(filtro).map((e) => e[1] + '|' + e[0]).sort().join(';')); assert.ok(lis[0].length > 0, qs[0]); lis.forEach((l) => assert.equal(l, lis[0], qs.join(' / '))); };
  mesmos(['ressonancia cranio', 'rnm cranio', 'rm cranio', 'ressonancia magnetica cranio'], (e) => e[4] === 'RNM');
  mesmos(['ultrassonografia abdome', 'usg abdome', 'us abdome', 'ultrassom abdome'], (e) => e[4] === 'USG');
  mesmos(['radiografia torax', 'rx torax', 'raio x torax', 'raio-x torax'], (e) => e[4] === 'RX');
  mesmos(['tomografia cranio', 'tc cranio'], (e) => e[4] === 'TC');
});
