import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELOS_LAUDO_US, acharModeloLaudo } from '../data/laudosUs.js';
import { CALCULOS, HADLOCK_IG, pesoHadlock4, igPorCrlDias, numero, fmt, volumeElipsoide, estadoInicial, normalizarEstado, montarAchados, sugerirImpressao, validarLaudo, textoLaudo, htmlLaudo, registroLaudo, validarModelo, FRASE_SEM_ALTERACOES } from './laudoUs.js';

const abd = acharModeloLaudo('abdome-total');
const tir = acharModeloLaudo('tireoide');

test('os modelos são válidos e todos "a conferir"', () => {
    assert.ok(MODELOS_LAUDO_US.length >= 2);
    for (const m of MODELOS_LAUDO_US) { assert.deepEqual(validarModelo(m), []); assert.equal(m.status, 'a_conferir'); }
});

test('número aceita vírgula e rejeita lixo; volume do elipsoide', () => {
    assert.equal(numero('4,5'), 4.5); assert.equal(numero('abc'), null); assert.equal(numero('-2'), null); assert.equal(numero(''), null);
    assert.equal(fmt(12.34), '12,3'); assert.equal(fmt(5), '5');
    assert.ok(Math.abs(volumeElipsoide(5, 2, 2) - 20 * Math.PI / 6) < 1e-9);
    assert.ok(Math.abs(volumeElipsoide(5, 2, 2, 0.479) - 9.58) < 1e-9);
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
    assert.match(t, /comprimento 5 cm/); assert.match(t, /volume estimado 9,6 mL \(calculado\)/);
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
    assert.match(montarAchados(vu, est).find((a) => a.orgao.startsWith('Próstata')).texto, /volume estimado 31,4 mL \(calculado\)/);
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
    assert.match(montarAchados(bolsa, est).find((a) => a.orgao === 'Testículo esquerdo').texto, /volume estimado 31,4 mL/);
});

test('etapa 4: IG por CRL (INTERGROWTH), IG e peso de Hadlock e ILA', () => {
    assert.ok(Math.abs(igPorCrlDias(25) - (40.9041 + 3.21585 * 5 + 0.348956 * 25)) < 1e-9);
    assert.equal(CALCULOS.ig_crl([25]).valor, '9s 3d');   // 40,9041 + 16,0793 + 8,7239 = 65,7 dias
    assert.match(CALCULOS.ig_crl([5]).valor, /fora do intervalo/);
    assert.match(CALCULOS.ig_crl([200]).valor, /fora do intervalo/);
    // Hadlock 1984, 4 parâmetros: 10,85 + 0,06·HC·FL + 0,67·BPD + 0,168·AC
    const sem = HADLOCK_IG.ig_4p([8.5, 30.5, 28, 6.4]);
    assert.ok(Math.abs(sem - (10.85 + 0.06 * 30.5 * 6.4 + 0.67 * 8.5 + 0.168 * 28)) < 1e-9);
    assert.match(CALCULOS.ig_4p([8.5, 30.5, 28, 6.4]).valor, /^\d+s \dd$/);
    assert.match(CALCULOS.ig_fl([0.5]).valor, /fora do intervalo/);
    // Hadlock 1985: peso positivo e crescente com as medidas
    const p1 = pesoHadlock4(8.5, 30.5, 28, 6.4); const p2 = pesoHadlock4(9.0, 32, 30, 6.9);
    assert.ok(p1 > 1000 && p1 < 3000 && p2 > p1);
    assert.equal(CALCULOS.soma([4, 3, 2.5, 3.5]).valor, '13');
});

test('etapa 4: modelos obstétricos válidos e cálculos aparecem no laudo', () => {
    for (const id of ['obstetrico-1-trimestre', 'obstetrico-2-3-trimestre']) { const m = acharModeloLaudo(id); assert.ok(m); assert.deepEqual(validarModelo(m), []); assert.equal(m.grupo, 'obstetricia'); }
    const o1 = acharModeloLaudo('obstetrico-1-trimestre');
    const e1 = estadoInicial(o1); e1.orgaos.embriao.medidas = { crl: '25', bcf: '160' };
    assert.match(montarAchados(o1, e1).find((a) => a.orgao === 'Embrião').texto, /idade gestacional pelo comprimento cabeça-nádega 9s 3d \(calculado\)/);
    const o2 = acharModeloLaudo('obstetrico-2-3-trimestre');
    const e2 = estadoInicial(o2);
    e2.orgaos.biometria.medidas = { bpd: '8,5', hc: '30,5', ac: '28', fl: '6,4' };
    e2.orgaos.liquido_amniotico.medidas = { q1: '4', q2: '3', q3: '2,5', q4: '3,5' };
    const t = montarAchados(o2, e2);
    assert.match(t.find((a) => a.orgao === 'Biometria fetal').texto, /peso fetal estimado \d+ g \(calculado\)/);
    assert.match(t.find((a) => a.orgao === 'Líquido amniótico').texto, /soma dos 4 quadrantes\) 13 cm \(calculado\)/);
});

test('referências: ids existem, links https e nenhum modelo cita referência desconhecida', async () => {
    const { REFERENCIAS_LAUDO_US } = await import('../data/laudosUs.js');
    const ids = new Set(REFERENCIAS_LAUDO_US.map((r) => r.id));
    assert.equal(ids.size, REFERENCIAS_LAUDO_US.length);
    for (const r of REFERENCIAS_LAUDO_US) { assert.match(r.url, /^https:\/\//); assert.ok(r.citacao && r.uso); }
    for (const m of MODELOS_LAUDO_US) for (const id of m.referencias) assert.ok(ids.has(id), `${m.id}: ${id}`);
});
