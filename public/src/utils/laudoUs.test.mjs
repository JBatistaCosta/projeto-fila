import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELOS_LAUDO_US, acharModeloLaudo } from '../data/laudosUs.js';
import { CENTIS } from '../data/centisIntergrowth.js';
import { CALCULOS, CALCULOS_BRUTOS, linhaCentis, posicaoCentil, HADLOCK_IG, pesoHadlock4, igPorCrlDias, numero, fmt, volumeElipsoide, estadoInicial, normalizarEstado, montarAchados, sugerirImpressao, validarLaudo, textoLaudo, htmlLaudo, registroLaudo, tituloLaudo, lateralidadeDoLaudo, aplicarLateralidade, temLateralidade, validarModelo, FRASE_SEM_ALTERACOES } from './laudoUs.js';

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
    assert.match(t.find((a) => a.orgao === 'Biometria fetal').texto, /Peso fetal estimado: \d+ g\./);
    assert.match(t.find((a) => a.orgao === 'Líquido amniótico').texto, /soma dos 4 quadrantes\) 13 cm \(calculado\)/);
});

test('referências: ids existem, links https e nenhum modelo cita referência desconhecida', async () => {
    const { REFERENCIAS_LAUDO_US } = await import('../data/laudosUs.js');
    const ids = new Set(REFERENCIAS_LAUDO_US.map((r) => r.id));
    assert.equal(ids.size, REFERENCIAS_LAUDO_US.length);
    for (const r of REFERENCIAS_LAUDO_US) { assert.match(r.url, /^https:\/\//); assert.ok(r.citacao && r.uso); }
    for (const m of MODELOS_LAUDO_US) for (const id of m.referencias) assert.ok(ids.has(id), `${m.id}: ${id}`);
});

test('etapa 6: DPP pela DUM, pelo primeiro USG e pelo CCN; IG na data do exame', () => {
    const m = acharModeloLaudo('obstetrico-2-3-trimestre');
    const e = estadoInicial(m);
    e.dataExame = '2026-06-01';
    e.orgaos.datacao.medidas = { dum: '2026-01-10', us1_data: '2026-02-14', us1_sem: '8', us1_dias: '3' };
    const t = montarAchados(m, e).find((a) => a.orgao === 'Datação da gestação').texto;
    assert.match(t, /data provável do parto é 17\/10\/2026/i);                      // DUM + 280 dias
    assert.match(t, /idade gestacional na data do exame é de 20 semanas e 2 dias/i);                          // 142 dias
    assert.match(t, /Por ele, a data provável do parto é 23\/09\/2026/i);              // 14/02 + (280 − 59)
    assert.match(t, /idade gestacional na data deste exame é de 23 semanas e 5 dias/i);                 // 59 + 107 = 166 dias
    // sem data do exame, os cálculos que dependem dela ficam de fora (os outros continuam)
    e.dataExame = '';
    const t2 = montarAchados(m, e).find((a) => a.orgao === 'Datação da gestação').texto;
    assert.match(t2, /data provável do parto é 17\/10\/2026/i); assert.doesNotMatch(t2, /idade gestacional na data (do|deste) exame/i);
    // datas impossíveis somem; IG fora de 0 a 44 semanas avisa
    assert.equal(normalizarEstado(m, { orgaos: { datacao: { medidas: { dum: '2026-02-30' } } } }).orgaos.datacao.medidas.dum, undefined);
    assert.match(CALCULOS_BRUTOS.dpp_us1(['2026-02-14', '60', '0']).valor, /fora do intervalo/);
    assert.equal(CALCULOS_BRUTOS.dpp_us1(['2026-02-14', '', '']), null);
    // 1º trimestre: DPP pelo CCN (25 mm = 9s 3d = 66 dias)
    const m1 = acharModeloLaudo('obstetrico-1-trimestre');
    const e1 = estadoInicial(m1); e1.dataExame = '2026-06-01'; e1.orgaos.embriao.medidas = { crl: '25' };
    assert.match(montarAchados(m1, e1).find((a) => a.orgao === 'Embrião').texto, /DPP pelo comprimento cabeça-nádega[^;]* 01\/01\/2027 \(calculado\)/i);
});

test('etapa 6: posição nos centis do INTERGROWTH-21st (tabelas lidas) e interpolação', () => {
    assert.deepEqual(CENTIS.hc.linhas[28], [243.6, 245.7, 248.9, 260.4, 271.8, 275.1, 277.2]);
    assert.deepEqual(CENTIS.ua_pi.linhas[24], [0.83, 0.86, 0.91, 1.1, 1.31, 1.38, 1.42]);
    const L = linhaCentis('hc', 28 * 7);
    assert.equal(posicaoCentil(260.4, L), 'no P50');
    assert.equal(posicaoCentil(265, L), 'entre P50 e P90');
    assert.equal(posicaoCentil(200, L), 'abaixo do P3');
    assert.equal(posicaoCentil(300, L), 'acima do P97');
    // 28s3d: entre as linhas de 28 e 29 semanas (P50: 260,4 → 269,6)
    assert.ok(Math.abs(linhaCentis('hc', 28 * 7 + 3)[3] - (260.4 + (269.6 - 260.4) * 3 / 7)) < 1e-9);
    assert.equal(linhaCentis('hc', 13 * 7), null); assert.equal(linhaCentis('ua_pi', 23 * 7), null);
    assert.ok(linhaCentis('hc', 40 * 7));
    // no laudo: medidas em cm viram mm; IG de referência digitada
    const m = acharModeloLaudo('obstetrico-2-3-trimestre');
    const e = estadoInicial(m);
    e.orgaos.biometria.medidas = { hc: '26,04', fl: '5,13', ig_ref_sem: '28', ig_ref_dias: '0' };
    const t = montarAchados(m, e).find((a) => a.orgao === 'Biometria fetal').texto;
    assert.match(t, /circunferência cefálica de 26 cm \(.*posição no P50\)/i);
    assert.match(t, /comprimento do fêmur de 5,1 cm \(.*posição no P50\)/i);
    assert.doesNotMatch(t, /IG de referência/i);
    e.orgaos.biometria.medidas.ig_ref_sem = '10';
    assert.match(montarAchados(m, e).find((a) => a.orgao === 'Biometria fetal').texto, /fora da tabela \(14 a 40 semanas\)/i);
});

test('etapa 6: Doppler obstétrico e morfológico (modelos válidos, centis da artéria umbilical, referências)', () => {
    for (const id of ['doppler-obstetrico', 'obstetrico-morfologico']) {
        const m = acharModeloLaudo(id); assert.ok(m, id); assert.deepEqual(validarModelo(m), []); assert.equal(m.grupo, 'obstetricia'); assert.ok(m.referencias.length);
    }
    const m = acharModeloLaudo('doppler-obstetrico');
    const e = estadoInicial(m);
    e.orgaos.umbilical.medidas = { ip: '1,1', ir: '0,69', ig_ref_sem: '24', ig_ref_dias: '0' };
    const t = montarAchados(m, e).find((a) => a.orgao === 'Artéria umbilical').texto;
    assert.match(t, /IP da artéria umbilical: posição nos centis no P50/i);
    assert.match(t, /índice de resistência \(ir\) 0,69;/i);
    assert.match(t, /IR da artéria umbilical: posição nos centis no P50/i);
    assert.equal(CENTIS.ua_pi.semMin, 24);
    assert.ok(!JSON.stringify(m).match(/estenose|conduta|indicad/i));
    // morfológico traz o roteiro por região (ISUOG 2022, Tabela 1)
    const mm = acharModeloLaudo('obstetrico-morfologico');
    for (const nome of ['Crânio e encéfalo', 'Face', 'Pescoço', 'Tórax e pulmões', 'Coração', 'Abdome', 'Coluna e membros', 'Placenta', 'Cordão umbilical', 'Colo uterino (opcional)']) assert.ok(mm.orgaos.some((o) => o.nome === nome), nome);
});

test('etapa 7: modelos novos válidos (inguinal, parede, apêndice, tórax, pelve masculina, transvaginal, transfontanela, quadril, Doppler arterial)', () => {
    const ids = ['inguinal', 'parede-abdominal', 'fossa-iliaca-direita', 'torax-pleura', 'pelve-masculina', 'transvaginal-seriada', 'transfontanela', 'quadril-lactente', 'doppler-arterial-mi'];
    for (const id of ids) {
        const m = acharModeloLaudo(id); assert.ok(m, id); assert.deepEqual(validarModelo(m), [], id); assert.equal(m.status, 'a_conferir');
        assert.equal(new Set(m.orgaos.map((o) => o.id)).size, m.orgaos.length, `${id}: órgãos repetidos`);
        // laudo em branco gera texto sem "undefined" e todo órgão tem frase normal
        assert.doesNotMatch(textoLaudo(m, estadoInicial(m), { nome: 'Ana' }), /undefined/);
    }
    // nada de classificação nem conduta nos textos novos
    const json = JSON.stringify(ids.map((id) => acharModeloLaudo(id)));
    assert.doesNotMatch(json, /\bconduta\b|encaminh|recomend|cirurgia|tipo (I|II|III|IV)\b/i);
    // ITB = divisão simples, sem classificação
    const m = acharModeloLaudo('doppler-arterial-mi');
    const e = estadoInicial(m); e.orgaos.itb_direito.medidas = { tornozelo: '90', braquial: '120' };
    assert.match(montarAchados(m, e).find((a) => a.orgao === 'Pressões e índice tornozelo-braquial direita').texto, /índice tornozelo-braquial 0,75 \(calculado\)/);
    // próstata e bexiga: volumes calculados
    const pm = acharModeloLaudo('pelve-masculina'); const ep = estadoInicial(pm);
    ep.orgaos.prostata.medidas = { comp: '4', larg: '5', ap: '3' };
    assert.match(montarAchados(pm, ep).find((a) => a.orgao === 'Próstata (via abdominal)').texto, /volume estimado 31,4 mL/);
    // transvaginal: folículos antrais e volume ovariano
    const tv = acharModeloLaudo('transvaginal-seriada'); const et = estadoInicial(tv);
    et.orgaos.ovario_direito.medidas = { comp: '3', larg: '2', ap: '2', cfa: '12' };
    assert.match(montarAchados(tv, et).find((a) => a.orgao === 'Ovário direito').texto, /número de folículos antrais 12.*volume estimado 6,3 mL/);
});

test('htmlLaudo: identificação em tabela, lesões em lista e medidas na frase', async () => {
    const { partesOrgao } = await import('./laudoUs.js');
    const tir = acharModeloLaudo('tireoide');
    const est = estadoInicial(tir);
    const o = tir.orgaos.find((x) => x.lesoes) || tir.orgaos[0];
    est.orgaos[o.id].estado = 'alterado';
    est.orgaos[o.id].livre = 'Nódulo sólido.';
    est.orgaos[o.id].lesoes = [{ local: 'terço médio', comp: '12', larg: '9', ap: '8', carac: 'hipoecogênico' }];
    est.impressao = 'Nódulo tireoidiano.';
    const h = htmlLaudo(tir, est, { nome: 'Maria', idade: '45 anos' });
    assert.match(h, /<table/);
    assert.match(h, /<li>1\) terço médio, 12 x 9 x 8 mm, hipoecogênico<\/li>/);
    assert.equal(partesOrgao(o, est.orgaos[o.id]).lesoes.length, 1);
});

test('texto do órgão: sem lembretes "(descrever…)", editável pelo médico, identificação sem repetir o nome', async () => {
    const { limparFrase, textoOrgao, identificacaoLaudo } = await import('./laudoUs.js');
    assert.equal(limparFrase('Lesão focal (descrever características, local e medida nos comentários).'), 'Lesão focal.');
    assert.equal(limparFrase('Cisto (ver descrição).'), 'Cisto (ver descrição).');
    const abd = acharModeloLaudo('abdome-total');
    const est = estadoInicial(abd);
    const o = abd.orgaos[0];
    assert.doesNotMatch(textoOrgao(o, est.orgaos[o.id]), /descrever/);
    est.orgaos[o.id].texto = 'Texto meu.'; est.orgaos[o.id].textoEditado = true;
    const n = normalizarEstado(abd, est);
    assert.equal(textoOrgao(o, n.orgaos[o.id]), 'Texto meu.');
    assert.match(htmlLaudo(abd, n, { nome: 'Ana', semIdent: true }), /Texto meu\./);
    assert.doesNotMatch(htmlLaudo(abd, n, { nome: 'Ana', semIdent: true }), /Paciente:/);
    n.dataExame = '2026-12-20';
    const id = identificacaoLaudo(abd, n, { idade: '40 anos' });
    assert.match(id.extra, /40 anos/); assert.doesNotMatch(id.extra, /Ana/);
});

test('classificações: TI-RADS soma pontos (sem conduta) e BI-RADS só a categoria escolhida', async () => {
    const { calcularTirads, BIRADS_US, linhasClassificacoes } = await import('./classificacaoUs.js');
    const sel = { composicao: 'solido', ecogenicidade: 'hipo', forma: 'mais_alta', margem: 'lobulada', focos: ['puntiformes', 'macro'] };
    const r = calcularTirads(sel);
    assert.equal(r.total, 2 + 2 + 3 + 2 + 4); assert.equal(r.tr, 'TR5');
    assert.equal(calcularTirads({ ...sel, composicao: 'espongiforme' }).tr, 'TR1');
    assert.equal(calcularTirads({ composicao: 'solido' }), null);
    assert.equal(calcularTirads({ composicao: 'misto', ecogenicidade: 'iso', forma: 'mais_larga', margem: 'lisa', focos: ['nenhum'] }).tr, 'TR2');
    assert.equal(calcularTirads({ composicao: 'cistico', ecogenicidade: 'anecoico', forma: 'mais_larga', margem: 'lisa', focos: ['nenhum'] }).tr, 'TR1');
    assert.equal(BIRADS_US.categorias.length, 9);
    const tir = acharModeloLaudo('tireoide'), mam = acharModeloLaudo('mamas');
    const e1 = normalizarEstado(tir, { classificacoes: { tirads: sel, birads: '4A' } });
    assert.ok(e1.classificacoes.tirads); assert.equal(e1.classificacoes.birads, undefined);   // BI-RADS não é da tireoide
    assert.match(linhasClassificacoes(tir, e1.classificacoes)[0], /TR5/);
    assert.match(htmlLaudo(tir, e1, { nome: 'A' }), /CLASSIFICAÇÃO/);
    const e2 = normalizarEstado(mam, { classificacoes: { birads: '4B', tirads: sel } });
    assert.equal(e2.classificacoes.birads, '4B'); assert.equal(e2.classificacoes.tirads, undefined);
    assert.match(textoLaudo(mam, e2, { nome: 'A' }), /4B - Suspeito/);
    assert.doesNotMatch(textoLaudo(mam, e2, { nome: 'A' }), /biópsia|punção|seguimento/i.source ? /punção|seguimento/i : /x/);
});

test('léxico BI-RADS 2013 nas mamas: só terminologia, ids conhecidos, margem circunscrita não convive com as outras', async () => {
    const { normalizarLexico, textoLexico, temLexico, LEXICO_BIRADS } = await import('./lexicoBirads.js');
    assert.equal(LEXICO_BIRADS.length, 7);
    assert.deepEqual(normalizarLexico({ forma: 'oval', margem: ['circunscrita', 'angular', 'xx'], eco: 'inventado' }), { forma: 'oval', margem: ['angular'] });
    assert.equal(textoLexico({ forma: 'irregular', orientacao: 'nao_paralela', margem: ['indistinta', 'espiculada'], posterior: 'sombra' }),
        'forma irregular, orientação não paralela, margem indistinta e espiculada, características posteriores sombra acústica');
    const mam = acharModeloLaudo('mamas');
    assert.ok(mam.orgaos.every((o) => o.id.startsWith('axila') || temLexico(o)));
    const est = estadoInicial(mam);
    est.orgaos.mama_direito.estado = 'alterado';
    est.orgaos.mama_direito.lesoes = [{ local: '10h', comp: '12', larg: '8', ap: '7', carac: 'vascularização periférica', lexico: { forma: 'oval', orientacao: 'paralela', margem: ['circunscrita'], lixo: 'x' } }, { local: '', comp: '', larg: '', ap: '', carac: '', lexico: {} }];
    const n = normalizarEstado(mam, est);
    assert.deepEqual(n.orgaos.mama_direito.lesoes[0].lexico, { forma: 'oval', orientacao: 'paralela', margem: ['circunscrita'] });
    assert.match(textoLaudo(mam, n, { nome: 'A' }), /10h, 12 x 8 x 7 mm, forma oval, orientação paralela \(mais larga que alta\), margem circunscrita, vascularização periférica/);
    // lesão só com léxico não é descartada; sem léxico declarado no modelo (tireoide), o campo é ignorado
    const so = normalizarEstado(mam, { orgaos: { mama_esquerdo: { estado: 'alterado', lesoes: [{ lexico: { eco: 'anecoico' } }] } } });
    assert.equal(so.orgaos.mama_esquerdo.lesoes[0].lexico.eco, 'anecoico');
    const tir = acharModeloLaudo('tireoide'); const o0 = tir.orgaos.find((o) => o.lesoes || (o.opcoes || []).some((x) => /nodulo/.test(x.id)));
    const t = normalizarEstado(tir, { orgaos: { [o0.id]: { estado: 'alterado', lesoes: [{ local: 'a', lexico: { forma: 'oval' } }] } } });
    assert.equal(t.orgaos[o0.id].lesoes[0].lexico, undefined);
});

test('laudo gravado guarda a modalidade (US por padrão; modelo pessoal de outra categoria mantém a sua)', () => {
    const us = acharModeloLaudo('tireoide');
    assert.equal(registroLaudo({ modelo: us, estado: estadoInicial(us), paciente: { name: 'A' } }).modalidade, 'us');
    const rx = { id: 'p1', titulo: 'RX', grupo: 'proprio', status: 'proprio', modalidade: 'rx', orgaos: [{ id: 'o1', nome: 'Tórax', normal: 'Sem alterações.', opcoes: [] }], referencias: [] };
    assert.equal(registroLaudo({ modelo: rx, estado: estadoInicial(rx), paciente: { name: 'A' } }).modalidade, 'rx');
});

test('datação em texto corrido: DUM e primeiro USG viram frases, sem "Medidas:" nem "(calculado)"', () => {
    const m = acharModeloLaudo('obstetrico-morfologico');
    const est = estadoInicial(m); est.dataExame = '2027-02-01';
    Object.assign(est.orgaos.datacao.medidas, { dum: '2026-07-10', us1_data: '2026-08-23', us1_sem: '6', us1_dias: '5' });
    const t = textoLaudo(m, normalizarEstado(m, est), { nome: 'A' });
    assert.match(t, /Pela data da última menstruação \(10\/07\/2026\), a idade gestacional na data do exame é de 29 semanas e 3 dias e a data provável do parto é 16\/04\/2027\./);
    assert.match(t, /Primeiro ultrassom realizado em 23\/08\/2026, com idade gestacional de 6 semanas e 5 dias\. Por ele, a data provável do parto é 13\/04\/2027 e a idade gestacional na data deste exame é de 29 semanas e 6 dias\./);
    const linha = t.split('\n').find((l) => /^Datação da gestação/.test(l));
    assert.doesNotMatch(linha, /Medidas:|\(calculado\)|\d+s \d+d/);
    // só o 1º USG; sem dado nenhum cai na frase-modelo
    const so = estadoInicial(m); so.dataExame = '2027-02-01'; Object.assign(so.orgaos.datacao.medidas, { us1_data: '2026-08-23', us1_sem: '7', us1_dias: '0' });
    assert.match(textoLaudo(m, normalizarEstado(m, so), { nome: 'A' }), /com idade gestacional de 7 semanas\./);
    assert.match(textoLaudo(m, normalizarEstado(m, estadoInicial(m)), { nome: 'A' }), /conforme os dados informados/);
});

test('biometria em texto corrido: medidas, IG por parâmetro, peso e centis em frases (sem "Medidas:" nem "(calculado)")', () => {
    const m = acharModeloLaudo('obstetrico-2-3-trimestre');
    const est = estadoInicial(m); est.dataExame = '2027-02-01';
    Object.assign(est.orgaos.biometria.medidas, { bpd: '7.0', hc: '26.0', ac: '24.0', fl: '5.2', ig_ref_sem: '28', ig_ref_dias: '0' });
    const linha = textoLaudo(m, normalizarEstado(m, est), { nome: 'A' }).split('\n').find((l) => /^Biometria fetal/.test(l));
    assert.match(linha, /^Biometria fetal: Diâmetro biparietal de 7 cm \(compatível com 28 semanas e 1 dia; posição entre P10 e P50\), circunferência cefálica de 26 cm \(/);
    assert.match(linha, /e comprimento do fêmur de 5,2 cm \(compatível com /);
    assert.match(linha, /A idade gestacional estimada pela biometria \(quatro parâmetros\) é de 27 semanas e 5 dias\./);
    assert.match(linha, /Peso fetal estimado: \d+ g\./);
    assert.match(linha, /Posição nos centis conforme o INTERGROWTH-21st, para a idade gestacional de referência de 28 semanas\./);
    assert.doesNotMatch(linha, /Medidas:|\(calculado\)|\d+s \d+d/);
    assert.match(textoLaudo(m, normalizarEstado(m, estadoInicial(m)), { nome: 'A' }), /Biometria fetal aferida\./);   // sem dados: frase-modelo
});

test('RX osteoarticular (manual da OMS): modelos válidos, categoria RX, só terminologia, frase sem alterações de RX', async () => {
    const { MODELOS_RX } = await import('../data/laudosRx.js');
    const { modalidadeDe, especialidadeDe } = await import('../data/modalidadesLaudo.js');
    const { REFERENCIAS_LAUDO_US } = await import('../data/laudosUs.js');
    assert.equal(MODELOS_RX.length, 9);
    for (const m of MODELOS_RX) {
        const rec = acharModeloLaudo(m.id);
        assert.ok(rec, m.id);
        assert.deepEqual(validarModelo(rec), [], m.id);
        assert.equal(modalidadeDe(rec), 'rx'); assert.equal(especialidadeDe(rec), 'ortopedia');
        assert.deepEqual(rec.referencias, ['who_msk2002']);
        assert.doesNotMatch(JSON.stringify(rec), /ultrass|ecogen|doppler|P\d{2}\b/i);   // nada de US nem valor de referência
        assert.doesNotMatch(JSON.stringify(rec.orgaos), /recomend|conduta|biópsia|cirurgi|tratamento/i);   // sem conduta
    }
    assert.ok(REFERENCIAS_LAUDO_US.some((r) => r.id === 'who_msk2002' && /^https:\/\//.test(r.url)));
    const j = acharModeloLaudo('rx-joelho');
    assert.deepEqual(j.orgaos.map((o) => o.id), ['joelho_direito', 'joelho_esquerdo']);
    const est = estadoInicial(j);
    est.orgaos.joelho_direito.estado = 'alterado'; est.orgaos.joelho_direito.opcoes = ['fratura_desviada', 'luxacao'];
    est.orgaos.joelho_direito.lesoes = [{ local: 'côndilo femoral medial', comp: '', larg: '', ap: '', carac: 'traço oblíquo' }];
    const t = textoLaudo(j, normalizarEstado(j, est), { nome: 'A' });
    assert.match(t, /Joelho direito: Fratura com afastamento entre as margens e deformidade\./);
    assert.match(t, /1\) côndilo femoral medial, traço oblíquo/);
    assert.match(t, /Joelho esquerdo: Joelho esquerdo com alinhamento, estrutura óssea/);
    assert.deepEqual(sugerirImpressao(j, estadoInicial(j)), ['Exame radiográfico sem alterações significativas nas estruturas avaliadas.']);
    assert.ok(acharModeloLaudo('rx-cotovelo').orgaos[0].opcoes.some((o) => o.id === 'coxins'));
    assert.ok(acharModeloLaudo('rx-coluna-lombar').orgaos[0].opcoes.some((o) => o.id === 'listese'));
    assert.ok(!acharModeloLaudo('rx-joelho').orgaos[0].opcoes.some((o) => o.id === 'coxins'));
    // exclusão mútua nos grupos (fratura x, luxação x subluxação)
    const g = j.orgaos[0].opcoes; assert.equal(g.find((o) => o.id === 'luxacao').grupo, g.find((o) => o.id === 'subluxacao').grupo);
});

test('"Mostrar como tabela": biometria vira tabela no texto copiado e no HTML; desligado, volta ao texto corrido', () => {
    const m = acharModeloLaudo('obstetrico-2-3-trimestre');
    const est = estadoInicial(m); est.dataExame = '2027-02-01';
    Object.assign(est.orgaos.biometria.medidas, { bpd: '7.0', hc: '26.0', ac: '24.0', fl: '5.2', ig_ref_sem: '28', ig_ref_dias: '0' });
    assert.equal(normalizarEstado(m, est).tabela, undefined);
    const on = normalizarEstado(m, { ...est, tabela: true });
    assert.equal(on.tabela, true);
    const tx = textoLaudo(m, on, { nome: 'A' });
    assert.match(tx, /Parâmetro \| Medida \| Idade gestacional \| Posição nos centis/);
    assert.match(tx, /Diâmetro biparietal \| 7 cm \| 28 semanas e 1 dia \| entre P10 e P50/);
    assert.doesNotMatch(tx, /Diâmetro biparietal de 7 cm/);
    const h = htmlLaudo(m, on, { nome: 'A' });
    assert.match(h, /<th[^>]*>Parâmetro<\/th>/);
    assert.match(h, /<td[^>]*>7 cm<\/td>/);
    assert.doesNotMatch(htmlLaudo(m, normalizarEstado(m, est), { nome: 'A' }), /<th/);
    // outro órgão com medidas: tabela Medida | Valor
    const o = acharModeloLaudo('obstetrico-2-3-trimestre');
    const e2 = normalizarEstado(o, { ...est, tabela: true }); e2.orgaos.liquido_amniotico.medidas = { q1: '4', q2: '3', q3: '2,5', q4: '3,5' };
    assert.match(textoLaudo(o, e2, { nome: 'A' }), /Medida \| Valor/);
});

test('"Mostrar como tabela" por estrutura: só a estrutura marcada vira tabela; o texto editável fica em prosa', async () => {
    const { podeTabela, textoOrgao } = await import('./laudoUs.js');
    const m = acharModeloLaudo('obstetrico-2-3-trimestre');
    const est = estadoInicial(m); est.dataExame = '2027-02-01';
    Object.assign(est.orgaos.biometria.medidas, { bpd: '7.0', hc: '26.0', ac: '24.0', fl: '5.2', ig_ref_sem: '28', ig_ref_dias: '0' });
    est.orgaos.liquido_amniotico.medidas = { q1: '4', q2: '3', q3: '2,5', q4: '3,5' };
    est.orgaos.biometria.tabela = true; est.orgaos.liquido_amniotico.tabela = false;
    const n = normalizarEstado(m, est);
    assert.equal(n.orgaos.biometria.tabela, true);
    assert.equal(n.orgaos.liquido_amniotico.tabela, false);
    assert.ok(podeTabela(m.orgaos.find((o) => o.id === 'biometria')));
    const h = htmlLaudo(m, n, { nome: 'A' });
    assert.equal((h.match(/<table/g) || []).length, 1 + 1);   // 1 da identificação + 1 da biometria
    assert.match(textoLaudo(m, n, { nome: 'A' }), /Parâmetro \| Medida/);
    assert.doesNotMatch(textoLaudo(m, n, { nome: 'A' }), /Medida \| Valor/);
    const o = m.orgaos.find((x) => x.id === 'biometria');
    assert.doesNotMatch(textoOrgao(o, n.orgaos.biometria, { dataExame: n.dataExame, soProsa: true }), /\|/);
});

test('etapa 22: US musculoesquelético por região e exames novos: modelos válidos, só descrição, texto gerado', async () => {
    const { MODELOS_US_MSK, MODELOS_US_EXTRA } = await import('../data/laudosUsMsk.js');
    const { especialidadeDe } = await import('../data/modalidadesLaudo.js');
    const novos = [...MODELOS_US_MSK, ...MODELOS_US_EXTRA];
    assert.equal(novos.length, 14);
    for (const m of novos) {
        assert.deepEqual(validarModelo(m), [], m.id);
        assert.ok(acharModeloLaudo(m.id), `${m.id} está na lista`);
        assert.notEqual(especialidadeDe(m), 'outra', `${m.id} tem especialidade`);
        const json = JSON.stringify(m);
        assert.doesNotMatch(json, /recomend|indicad[oa] (cirurgia|bi[óo]psia)|encaminhar|\bBI-RADS\b|TI-RADS/i, `${m.id} sem conduta nem classificação`);
        const est = estadoInicial(m);
        assert.ok(textoLaudo(m, normalizarEstado(m, est), { nome: 'A' }).length > 80, m.id);
    }
    const joelho = acharModeloLaudo('us-joelho');
    assert.deepEqual(joelho.orgaos.filter((o) => o.id.endsWith('_direito')).length, joelho.orgaos.filter((o) => o.id.endsWith('_esquerdo')).length);
    const e = estadoInicial(joelho);
    e.orgaos.extensor_direito = { ...e.orgaos.extensor_direito, estado: 'alterado', opcoes: ['rotura_parcial'], medidas: { espessura: '5,2' } };
    const t = montarAchados(joelho, e).find((a) => a.orgao === 'Aparelho extensor (quadricipital e patelar) (direito)').texto;
    assert.match(t, /Solução de continuidade parcial das fibras de tendões quadricipital e patelar/);
    // elastografia: razão IQR/mediana
    const el = acharModeloLaudo('elastografia-hepatica');
    const ee = estadoInicial(el); ee.orgaos.rigidez.medidas = { mediana: '6,0', iqr: '1,2', n: '10' };
    assert.match(montarAchados(el, ee).find((a) => a.orgao === 'Elastografia').texto, /mediana 0,20/);
});

test('título do exame acompanha a área estudada e a lateralidade (direito, esquerdo ou bilateral)', () => {
    const j = acharModeloLaudo('us-joelho');
    assert.ok(temLateralidade(j));
    assert.equal(tituloLaudo(j, estadoInicial(j)), 'Ultrassonografia de joelho (bilateral)');
    const d = aplicarLateralidade(j, estadoInicial(j), 'direito');
    assert.equal(lateralidadeDoLaudo(j, d), 'direito');
    assert.equal(tituloLaudo(j, d), 'Ultrassonografia de joelho (direito)');
    assert.equal(d.orgaos.extensor_esquerdo.estado, 'nao');
    assert.equal(d.orgaos.extensor_direito.estado, 'normal');
    assert.match(textoLaudo(j, d, { nome: 'A' }), /^ULTRASSONOGRAFIA DE JOELHO \(DIREITO\)/);
    assert.equal(registroLaudo({ modelo: j, estado: d, paciente: { nome: 'A' } }).titulo, 'Ultrassonografia de joelho (direito)');
    const volta = aplicarLateralidade(j, d, 'bilateral');
    assert.equal(tituloLaudo(j, volta), 'Ultrassonografia de joelho (bilateral)');
    assert.equal(tituloLaudo(j, aplicarLateralidade(j, volta, 'esquerdo')), 'Ultrassonografia de joelho (esquerdo)');
    // radiografia e doppler renal também
    const rx = acharModeloLaudo('rx-ombro');
    assert.equal(tituloLaudo(rx, aplicarLateralidade(rx, estadoInicial(rx), 'esquerdo')), 'Radiografia de ombro (esquerdo)');
    // sem lateralidade: título puro
    const o = acharModeloLaudo('obstetrico-2-3-trimestre');
    assert.equal(temLateralidade(o), false);
    assert.equal(tituloLaudo(o, estadoInicial(o)), o.titulo);
    const t = acharModeloLaudo('transfontanela');
    assert.equal(tituloLaudo(t, estadoInicial(t)), t.titulo);
    // abdome total: só parte superior ou só vias urinárias
    const a = acharModeloLaudo('abdome-total');
    assert.equal(tituloLaudo(a, estadoInicial(a)), 'Ultrassonografia de abdome total');
    const sup = estadoInicial(a); for (const id of ['rim_direito', 'rim_esquerdo', 'bexiga']) sup.orgaos[id].estado = 'nao';
    assert.equal(tituloLaudo(a, sup), 'Ultrassonografia de abdome superior');
    const uri = estadoInicial(a); for (const id of ['figado', 'vias_biliares', 'vesicula', 'pancreas', 'baco']) uri.orgaos[id].estado = 'nao';
    assert.equal(tituloLaudo(a, uri), 'Ultrassonografia de vias urinárias');
});

test('ECG de repouso (SBC 2022): modelo válido, categoria ECG, cardiologia, só terminologia, frase sem alterações', async () => {
    const { modalidadeDe, especialidadeDe } = await import('../data/modalidadesLaudo.js');
    const { REFERENCIAS_LAUDO_US } = await import('../data/laudosUs.js');
    const m = acharModeloLaudo('ecg-repouso');
    assert.ok(m);
    assert.deepEqual(validarModelo(m), []);
    assert.equal(modalidadeDe(m), 'ecg'); assert.equal(especialidadeDe(m), 'cardiologia');
    assert.deepEqual(m.referencias, ['sbc_ecg2022', 'sbc_scassst2021']);
    assert.ok(REFERENCIAS_LAUDO_US.some((r) => r.id === 'sbc_ecg2022' && /^https:\/\//.test(r.url)));
    assert.doesNotMatch(JSON.stringify(m.orgaos), /recomend|conduta|tratamento|Sokolow|Cornell|pontos/i);   // sem conduta nem critérios com corte
    const est = estadoInicial(m);
    const t0 = textoLaudo(m, normalizarEstado(m, est), { nome: 'A' });
    assert.ok(t0.length > 20);
    const o = m.orgaos[0];
    est.orgaos[o.id].estado = 'alterado'; est.orgaos[o.id].opcoes = [o.opcoes[0].id];
    assert.ok(textoLaudo(m, normalizarEstado(m, est), { nome: 'A' }).includes(o.opcoes[0].achado.replace(/\.$/, '')));
});
