import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarConfig, paraDocumentoConfig, recomendacaoAtiva, avisoAtivo, temRecomendacao, CONFIG_PADRAO, AVISOS_CALCULADORAS } from './configClinica.js';
import { CALCULADORAS, calculadoraPorId } from '../data/calculadoras/index.js';
import { calcular, textoResultado, validarCalculadora } from './calculadoras.js';
import { htmlResultado, htmlCalculadora, estadoCalcInicial } from '../ui/CalculadorasView.js';

test('padrão: recomendações desligadas e avisos ligados; documento estranho volta ao padrão', () => {
    const p = normalizarConfig(null);
    assert.equal(p.recomendacoes.ativas, false);
    assert.deepEqual(p.avisos, { populacao: true, cuidados: true, notas: true });
    assert.deepEqual(normalizarConfig({ recomendacoes: { ativas: 'sim', porCalculadora: { x: 'nao', y: false } }, avisos: { notas: 0 } }),
        { recomendacoes: { ativas: false, porCalculadora: { y: false } }, avisos: { populacao: true, cuidados: true, notas: true } });
    assert.equal(normalizarConfig({ avisos: { notas: false } }).avisos.notas, false);
    assert.equal(CONFIG_PADRAO.recomendacoes.ativas, false);
    assert.ok(AVISOS_CALCULADORAS.length >= 3);
});

test('documento gravado traz data e autor e continua válido ao reler', () => {
    const cfg = { recomendacoes: { ativas: true, porCalculadora: { curb65: false } }, avisos: { populacao: false, cuidados: true, notas: true } };
    const d = paraDocumentoConfig(cfg, 'u1');
    assert.equal(d.atualizado_por, 'u1'); assert.ok(d.atualizado_em_ms > 0);
    assert.deepEqual(normalizarConfig(d), cfg);
});

test('recomendação só aparece com a chave geral ligada, a calculadora não desligada e dados com recomendação', () => {
    const curb = calculadoraPorId('curb65'), imc = calculadoraPorId('imc');
    assert.ok(temRecomendacao(curb)); assert.ok(!temRecomendacao(imc));
    assert.equal(recomendacaoAtiva(null, curb), false);
    const on = { recomendacoes: { ativas: true, porCalculadora: {} }, avisos: {} };
    assert.equal(recomendacaoAtiva(on, curb), true);
    assert.equal(recomendacaoAtiva(on, imc), false);
    assert.equal(recomendacaoAtiva({ ...on, recomendacoes: { ativas: true, porCalculadora: { curb65: false } } }, curb), false);
    assert.equal(avisoAtivo(null, 'notas'), true);
    assert.equal(avisoAtivo({ avisos: { notas: false } }, 'notas'), false);
});

test('resultado e texto copiado mostram a recomendação só quando ligada; avisos e cuidados seguem a configuração', () => {
    const curb = calculadoraPorId('curb65');
    const r = calcular(curb, { confusao: true, ureia: '60', fr: '32', pas: '80', idade: '70' });
    const on = { recomendacoes: { ativas: true, porCalculadora: {} }, avisos: { populacao: true, cuidados: true, notas: true } };
    assert.ok(!/Recomendação/.test(htmlResultado(curb, r)));
    assert.ok(!/Recomendação/.test(textoResultado(curb, r)));
    assert.match(htmlResultado(curb, r, on), /Recomendação \(a conferir\)/);
    assert.match(textoResultado(curb, r, on), /Recomendação \(a conferir\): /);
    const sem = { ...on, avisos: { populacao: true, cuidados: false, notas: false } };
    assert.match(htmlCalculadora(curb, estadoCalcInicial(), on), /Cuidados/);
    assert.ok(!/Cuidados/.test(htmlCalculadora(curb, estadoCalcInicial(), sem)));
    // aviso de população desligado: some o alerta, o aviso fixo continua
    const friede = calculadoraPorId('ldl-friedewald');
    const rf = calcular(friede, { ct: '300', hdl: '40', tg: '450' });
    assert.match(htmlResultado(friede, rf, on), /não é válida/);
    const h = htmlResultado(friede, rf, { ...on, avisos: { ...on.avisos, populacao: false } });
    assert.ok(!/não é válida/.test(h)); assert.match(h, /Apoio à decisão clínica/);
});

test('toda calculadora com recomendação tem fonte e passa na validação', () => {
    for (const c of CALCULADORAS) assert.deepEqual(validarCalculadora(c), [], c.id);
    assert.ok(CALCULADORAS.filter(temRecomendacao).length >= 7);
    const ruim = { ...calculadoraPorId('curb65'), recomendacoesFonte: '' };
    assert.ok(validarCalculadora(ruim).some(s => /recomendacoesFonte/.test(s)));
});
