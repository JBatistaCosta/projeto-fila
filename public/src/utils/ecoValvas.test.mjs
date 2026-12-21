import test from 'node:test';
import assert from 'node:assert/strict';
import { criteriosEstenoseAortica, criteriosInsuficienciaMitral, criteriosInsuficienciaAortica } from './ecoValvas.js';
import { medidasPreenchidas, validarModelo } from './laudoUs.js';
import { acharModeloLaudo } from '../data/laudosUs.js';

test('estenose aórtica: faixas do quadro de gravidade', () => {
    assert.match(criteriosEstenoseAortica(['4.5', '48', '0.8', '', '']), /importante: área valvar 0,8 cm².*gradiente médio 48 mmHg.*velocidade máxima 4,5 m\/s/);
    assert.match(criteriosEstenoseAortica(['', '30', '1.3', '', '']), /moderada: área 1,3 cm² \(1,1 a 1,5\); gradiente médio 30 mmHg/);
    assert.match(criteriosEstenoseAortica(['', '15', '1.8', '', '']), /discreta: área 1,8 cm² \(> 1,5\); gradiente médio 15 mmHg/);
    assert.match(criteriosEstenoseAortica(['5.2', '65', '0.6', '', '']), /crítica/);
    assert.match(criteriosEstenoseAortica(['', '35', '0.9', '', '']), /discordantes/);
    assert.equal(criteriosEstenoseAortica(['', '', '', '', '']), null);
});
test('insuficiência mitral primária e aórtica: faixa de cada parâmetro', () => {
    const im = criteriosInsuficienciaMitral(['45', '55', '65', '0.8', '0.45']);
    assert.equal((im.match(/importante/g) || []).length, 5);
    assert.match(criteriosInsuficienciaMitral(['25', '35', '40', '0.5', '0.3']), /área do jato 25 % do AE: faixa moderada.*EROA 0,3 cm²: faixa moderada/);
    assert.match(criteriosInsuficienciaMitral(['10', '', '', '0.2', '0.1']), /faixa discreta.*vena contracta 0,2 cm: faixa discreta.*EROA 0,1 cm²: faixa discreta/);
    assert.match(criteriosInsuficienciaAortica(['0.7', '55', '65', '']), /vena contracta 0,7 cm: faixa importante.*fração regurgitante 55 %: faixa importante/);
    assert.match(criteriosInsuficienciaAortica(['', '', '', '0.2']), /EROA 0,2 cm²: faixa moderada/);
    assert.match(criteriosInsuficienciaAortica(['', '', '', '0.5']), /acima da última faixa/);
});
test('modelo de ecocardiograma: válido, na categoria Eco, calcula e cita a fonte', () => {
    const m = acharModeloLaudo('eco-transtoracico');
    assert.deepEqual(validarModelo(m), []);
    assert.equal(m.modalidade, 'eco');
    assert.deepEqual(m.referencias, ['sbc_valvopatias2026', 'dic_strain2023', 'sbc_scassst2021']);
    const o = m.orgaos.find((x) => x.id === 'aortica');
    const lin = medidasPreenchidas(o, { medidas: { ao_vmax: '4,2', ao_grad: '45', ao_ava: '0,9' } });
    assert.ok(lin.some((l) => l.id === 'crit_eao' && /importante/.test(l.valor) && /gravidade final é do médico/.test(l.valor)));
    const d = m.orgaos.find((x) => x.id === 'diastolica');
    assert.ok(medidasPreenchidas(d, { medidas: { onda_e: '80', onda_a: '60' } }).some((l) => l.id === 'relacao_ea' && l.valor === '1,33'));
});
