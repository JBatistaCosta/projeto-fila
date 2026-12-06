import test from 'node:test';
import assert from 'node:assert/strict';
import { equivalenciasDoTexto, lerEntrada, analisarApresentacao } from './apresentacaoBula.js';
import { converterLiquido } from './dosePorApresentacao.js';
import { extrairPosologiasDeSecoes } from './posologiaBula.js';

test('equivalência gota↔mL escrita na bula', () => {
    assert.equal(equivalenciasDoTexto('Cada mL (20 gotas) contém 500 mg').gotas_por_ml, 20);
    assert.equal(equivalenciasDoTexto('1 mL = 20 gotas').gotas_por_ml, 20);
    assert.equal(equivalenciasDoTexto('20 gotas = 1 mL').gotas_por_ml, 20);
    assert.equal(equivalenciasDoTexto('1 gota equivale a 25 mg').mg_por_gota, 25);
    assert.equal(equivalenciasDoTexto('sem nada').gotas_por_ml, null);
    assert.ok(equivalenciasDoTexto('1 mL = 20 gotas. 1 mL = 15 gotas').ambigua);
});

test('solução oral gotas ≠ solução oral com seringa dosadora (acessório não é recipiente)', () => {
    const g = lerEntrada('Solução oral (gotas) 500 mg/mL: frasco gotejador de 10 mL.');
    assert.equal(g.unidade_dose, 'gotas'); assert.equal(g.recipiente, 'frasco gotejador');
    const m = lerEntrada('Solução oral 50 mg/mL: frasco de 100 mL acompanhado de seringa dosadora.');
    assert.equal(m.unidade_dose, 'mL'); assert.deepEqual(m.acessorios, ['seringa dosadora']); assert.equal(m.recipiente, 'frasco');
    const eq = lerEntrada('Solução oral 500 mg/mL: cada mL (20 gotas) contém 500 mg, frasco com seringa dosadora.');
    assert.equal(eq.unidade_dose, 'mL'); // "(20 gotas)" é equivalência, não forma
});

test('mg em mL ou gotas só com a equivalência da bula', () => {
    assert.equal(converterLiquido('vo 500 mg 6/6h', { unidade: 'gotas', mg_ml: 500, gotas_por_ml: 20 }).comando, 'vo 20 gotas 6/6h');
    assert.equal(converterLiquido('vo 500 mg 6/6h', { unidade: 'gotas', mg_ml: 500, gotas_por_ml: null }), null);
    assert.equal(converterLiquido('vo 25 mg 6/6h', { unidade: 'mL', mg_ml: 50, gotas_por_ml: null }).comando, 'vo 0,5 ml 6/6h');
    assert.equal(converterLiquido('vo 10 mg/kg 6/6h', { unidade: 'mL', mg_ml: 50 }), null);
});

test('leitor: gotas, mL e sem equivalência', () => {
    const doseSec = (t) => ({ title: 'COMO DEVO USAR ESTE MEDICAMENTO?', text: t });
    const a = extrairPosologiasDeSecoes([{ title: 'APRESENTAÇÕES', text: 'Solução oral (gotas) 500 mg/mL: frasco gotejador de 10 mL. Cada mL (20 gotas) contém 500 mg.' }, doseSec('Adultos: 500 mg a cada 6 horas.')], { nome: 'D gotas' });
    assert.match(a[0].comando, /20 gotas/);
    const b = extrairPosologiasDeSecoes([{ title: 'APRESENTAÇÕES', text: 'Solução oral 50 mg/mL: frasco de 100 mL com seringa dosadora.' }, doseSec('Crianças: 25 mg a cada 6 horas.')], { nome: 'D xarope' });
    assert.match(b[0].comando, /0,5 ml/);
    const c = extrairPosologiasDeSecoes([{ title: 'APRESENTAÇÕES', text: 'Solução oral (gotas) 500 mg/mL: frasco gotejador de 10 mL.' }, doseSec('Adultos: 500 mg a cada 6 horas.')], { nome: 'D gotas' });
    assert.match(c[0].comando, /500 mg/);
});

test('várias concentrações líquidas: não converte', () => {
    const a = analisarApresentacao('X', [{ title: 'APRESENTAÇÕES', text: 'Solução oral 50 mg/mL. Solução oral 500 mg/mL.' }]);
    assert.equal(a.conversaoLiquida, null);
});

test('via declarada no cabeçalho e composição', async () => {
  const { viaDeclarada, composicaoDaBula, analisarApresentacao } = await import('./apresentacaoBula.js');
  const secs = [{ title: 'IDENTIFICAÇÃO DO MEDICAMENTO', text: 'FORMA FARMACÊUTICA E APRESENTAÇÃO: Comprimido revestido de 500 mg. Embalagem com 3 comprimidos.\nUSO ORAL\nUSO ADULTO' }];
  assert.deepEqual(viaDeclarada(secs), ['oral']);
  const iv = [{ title: 'IDENTIFICAÇÃO', text: 'Solução injetável 10 mg/mL.\nVIA INTRAVENOSA\nUSO ADULTO' }];
  assert.deepEqual(viaDeclarada(iv), ['intravenosa']);
  const comp = [{ title: 'COMPOSIÇÃO', text: 'Cada comprimido contém: dipirona 500 mg. Excipientes: celulose.' }];
  assert.ok(composicaoDaBula(comp));
  assert.ok(analisarApresentacao('Dipirona', comp));
});

test('número por extenso entre parênteses não vira pendência', () => {
  const secs = [{ title: '6. COMO DEVO USAR ESTE MEDICAMENTO?', text: 'A dose usual é de 1 (um) comprimido de 100 mg por via oral a cada 12 (doze) horas.' }];
  const r = extrairPosologiasDeSecoes(secs, { nome: 'Teste (Comprimido 100 mg)' });
  assert.ok(r.length >= 1);
  assert.ok(!r.some((x) => /não entendi: \((um|doze)\)|não entendi: (um|doze)\b/.test((x.avisos || []).concat(x.desconhecidos || []).join(' '))));
  assert.match(r[0].comando, /12|8\/8|12\/12/);
});

test('Tylenol Gotas: faixa de gotas por mL e mg/gota escritos na composição', () => {
  const secs = [{ title: 'IDENTIFICAÇÃO DO MEDICAMENTO', text: 'TYLENOL® Gotas\nparacetamol\nSolução oral\nAPRESENTAÇÕES\nSolução oral em frasco com 15 mL, contendo 200 mg/mL de paracetamol.\nUSO ADULTO E PEDIÁTRICO\nUSO ORAL\nCOMPOSIÇÃO\nCada mL (14 a 16 gotas) de TYLENOL® Gotas contém:\nparacetamol 200 mg (13,3 mg/gota)\nexcipiente q.s.p. 1 ml' }];
  const a = analisarApresentacao('Tylenol Gotas', secs);
  assert.deepEqual(a.equivalencia.gotas_faixa, [14, 16]);
  assert.equal(a.equivalencia.gotas_por_ml, null); // faixa não vira número único
  assert.equal(a.equivalencia.mg_por_gota, 13.3);
  assert.equal(a.conversaoLiquida.unidade, 'gotas');
  assert.equal(a.conversaoLiquida.mg_ml, 200);
  assert.equal(converterLiquido('200 mg', a.conversaoLiquida).comando, '15 gotas');
});

test('faixa de gotas por mL sem mg/gota: usa o valor médio', () => {
  const secs = [{ title: 'IDENTIFICAÇÃO DO MEDICAMENTO', text: 'Teste Gotas\nAPRESENTAÇÕES\nSolução oral (gotas) 100 mg/mL\nUSO ORAL\nCOMPOSIÇÃO\nCada mL (14 a 16 gotas) contém:\nsubstância 100 mg\nexcipiente q.s.p. 1 ml' }];
  const a = analisarApresentacao('Teste Gotas', secs);
  assert.equal(a.conversaoLiquida.gotas_por_ml, 15);
  assert.deepEqual(a.conversaoLiquida.gotas_faixa, [14, 16]);
  const r = converterLiquido('100 mg', a.conversaoLiquida);
  assert.equal(r.comando, '15 gotas');
  assert.match(r.nota, /média da faixa 14 a 16/);
});

test('gotas como unidade de dose: "Gotas" no nome da bula não apaga "gotas" da frase', () => {
  const secs = [{ title: '6. COMO DEVO USAR ESTE MEDICAMENTO?', text: 'Tome 20 gotas por via oral a cada 6 horas.' }];
  const r = extrairPosologiasDeSecoes(secs, { nome: 'Tylenol Gotas' });
  assert.equal(r[0].comando, '20 gotas vo 6/6h');
  assert.equal(r[0].frase, 'Tomar 20 gotas por via oral, de 6/6 horas.');
  // a marca continua sendo tirada da frase
  const r2 = extrairPosologiasDeSecoes([{ title: '6. COMO DEVO USAR ESTE MEDICAMENTO?', text: 'Tome Tylenol 2 gotas por via oral a cada 6 horas.' }], { nome: 'Tylenol Gotas' });
  assert.match(r2[0].comando, /^2 gotas vo 6\/6h$/);
});

test('"a partir de 6 meses" vira faixa de idade (não "por 6 meses")', () => {
  const secs = [{ title: '6. COMO DEVO USAR ESTE MEDICAMENTO?', text: 'Crianças a partir de 6 meses: 1 gota/Kg de peso, em intervalos de 6 a 8 horas.' }];
  const r = extrairPosologiasDeSecoes(secs, { nome: 'Tylenol Gotas' });
  assert.equal(r[0].faixa.cond.op, '>=');
  assert.equal(r[0].faixa.cond.value, 0.5);
  assert.equal(r[0].label, 'a partir de 6 meses');
  assert.doesNotMatch(r[0].frase, /por 6 meses/);
});

// ── Vários produtos/concentrações do mesmo medicamento (ex.: Mounjaro, 6 canetas de 2,5 a 15 mg) ──
const MOUNJARO = [{ title: 'Bula', text: `IDENTIFICAÇÃO DO MEDICAMENTO
Mounjaro
tirzepatida
Injetável 2,5 mg, 5 mg, 7,5 mg, 10 mg, 12,5 mg ou 15 mg
FORMA FARMACÊUTICA E APRESENTAÇÃO:
Solução injetável
Embalagem com 4 canetas aplicadoras de 0,5 mL. Caneta de uso único.
VIA SUBCUTÂNEA
USO ADULTO
COMPOSIÇÃO:
Cada caneta de Mounjaro 2,5 mg contém:
tirzepatida | 2,5 mg | excipiente q.s.p. | 0,5 mL
Cada caneta de Mounjaro 15 mg contém:
tirzepatida | 15 mg | excipiente q.s.p. | 0,5 mL
INFORMAÇÕES TÉCNICAS AOS PROFISSIONAIS DE SAÚDE` }];

test('várias concentrações em canetas: lista todas, sem converter e sem confundir com comprimido', async () => {
    const { analisarApresentacao, resumoDaAnalise } = await import('./apresentacaoBula.js');
    const a = analisarApresentacao('Mounjaro', MOUNJARO);
    assert.deepEqual(a.varias.mgs, [2.5, 5, 7.5, 10, 12.5, 15]);
    assert.equal(a.varias.volume_ml, 0.5);
    assert.equal(a.varias.por_embalagem, 4);
    assert.equal(a.conversaoLiquida, null);
    assert.deepEqual(a.via_declarada, ['subcutânea']);
    const r = resumoDaAnalise(a);
    assert.match(r, /6 concentrações: 2,5 · 5 · 7,5 · 10 · 12,5 · 15 mg \(canetas de 0,5 mL, 4 por embalagem\)/);
    assert.match(r, /via declarada no cabeçalho: subcutânea/);
});

test('uma só concentração não vira "várias"', async () => {
    const { analisarApresentacao } = await import('./apresentacaoBula.js');
    assert.equal(analisarApresentacao('Teste', [{ title: 'Apresentações', text: 'Comprimido 25 mg' }]).varias, null);
});
