import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarEcg, valoresPadrao, trocarUnidade, analisarEcg, aplicarSugestoes, qtcBazett, mmParaMs, mmParaMv } from './ecgCriterios.js';
import { acharModeloLaudo } from '../data/laudosUs.js';
import { estadoInicial, normalizarEstado, textoLaudo } from './laudoUs.js';

const ecgMs = (v, extra = {}) => normalizarEcg({ papel: false, ...extra, v });
const ids = (r) => r.sugestoes.map((s) => s.id);

test('conversão: 1 mm = 40 ms e 0,1 mV no padrão; 50 mm/s e 20 mm/mV mudam', () => {
    assert.equal(mmParaMs(5, 25), 200); assert.equal(mmParaMs(5, 50), 100);
    assert.equal(mmParaMv(10, 10), 1); assert.equal(mmParaMv(10, 20), 0.5);
    const p = valoresPadrao(normalizarEcg({ papel: true, v: { pr: '5', qrs_dur: '3', r_avl: '12', fc: '70' } }));
    assert.equal(p.pr, 200); assert.equal(p.qrs_dur, 120); assert.ok(Math.abs(p.r_avl - 1.2) < 1e-9); assert.equal(p.fc, 70);
});

test('trocar a unidade converte o que foi digitado (ida e volta)', () => {
    const a = normalizarEcg({ papel: true, v: { pr: '5', r_avl: '12', eixo_qrs: '-40' } });
    const b = trocarUnidade(a, false);
    assert.equal(b.papel, false); assert.equal(b.v.pr, '200'); assert.equal(b.v.r_avl, '1.2'); assert.equal(b.v.eixo_qrs, '-40');
    const c = trocarUnidade(b, true);
    assert.equal(c.v.pr, '5'); assert.equal(c.v.r_avl, '12');
});

test('critérios de tempo e frequência (SBC 2022)', () => {
    assert.deepEqual(ids(analisarEcg(ecgMs({ fc: '45' }))), ['bradi']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ fc: '100' }))), ['taqui']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ fc: '70' }))), []);
    assert.deepEqual(ids(analisarEcg(ecgMs({ pr: '210' }))), ['bav1']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ pr: '200' }))), []);
    assert.deepEqual(ids(analisarEcg(ecgMs({ pr: '100' }))), ['preex_delta']);   // PR curto sem a onda delta avaliada: só avisa
    assert.equal(analisarEcg(ecgMs({ pr: '100' })).sugestoes[0].opcao, null);
    assert.deepEqual(ids(analisarEcg(ecgMs({ pr: '100' }, { delta: 'presente' }))), ['preex']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ pr: '100' }, { delta: 'ausente' }))), []);
    assert.deepEqual(ids(analisarEcg(ecgMs({ pr: '150' }, { delta: 'presente' }))), ['preex']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ p_dur: '120' }))), ['bia']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ qrs_dur: '130' }))), ['qrs_largo']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ qrs_dur: '130' }, { morf: ['sem_q'] }))), ['qrs_largo']);   // só uma marca: não decide
    assert.equal(analisarEcg(ecgMs({ qrs_dur: '130' })).sugestoes[0].opcao, null);   // tipo do bloqueio depende da morfologia
    assert.deepEqual(ids(analisarEcg(ecgMs({ eixo_qrs: '-45' }))), ['eixo']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ eixo_qrs: '95' }))), ['eixo']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ eixo_qrs: '60' }))), []);
    assert.deepEqual(ids(analisarEcg(ecgMs({ q_dur: '40' }))), ['q']);
});

test('mm do papel dão o mesmo resultado que ms/mV', () => {
    const papel = analisarEcg(normalizarEcg({ papel: true, v: { pr: '5.5', fc: '70' } }));
    assert.deepEqual(ids(papel), ['bav1']);    // 5,5 x 40 = 220 ms
});

test('amplitudes: baixa voltagem, sobrecarga atrial direita, Sokolow-Lyon, Cornell por sexo, Peguero', () => {
    assert.deepEqual(ids(analisarEcg(ecgMs({ qrs_per: '0.4', qrs_pre: '0.9' }))), ['baixa_v']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ qrs_per: '0.4', qrs_pre: '1.0' }))), []);
    assert.deepEqual(ids(analisarEcg(ecgMs({ p_amp: '0.3' }))), ['sad']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ s_v1: '1.5', r_v56: '2.1' }))), ['sve']);        // 36 mm
    assert.deepEqual(ids(analisarEcg(ecgMs({ s_v1: '1.5', r_v56: '2.0' }))), []);              // 35 mm não passa
    const cornM = ecgMs({ r_avl: '1.4', s_v3: '1.5' }, { sexo: 'M' });                          // 29 mm
    assert.deepEqual(ids(analisarEcg(cornM)), ['sve']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ r_avl: '1.0', s_v3: '1.2' }, { sexo: 'M' }))), []);   // 22 mm
    assert.deepEqual(ids(analisarEcg(ecgMs({ r_avl: '1.0', s_v3: '1.2' }, { sexo: 'F' }))), ['sve']);  // 22 > 20
    assert.ok(analisarEcg(ecgMs({ r_avl: '1.0', s_v3: '1.2' })).avisos.some((a) => /sexo/.test(a)));
    assert.deepEqual(ids(analisarEcg(ecgMs({ s_max: '2.0', s_v4: '0.8' }, { sexo: 'M' }))), ['sve']);   // 28 mm
    assert.deepEqual(ids(analisarEcg(ecgMs({ s_max: '2.0', s_v4: '0.8' }, { sexo: 'F' }))), ['sve']);   // 28 ≥ 23
    assert.deepEqual(ids(analisarEcg(ecgMs({ r_v1: '0.6', s_v56: '0.5', eixo_qrs: '130' }))).filter((x) => x !== 'eixo'), ['svd']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ r_v1: '0.6', s_v56: '0.5', eixo_qrs: '100' }))).filter((x) => x !== 'eixo'), []);
});

test('QTc de Bazett, QT curto e aviso de FC fora de 60 a 90', () => {
    assert.ok(Math.abs(qtcBazett(400, 60) - 400) < 1e-9);
    const r = analisarEcg(ecgMs({ qt: '480', fc: '60' }));
    assert.deepEqual(ids(r), ['qtl']); assert.equal(r.medidas.repolarizacao.qtc, '480');
    assert.deepEqual(ids(analisarEcg(ecgMs({ qt: '380', fc: '75' }))), []);
    assert.ok(analisarEcg(ecgMs({ qt: '440', fc: '110' })).avisos.some((a) => /Bazett/.test(a)));
    assert.deepEqual(ids(analisarEcg(ecgMs({ qt: '330', fc: '60' }))), ['qtc']);
    assert.ok(analisarEcg(ecgMs({ qt: '400' })).avisos.some((a) => /frequência/.test(a)));
});

test('ST: supra ≥ 1 mm, V1-V3 por sexo e idade, infra ≥ 0,5 mm', () => {
    assert.deepEqual(ids(analisarEcg(ecgMs({ st_supra: '0.1' }))), ['sup']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ st_supra: '0.09' }))), []);
    assert.deepEqual(ids(analisarEcg(ecgMs({ st_supra_v13: '0.2' }, { sexo: 'M', idade: '50' }))), ['sup13']);
    assert.deepEqual(ids(analisarEcg(ecgMs({ st_supra_v13: '0.2' }, { sexo: 'M', idade: '30' }))), []);    // até 40 anos: 2,5 mm
    assert.deepEqual(ids(analisarEcg(ecgMs({ st_supra_v13: '0.15' }, { sexo: 'F', idade: '30' }))), ['sup13']);
    assert.ok(analisarEcg(ecgMs({ st_supra_v13: '0.2' })).avisos.some((a) => /sexo e idade/.test(a)));
    assert.deepEqual(ids(analisarEcg(ecgMs({ st_infra: '0.05' }))), ['inf']);
});

test('aplicar: grava medidas, marca opções escolhidas, respeita grupo e não toca no que não foi escolhido', () => {
    const m = acharModeloLaudo('ecg-repouso');
    assert.equal(m.tracado, true);
    let est = estadoInicial(m); est.ecg = ecgMs({ fc: '45', pr: '240', qt: '480' });
    est = normalizarEstado(m, est);
    const novo = aplicarSugestoes(m, est, ['bradi', 'bav1']);
    assert.equal(novo.orgaos.ritmo.estado, 'alterado'); assert.deepEqual(novo.orgaos.ritmo.opcoes, ['bradicardia_sinusal']);
    assert.deepEqual(novo.orgaos.onda_p_pr.opcoes, ['bav_1']); assert.equal(novo.orgaos.onda_p_pr.medidas.pr, '240');
    assert.equal(novo.orgaos.ritmo.medidas.fc, '45');
    assert.equal(novo.orgaos.repolarizacao.estado, 'normal');            // qt_longo não foi escolhido
    assert.equal(novo.orgaos.repolarizacao.medidas.qt, '480');
    const t = textoLaudo(m, normalizarEstado(m, novo), { nome: 'A' });
    assert.match(t, /bradicardia sinusal/i); assert.match(t, /1º grau/);
    // estado do traçado sobrevive à normalização e não aparece em modelos sem traçado
    assert.equal(normalizarEstado(m, novo).ecg.v.fc, '45');
    assert.equal(normalizarEstado(acharModeloLaudo('abdome-total') || m, {}).ecg === undefined, !!acharModeloLaudo('abdome-total'));
});

test('bloqueios divisionais (SBC 2022, 7.1.3): QRS estreito e medidas de D3 e V2-V3', () => {
    const f = (v) => ids(analisarEcg(ecgMs(v))).filter((x) => x !== 'eixo');
    assert.deepEqual(f({ eixo_qrs: '-50', s_d3: '1.5', qrs_dur: '100' }), ['bdas']);
    assert.deepEqual(f({ eixo_qrs: '-40', s_d3: '1.5', qrs_dur: '100' }), []);       // eixo não chega a -45
    assert.deepEqual(f({ eixo_qrs: '-50', s_d3: '1.4', qrs_dur: '100' }), []);       // S em D3 < 15 mm
    assert.deepEqual(f({ eixo_qrs: '-50', s_d3: '1.5', qrs_dur: '130' }), ['qrs_largo']);       // QRS largo: sem divisional
    assert.deepEqual(f({ eixo_qrs: '100', r_d3: '1.6', qrs_dur: '100' }), ['bdpi']);
    assert.deepEqual(f({ eixo_qrs: '100', r_d3: '1.5', qrs_dur: '100' }), []);       // precisa ser > 15 mm
    assert.deepEqual(f({ r_v23: '1.5', qrs_dur: '100' }), ['bdam']);
    assert.deepEqual(f({ r_v23: '1.5', qrs_dur: '100', eixo_qrs: '-50' }), ['bdas'].filter(() => false));   // eixo desviado: não é BDAM
    assert.deepEqual(f({ r_v23: '1.5', qrs_dur: '100', eixo_qrs: '30' }), ['bdam']);
    assert.deepEqual(f({ r_v23: '1.4', qrs_dur: '100' }), []);
    assert.ok(analisarEcg(ecgMs({ r_v23: '1.5' })).avisos.some((a) => /QRS/.test(a)));
});

test('bloqueios de ramo: QRS ≥ 120 ms mais a morfologia marcada (SBC 2022, 7.1.1 e 7.1.2)', () => {
    const f = (v, extra) => analisarEcg(ecgMs(v, extra));
    const bre = f({ qrs_dur: '140', intrin: '60' }, { morf: ['sem_q', 'r_entalhada'], sexo: 'M' });
    assert.deepEqual(ids(bre), ['bre']); assert.equal(bre.sugestoes[0].opcao, 'bre'); assert.match(bre.sugestoes[0].motivo, /clássicos/);
    assert.doesNotMatch(f({ qrs_dur: '125', intrin: '60' }, { morf: ['sem_q', 'r_entalhada'], sexo: 'M' }).sugestoes[0].motivo, /clássicos/);
    assert.deepEqual(ids(f({ qrs_dur: '125' }, { morf: ['rsr_v1', 's_empastada'] })), ['brd']);
    assert.deepEqual(ids(f({ qrs_dur: '110' }, { morf: ['rsr_v1', 's_empastada'] })), []);       // QRS < 120 ms: não é bloqueio completo
    assert.ok(f({ qrs_dur: '130' }, { morf: ['sem_q', 'r_entalhada', 'rsr_v1', 's_empastada'] }).avisos.some((a) => /ao mesmo tempo/.test(a)));
    assert.deepEqual(normalizarEcg({ morf: ['sem_q', 'xx'] }).morf, ['sem_q']);
});

test('mais critérios numéricos da diretriz: AE por Morris/intervalo, flutter/FA, Romhilt-Estes, Brugada, Sgarbossa, VD, atleta, pediatria', () => {
    const f = (v, extra) => analisarEcg(ecgMs(v, extra));
    const ids2 = (r) => r.sugestoes.map((s) => s.id);
    assert.deepEqual(ids2(f({ p_dur: '125', p_int: '45' })), ['sae']);
    assert.deepEqual(ids2(f({ p_dur: '125' })), ['bia']);
    assert.deepEqual(ids2(f({ morris: '1' })), ['sae']);
    assert.deepEqual(ids2(f({ f_freq: '300' })), ['flut']);
    assert.deepEqual(ids2(f({ f_freq: '380' })), ['flut']);
    assert.deepEqual(ids2(f({ f_freq: '500' })), ['fa']);
    assert.deepEqual(ids2(f({ f_freq: '420' })).length, 1);
    assert.deepEqual(ids2(f({ f_freq: '440' })), []);          // entre 430 e 450: nenhuma faixa da diretriz
    // Romhilt-Estes: voltagem 3 + eixo 2 = 5
    const re = f({ qrs_per: '2.1', eixo_qrs: '-35' });
    assert.ok(ids2(re).includes('sve')); assert.match(re.sugestoes.find((x) => x.id === 'sve').motivo, /Romhilt-Estes: 5 pontos/);
    assert.ok(!ids2(f({ qrs_per: '2.1', intrin: '45' })).includes('sve'));         // 3 + 1 = 4
    assert.ok(ids2(f({ qrs_per: '2.1', intrin: '45', qrs_v56: '95' })).includes('sve'));   // 5
    assert.ok(!ids2(f({ qrs_per: '2.1' }, { morf: ['strain', 'digital'] })).includes('sve'));  // 3 + 1 = 4
    // Brugada
    assert.deepEqual(ids2(f({ j_v12: '0.2' }, { morf: ['coved'] })), ['brug']);
    assert.deepEqual(ids2(f({ j_v12: '0.15' }, { morf: ['sela'] })), ['brug2']);
    assert.equal(f({ j_v12: '0.15' }, { morf: ['sela'] }).sugestoes[0].opcao, null);
    assert.deepEqual(ids2(f({ j_v12: '0.2' })), ['brug_m']);
    // Sgarbossa: 5 + 3 + 2
    const sg = f({ sg_conc: '0.1', sg_depr: '0.1', sg_disc: '0.5' });
    assert.match(sg.sugestoes[0].texto, /10 pontos/); assert.match(sg.sugestoes[0].motivo, /elevada acurácia/);
    assert.match(f({ sg_depr: '0.1' }).sugestoes[0].texto, /3 pontos/);
    assert.deepEqual(ids2(f({ st_v4r: '0.11' })), ['vd']); assert.deepEqual(ids2(f({ st_v4r: '0.1' })), []);
    assert.deepEqual(ids2(f({ pr_desvio: '0.06' })), ['atrial']);
    assert.deepEqual(ids2(f({ n_infra: '6', st_avr: '0.06' })), ['global']);
    assert.deepEqual(ids2(f({ qrs_dur: '165', pr: '410', fc: '28' }, { morf: ['atleta'] })).filter((x) => x === 'atl'), ['atl']);
    assert.ok(f({ fc: '60' }, { morf: ['atleta'] }).avisos.some((a) => /Sokolow/.test(a)));
    // QTc: limite por sexo e pediatria
    assert.ok(ids2(f({ qt: '460', fc: '60' }, { sexo: 'M' })).includes('qtl_lim'));       // 460: acima de 450, não é > 460
    assert.ok(!ids2(f({ qt: '460', fc: '60' }, { sexo: 'F' })).includes('qtl_lim'));      // 470 é o limite das mulheres
    assert.ok(ids2(f({ qt: '450', fc: '60' }, { idade: '8' })).includes('qtl'));          // criança: > 440
    assert.ok(f({ fc: '60' }, { idade: '8' }).avisos.some((a) => /pediátrica/.test(a)));
});

test('SAD também pela porção positiva da P em V1; aviso aos 40 anos', () => {
    const ids3 = (v, e) => analisarEcg(ecgMs(v, e)).sugestoes.map((x) => x.id);
    assert.deepEqual(ids3({ p_v1: '0.16' }), ['sad']); assert.deepEqual(ids3({ p_v1: '0.15' }), []);
    assert.ok(analisarEcg(ecgMs({ st_supra_v13: '0.1' }, { sexo: 'M', idade: '40' })).avisos.some((a) => /40 anos exatos/.test(a)));
});

import { faixaPediatrica, FAIXAS_PEDIATRICAS } from './ecgCriterios.js';
test('faixas pediátricas (Tabela 13.2): idade em dias e em anos', () => {
    assert.equal(FAIXAS_PEDIATRICAS.length, 12);
    assert.equal(faixaPediatrica(normalizarEcg({ idade: '0', idadeDias: '2' })).rotulo, '1 a 3 dias');
    assert.equal(faixaPediatrica(normalizarEcg({ idade: '0', idadeDias: '100' })).rotulo, '3 a 6 meses');
    assert.equal(faixaPediatrica(normalizarEcg({ idade: '4' })).rotulo, '3 a 5 anos');
    assert.equal(faixaPediatrica(normalizarEcg({ idade: '30' })), null);
    assert.equal(faixaPediatrica(normalizarEcg({ idade: '0' })), null);
});
test('criança: FC e PR comparados à faixa pediátrica, sem limites de adulto', () => {
    const r = analisarEcg({ papel: false, idade: '4', v: { fc: '120', pr: '210', eixo_qrs: '150' } });
    assert.ok(!r.sugestoes.some((x) => ['taqui', 'bradi', 'bav1', 'eixo'].includes(x.id)));
    const f = r.sugestoes.find((x) => x.id === 'ped_fora');
    assert.ok(f && /PR 0,21 s/.test(f.texto + f.motivo) && /Eixo do QRS 150/.test(f.motivo) && !/FC/.test(f.motivo));
    const ok = analisarEcg({ papel: false, idade: '4', v: { fc: '100', pr: '120' } });
    assert.ok(!ok.sugestoes.some((x) => x.id === 'ped_fora'));
    assert.ok(analisarEcg({ papel: false, idade: '0', v: { fc: '100' } }).avisos.some((a) => /em dias/.test(a)));
});
test('FA: resposta ventricular pela FC (seção 3.2.4)', () => {
    const r = (fc) => analisarEcg({ papel: false, v: { f_freq: '500', fc } }).sugestoes.find((x) => x.id === 'fa_resp').motivo;
    assert.match(r('45'), /baixa resposta/); assert.match(r('70'), /adequado/); assert.match(r('100'), /leniente/); assert.match(r('130'), /elevada/); assert.match(r('85'), /entre as faixas/);
    assert.ok(!analisarEcg({ papel: false, v: { fc: '70' } }).sugestoes.some((x) => x.id === 'fa_resp'));
});
