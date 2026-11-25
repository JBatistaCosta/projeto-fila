import test from 'node:test';
import assert from 'node:assert/strict';
import { lerTabela, montarInfo } from './importarSigtap.mjs';

const dir = new URL('../tests/fixtures/sigtap', import.meta.url).pathname;

test('lê tabelas de largura fixa e marca APAC', () => {
  const procedimentos = lerTabela(dir, 'tb_procedimento');
  assert.equal(procedimentos[0].NO_PROCEDIMENTO, 'HEMOGRAMA COMPLETO');
  const { info, sumiram } = montarInfo({
    procedimentos, registros: lerTabela(dir, 'tb_registro'),
    relacoes: lerTabela(dir, 'rl_procedimento_registro'), codigos: ['0202020380', '0205020097', '9999999999'],
  });
  assert.equal(info['0202020380'].apac, false);
  assert.equal(info['0205020097'].apac, true);
  assert.equal(info['0202020380'].sa, 2.73);
  assert.deepEqual(sumiram, ['9999999999']);
});
