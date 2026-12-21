import test from 'node:test';
import assert from 'node:assert/strict';
import { faixaDe, faixasEstenoseAci, faixasEstenoseVertebral } from './dopplerCarotideo.js';
import { medidasPreenchidas, validarModelo } from './laudoUs.js';
import { acharModeloLaudo } from '../data/laudosUs.js';

test('ACI: cada critério da Tabela 2 cai na faixa certa', () => {
    const t = (de) => faixasEstenoseAci(de);
    assert.match(t(['120', '30', '', '']), /VPS da ACI 120 cm\/s: faixa de abaixo de 50%.*VDF da ACI 30 cm\/s: faixa de abaixo de 50%/);
    assert.match(t(['180', '', '', '']), /faixa de 50 a 69%/);
    assert.match(t(['300', '', '', '']), /faixa de 70 a 89%/);
    assert.match(t(['450', '', '', '']), /acima de 90%/);
    assert.match(t(['', '85', '', '']), /faixa de 60 a 69%/);
    assert.match(t(['', '120', '', '']), /faixa de 70 a 79%/);
    assert.match(t(['', '150', '', '']), /80% ou mais/);
    assert.match(t(['300', '', '60', '']), /VPS ACI \/ VPS ACC 5: faixa de 70 a 89%|VPS ACI \/ VPS ACC 5: faixa de 70 a 89/);
    assert.match(t(['300', '', '', '15']), /VPS ACI \/ VDF ACC 20: faixa de 70 a 79%/);
    assert.match(t(['', '80', '', '20']), /VDF ACI \/ VDF ACC 4: faixa de 50 a 79%/);
    assert.equal(t(['', '', '', '']), null);
});
test('Tabela 2: arredondamento à precisão dos cortes e lacuna', () => {
    assert.equal(faixasEstenoseAci(['', '', '', '']), null);
    assert.ok(faixaDe({ linhas: [[[null, 1], 'a'], [[3, null], 'b']] }, 2) === null);
    assert.match(faixasEstenoseAci(['', '69.6', '', '']), /60 a 69%/);   // 69,6 arredonda a 70 (precisão inteira da tabela)
});
test('vertebral proximal: cortes da Tabela 6', () => {
    assert.match(faixasEstenoseVertebral(['90', '', '']), /atinge o corte ≥ 85 da coluna <50%/);
    assert.match(faixasEstenoseVertebral(['150', '', '']), /≥ 140 da coluna 50-69%/);
    assert.match(faixasEstenoseVertebral(['220', '50', '40']), /≥ 210 da coluna 70-99%.*IVV.*4,4.*≥ 4 da coluna 70-99%.*VDF.*40.*≥ 35 da coluna 50-69%/);
    assert.match(faixasEstenoseVertebral(['60', '', '']), /abaixo do primeiro corte/);
});
test('modelo Doppler de carótidas e vertebrais: válido, calcula e cita a diretriz', () => {
    const m = acharModeloLaudo('doppler-carotidas');
    assert.deepEqual(validarModelo(m), []);
    assert.ok(m.referencias.includes('dic_carotidas2023'));
    const o = m.orgaos.find((x) => x.id === 'carotida_direito');
    const lin = medidasPreenchidas(o, { medidas: { vps: '250', vdf: '60', vps_acc: '70', vdf_acc: '20' } });
    assert.ok(lin.some((l) => l.id === 'r_vps' && l.valor === '3,57'));
    assert.ok(lin.some((l) => l.id === 'faixas_aci' && /70 a 89%/.test(l.valor) && /a graduação final é do médico/.test(l.valor)));
    const ov = m.orgaos.find((x) => x.id === 'vertebral_direito');
    assert.ok(medidasPreenchidas(ov, { medidas: { vps_origem: '150', vps_v2: '50' } }).some((l) => l.id === 'ivv' && l.valor === '3,00'));
});
