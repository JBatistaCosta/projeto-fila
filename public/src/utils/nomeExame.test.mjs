import test from 'node:test';
import assert from 'node:assert/strict';
import { nomeCompletoExame, textoContraste } from './nomeExame.js';

test('nome completo por modalidade', () => {
  assert.equal(nomeCompletoExame({ modality: 'TC', bodyPart: 'Tórax' }), 'Tomografia computadorizada de tórax');
  assert.equal(nomeCompletoExame({ modality: 'RNM', bodyPart: 'Crânio (encéfalo)' }), 'Ressonância magnética de crânio (encéfalo)');
  assert.equal(nomeCompletoExame({ modality: 'RX', bodyPart: 'Tórax PA' }), 'Radiografia de tórax PA');
  assert.equal(nomeCompletoExame({ modality: 'TC', bodyPart: 'Angiotomografia de aorta torácica' }), 'Angiotomografia de aorta torácica');
  assert.equal(nomeCompletoExame({ modality: 'ECG', bodyPart: 'ECG convencional' }), 'ECG convencional');
});
test('contraste: TC e RM sempre dizem; outros só com contraste', () => {
  assert.equal(textoContraste({ modality: 'TC' }), 'Sem contraste');
  assert.equal(textoContraste({ modality: 'RNM', contrast: 'com-sem' }), 'Com e sem contraste');
  assert.equal(textoContraste({ modality: 'RX' }), '');
  assert.equal(textoContraste({ modality: 'USG', contrast: 'com' }), 'Com contraste');
});
