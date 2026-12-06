import test from 'node:test';
import assert from 'node:assert/strict';
import { faseParaComando, faixaParaCondicao, itemEstruturadoParaSugestao } from './posologiaEstruturada.js';

test('fase estruturada vira linha da barra', () => {
    assert.equal(faseParaComando({ dose_qtd: 1, dose_unidade: 'comprimido', via: 'vo', frequencia_tipo: 'intervalo_horas', frequencia_valor: 8, duracao_valor: 7, duracao_unidade: 'dias', momento: 'apos_refeicoes' }), '1cp vo 8/8h 7dias apos');
    assert.equal(faseParaComando({ dose_qtd: 1.25, dose_unidade: 'mg', via: 'vo', frequencia_tipo: 'vezes_dia', frequencia_valor: 1, duracao_unidade: 'continuo' }), '1,25mg vo 1x/dia uc');
    assert.equal(faseParaComando({ dose_qtd: 15, dose_unidade: 'mg', por_kg: true, via: 'vo', frequencia_tipo: 'intervalo_horas', frequencia_valor: 6, se_necessario: true, condicao: 'febre' }), '15mg/kg vo 6/6h sos ?{febre}');
});

test('faixa de dose vira observação com aviso; sem dose avisa', () => {
    const av = [];
    const c = faseParaComando({ dose_qtd: 150, dose_qtd_max: 200, dose_unidade: 'gotas', via: 'vo', frequencia_tipo: 'vezes_dia', frequencia_valor: 1 }, av);
    assert.match(c, /^150gotas \{dose de 150 a 200 gotas/);
    assert.equal(av.length, 1);
    const av2 = [];
    faseParaComando({ via: 'vo' }, av2);
    assert.match(av2[0], /não indicou a dose/);
});

test('faixa de peso e idade viram condição (idade em anos)', () => {
    assert.deepEqual(faixaParaCondicao({ tipo_faixa: 'peso', min: 10, max: 20 }), { type: 'between', aspect: 'peso', lo: 10, hi: 20 });
    assert.deepEqual(faixaParaCondicao({ tipo_faixa: 'idade', unidade: 'meses', min: 6, max: 12 }), { type: 'between', aspect: 'idade', lo: 0.5, hi: 1 });
    assert.deepEqual(faixaParaCondicao({ tipo_faixa: 'peso', min: 20, min_exclusivo: true }), { type: 'cmp', aspect: 'peso', op: '>', value: 20 });
    assert.equal(faixaParaCondicao({ tipo_faixa: null }), null);
});

test('item estruturado: duas fases geram frase e é conferido pelo parseFases', () => {
    const r = itemEstruturadoParaSugestao({ tipo: 'posologia', rotulo: 'crises agudas de gota', fases: [
        { dose_qtd: 40, dose_unidade: 'mg', via: 'vo', frequencia_tipo: 'vezes_dia', frequencia_valor: 1, duracao_valor: 2, duracao_unidade: 'dias' },
        { dose_qtd: 20, dose_unidade: 'mg', via: 'vo', frequencia_tipo: 'vezes_dia', frequencia_valor: 1, duracao_valor: 5, duracao_unidade: 'dias' }] });
    assert.equal(r.comando, '40mg vo 1x/dia 2dias > 20mg vo 1x/dia 5dias');
    assert.ok(r.completo);
    assert.match(r.frase, /Em seguida/);
});

test('item que não é posologia não gera comando; sem fases avisa', () => {
    assert.equal(itemEstruturadoParaSugestao({ tipo: 'limite', fases: [{ dose_qtd: 5, dose_unidade: 'mg' }] }).comando, '');
    assert.match(itemEstruturadoParaSugestao({ tipo: 'posologia', fases: [] }).avisos[0], /não encontrou/);
});
