import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretarData, mascararData, isoParaTexto, validarDMA } from './campoData.js';

const HOJE = '2026-11-18';
const nasc = { nascimento: true, hoje: HOJE };

test('interpretarData aceita colar a data inteira em vários formatos', () => {
    for (const t of ['22/09/1985', '22-09-1985', '22.09.1985', '22 09 1985', '22091985', '1985-09-22', '22/9/1985', ' 22/09/1985 ']) {
        const r = interpretarData(t, nasc);
        assert.equal(r.estado, 'ok', t);
        assert.equal(r.iso, '1985-09-22', t);
    }
    assert.equal(interpretarData('2/9/1985', nasc).texto, '02/09/1985');
});

test('data impossível nunca é aceita (mês 13, 30/02, 29/02 em ano comum, dia 0)', () => {
    for (const t of ['02/13/2014', '30/02/1986', '29/02/2023', '00/05/2000', '31/04/2000', '15/00/2000', '32/01/2000']) {
        for (const opc of [nasc, { nascimento: false, hoje: HOJE }]) assert.equal(interpretarData(t, opc).estado, 'erro', t);
    }
    assert.equal(interpretarData('29/02/2024', nasc).iso, '2024-02-29');   // bissexto
    assert.equal(interpretarData('29/02/2000', nasc).iso, '2000-02-29');
    assert.equal(interpretarData('29/02/1900', nasc).estado, 'erro');       // 1900 não é bissexto
    assert.match(interpretarData('02/13/2014', nasc).msg, /Mês 13/);
});

test('nascimento não aceita futuro; outras datas aceitam', () => {
    assert.equal(interpretarData('19/11/2026', nasc).estado, 'erro');
    assert.match(interpretarData('19/11/2026', nasc).msg, /futuro/);
    assert.equal(interpretarData('18/11/2026', nasc).estado, 'ok');   // hoje vale
    assert.equal(interpretarData('19/11/2026', { nascimento: false, hoje: HOJE }).iso, '2026-11-19');
    assert.equal(interpretarData('01/01/2030', { nascimento: false, hoje: HOJE }).iso, '2030-01-01');
    assert.equal(interpretarData('01/01/1899', nasc).estado, 'erro');
});

test('ano de 2 dígitos só ao sair do campo; nascimento escolhe o século que não cai no futuro', () => {
    assert.equal(interpretarData('22/09/85', nasc).estado, 'incompleto');
    assert.equal(interpretarData('22/09/85', { ...nasc, final: true }).iso, '1985-09-22');
    assert.equal(interpretarData('22/09/20', { ...nasc, final: true }).iso, '2020-09-22');
    assert.equal(interpretarData('22/09/30', { ...nasc, final: true }).iso, '1930-09-22');
    assert.equal(interpretarData('22/09/30', { nascimento: false, final: true, hoje: HOJE }).iso, '2030-09-22');
});

test('vazio, incompleto e lixo', () => {
    assert.equal(interpretarData('').estado, 'vazio');
    assert.equal(interpretarData('22/09').estado, 'incompleto');
    assert.equal(interpretarData('22/09', { final: true }).estado, 'erro');
    assert.equal(interpretarData('abc', nasc).estado, 'erro');
});

test('mascararData: dígitos ganham barras sozinhas; barras digitadas são respeitadas', () => {
    assert.equal(mascararData('22091985'), '22/09/1985');
    assert.equal(mascararData('2209'), '22/09');
    assert.equal(mascararData('220'), '22/0');
    assert.equal(mascararData('22/09/19851234'), '22/09/1985');
    assert.equal(mascararData('2/9/1985'), '2/9/1985');
    assert.equal(mascararData('2/'), '2/');
    assert.equal(mascararData('22a09'), '22/09');
    assert.equal(mascararData('22/091'), '22/09/1');          // digitando devagar: o dígito que passa vai para a parte seguinte
    assert.equal(mascararData('22/09/19'), '22/09/19');
    assert.equal(mascararData('2/91985'), '2/91/985');
});

test('isoParaTexto e validarDMA', () => {
    assert.equal(isoParaTexto('1985-09-22'), '22/09/1985');
    assert.equal(isoParaTexto(''), '');
    assert.equal(validarDMA(31, 12, 2100).iso, '2100-12-31');
});
