import test from 'node:test';
import assert from 'node:assert/strict';
import { gruposDeIncidencias, ajustarCodigoPorIncidencias, alertaContraste, extrasDoPedido } from './examesImagemRegras.js';
import { IMAGEM_CATALOGO } from '../data/examesImagemTuss.js';

const grupos = gruposDeIncidencias(IMAGEM_CATALOGO);
const torax2 = () => { const e = IMAGEM_CATALOGO.find(x => x[0] === '40805026'); return { modality: 'RX', bodyPart: e[1].replace(/^RX\s*-\s*/, ''), tuss: e[0], sus: e[2], susNome: e[3], side: 'N/A', incidences: [] }; };

test('grupos: tórax tem 1 a 4 incidências; crânio 2 a 4', () => {
  assert.deepEqual(grupos.get('torax').map(x => x.n), [1, 2, 3, 4]);
  assert.deepEqual(grupos.get('cranio').map(x => x.n), [2, 3, 4]);
});
test('tórax: marcar 3 incidências troca para o código de 3', () => {
  const r = ajustarCodigoPorIncidencias({ ...torax2(), incidences: ['PA', 'Perfil', 'Oblíqua'] }, grupos);
  assert.equal(r.trocou, true); assert.equal(r.exame.tuss, '40805034'); assert.equal(r.exame.bodyPart, 'Tórax - 3 incidências'); assert.equal(r.aviso, '');
});
test('mesmo número: não troca; nenhuma marcada: não mexe', () => {
  assert.equal(ajustarCodigoPorIncidencias({ ...torax2(), incidences: ['PA', 'Perfil'] }, grupos).trocou, false);
  assert.equal(ajustarCodigoPorIncidencias(torax2(), grupos).exame.tuss, '40805026');
});
test('sem código para o número: mantém e avisa (coluna dorsal só tem 2 e 4)', () => {
  const e = IMAGEM_CATALOGO.find(x => x[1] === 'RX - Coluna dorsal - 2 incidências');
  const ex = { modality: 'RX', bodyPart: 'Coluna dorsal - 2 incidências', tuss: e[0], incidences: ['PA', 'Perfil', 'AP'] };
  const r = ajustarCodigoPorIncidencias(ex, grupos);
  assert.equal(r.trocou, false); assert.equal(r.exame.tuss, e[0]); assert.match(r.aviso, /3 incidências.*existem: 2, 4/);
});
test('exame que não é de grupo ou sem código: intacto', () => {
  assert.equal(ajustarCodigoPorIncidencias({ modality: 'RX', bodyPart: 'Joelho', incidences: ['AP'] }, grupos).trocou, false);
  assert.equal(ajustarCodigoPorIncidencias({ modality: 'TC', bodyPart: 'Tórax', tuss: '1', incidences: ['AP'] }, grupos).trocou, false);
});
test('alerta de contraste: iodo, gadolínio, genérico; frutos do mar não contam', () => {
  const iod = { contrast: 'com', contrastType: 'Iodado EV' };
  assert.match(alertaContraste('Dipirona, Contraste iodado', iod), /iodo/);
  assert.match(alertaContraste('Iodo', { contrast: 'com', contrastType: '' }), /tipo de contraste não foi escolhido/);
  assert.equal(alertaContraste('Contraste iodado', { contrast: 'com', contrastType: 'Gadolínio EV' }), '');
  assert.match(alertaContraste('Gadolínio', { contrast: 'com-sem', contrastType: 'Gadolínio EV' }), /gadolínio/);
  assert.match(alertaContraste('contraste', { contrast: 'com', contrastType: 'Gadolínio EV' }), /contraste/);
  assert.equal(alertaContraste('Frutos do mar', iod), '');
  assert.equal(alertaContraste('Contraste iodado', { contrast: 'sem' }), '');
  assert.equal(alertaContraste('Nega', iod), '');
});
test('extras do pedido', () => {
  assert.deepEqual(extrasDoPedido({ urgencia: 'urgente', observacaoGeral: 'Jejum de 4 h' }), ['URGENTE', 'Observação: Jejum de 4 h']);
  assert.deepEqual(extrasDoPedido({ urgencia: 'rotina' }), []);
});
