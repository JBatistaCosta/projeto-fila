import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELOS_LAUDO_US, acharModeloLaudo } from '../data/laudosUs.js';
import { numero, fmt, volumeElipsoide, estadoInicial, normalizarEstado, montarAchados, sugerirImpressao, validarLaudo, textoLaudo, htmlLaudo, registroLaudo, validarModelo, FRASE_SEM_ALTERACOES } from './laudoUs.js';

const abd = acharModeloLaudo('abdome-total');
const tir = acharModeloLaudo('tireoide');

test('os modelos são válidos e todos "a conferir"', () => {
    assert.ok(MODELOS_LAUDO_US.length >= 2);
    for (const m of MODELOS_LAUDO_US) { assert.deepEqual(validarModelo(m), []); assert.equal(m.status, 'a_conferir'); }
});

test('número aceita vírgula e rejeita lixo; volume do elipsoide', () => {
    assert.equal(numero('4,5'), 4.5); assert.equal(numero('abc'), null); assert.equal(numero('-2'), null); assert.equal(numero(''), null);
    assert.equal(fmt(12.34), '12,3'); assert.equal(fmt(5), '5');
    assert.ok(Math.abs(volumeElipsoide(5, 2, 2) - 10.4) < 1e-9);
    assert.equal(volumeElipsoide(5, 0, 2), null);
});

test('tudo normal: achados com a frase normal e impressão sem alterações', () => {
    const ach = montarAchados(abd, estadoInicial(abd));
    assert.equal(ach.length, abd.orgaos.length);
    assert.match(ach[0].texto, /^Fígado de dimensões normais/);
    assert.deepEqual(sugerirImpressao(abd, estadoInicial(abd)), [FRASE_SEM_ALTERACOES]);
});

test('alterado: usa as opções marcadas, uma por grupo, e sugere a impressão', () => {
    const est = estadoInicial(abd);
    est.orgaos.figado = { estado: 'alterado', opcoes: ['esteatose_leve', 'esteatose_acent', 'hepatomegalia'], medidas: {}, livre: '' };
    const n = normalizarEstado(abd, est);
    assert.deepEqual(n.orgaos.figado.opcoes, ['esteatose_leve', 'hepatomegalia']);
    assert.deepEqual(sugerirImpressao(abd, est), ['Esteatose hepática leve.', 'Hepatomegalia.']);
    assert.match(montarAchados(abd, est)[0].texto, /esteatose de grau leve/);
});

test('medidas e volume calculado da tireoide aparecem no texto', () => {
    const est = estadoInicial(tir);
    est.orgaos.lobo_direito.medidas = { comp: '5', larg: '2', ap: '2' };
    const t = montarAchados(tir, est)[0].texto;
    assert.match(t, /comprimento 5 cm/); assert.match(t, /volume estimado 10,4 mL \(calculado\)/);
});

test('não avaliado, validação e impressão obrigatória', () => {
    const est = estadoInicial(abd);
    est.orgaos.baco.estado = 'nao';
    est.orgaos.pancreas = { estado: 'alterado', opcoes: [], medidas: {}, livre: '' };
    est.orgaos.figado.medidas = { lobo_dir: 'xx' };
    assert.equal(montarAchados(abd, est).find((a) => a.orgao === 'Baço').texto, 'Não avaliado.');
    const erros = validarLaudo(abd, est);
    assert.ok(erros.some((e) => /Pâncreas/.test(e))); assert.ok(erros.some((e) => /número/.test(e))); assert.ok(erros.some((e) => /impressão/.test(e)));
    est.orgaos.pancreas.livre = 'Nódulo de 1 cm'; est.orgaos.figado.medidas = {}; est.impressao = 'Nódulo pancreático.';
    assert.deepEqual(validarLaudo(abd, est), []);
});

test('texto, HTML escapado e registro do histórico', () => {
    const est = { ...estadoInicial(abd), indicacao: '<b>dor</b>', impressao: 'Linha 1\nLinha 2', dataExame: '2026-12-19' };
    const h = htmlLaudo(abd, est, { nome: '"><img src=x>' });
    assert.doesNotMatch(h, /<img src=x>/); assert.doesNotMatch(h, /<b>dor<\/b>/); assert.match(h, /IMPRESSÃO DIAGNÓSTICA/);
    const t = textoLaudo(abd, est, { nome: 'Maria' });
    assert.match(t, /Data do exame: 19\/12\/2026/); assert.match(t, /- Linha 2/);
    const r = registroLaudo({ modelo: abd, estado: est, paciente: { id: 'p1', name: 'Maria' }, agora: 5 });
    assert.equal(r.modeloId, 'abdome-total'); assert.equal(r.pacienteNome, 'Maria'); assert.equal(r.emitida_em_ms, 5);
    assert.equal(JSON.stringify(r).includes('undefined'), false);
});

test('etapa 2: abdome superior, vias urinárias e pelve feminina existem e são válidos', () => {
    for (const id of ['abdome-superior', 'vias-urinarias', 'pelve-feminina']) {
        const m = acharModeloLaudo(id);
        assert.ok(m, id); assert.deepEqual(validarModelo(m), []); assert.equal(m.grupo, 'geral');
    }
    assert.deepEqual(acharModeloLaudo('abdome-superior').orgaos.map((o) => o.id), ['figado', 'vias_biliares', 'vesicula', 'pancreas', 'baco', 'liquido_livre']);
    // ids de órgão únicos dentro de cada modelo
    for (const m of MODELOS_LAUDO_US) assert.equal(new Set(m.orgaos.map((o) => o.id)).size, m.orgaos.length);
});

test('volume da bexiga, da próstata e do útero usa o elipsoide', () => {
    const vu = acharModeloLaudo('vias-urinarias');
    const est = estadoInicial(vu);
    est.orgaos.prostata.medidas = { comp: '4', larg: '5', ap: '3' };
    assert.match(montarAchados(vu, est).find((a) => a.orgao.startsWith('Próstata')).texto, /volume estimado 31,2 mL \(calculado\)/);
    const pe = acharModeloLaudo('pelve-feminina');
    const e2 = estadoInicial(pe);
    e2.orgaos.ovario_direito = { estado: 'alterado', opcoes: ['cisto', 'solida'], medidas: {}, livre: '' };
    assert.deepEqual(sugerirImpressao(pe, e2), ['Cisto simples.', 'Imagem sólida no ovário direito (ver descrição).']);
});

test('etapa 3: segmentares existem, são válidos e a concordância de gênero está certa', () => {
    const ids = ['partes-moles', 'mamas', 'bolsa-escrotal', 'cervical', 'musculoesqueletico', 'doppler-venoso-mi', 'doppler-carotidas'];
    for (const id of ids) { const m = acharModeloLaudo(id); assert.ok(m, id); assert.deepEqual(validarModelo(m), []); assert.equal(m.grupo, 'segmentar'); }
    const json = JSON.stringify(MODELOS_LAUDO_US);
    assert.doesNotMatch(json, /\b(Mama|mama|Parótida|parótida|Túnica vaginal|Artéria vertebral|Região axilar|submandibular|pampiniforme|carótidas) (direito|esquerdo)\b/);
    const bolsa = acharModeloLaudo('bolsa-escrotal');
    const est = estadoInicial(bolsa);
    est.orgaos.testiculo_esquerdo.medidas = { comp: '4', larg: '5', ap: '3' };
    assert.match(montarAchados(bolsa, est).find((a) => a.orgao === 'Testículo esquerdo').texto, /volume estimado 31,2 mL/);
});
