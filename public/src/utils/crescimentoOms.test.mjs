import test from 'node:test';
import assert from 'node:assert/strict';
import { CURVAS_OMS as C } from '../data/curvasOms.js';
import { calcularIndicador, normalCdf, zLms, zAjustado, valorNoZ, idadeEmDias, lmsPorIdade, lmsPesoEstatura, classificar } from './crescimentoOms.js';

const perto = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b}`);

test('curva normal', () => {
    perto(normalCdf(0), 0.5, 1e-7); perto(normalCdf(1.96), 0.975, 1e-4); perto(normalCdf(-1), 0.1587, 1e-4);
});

test('z-score confere com os pontos SD da própria tabela da OMS (menino, dia 0)', () => {
    // linha do dia 0 (peso para a idade): M 3,3464; SD3neg 2,08; SD2neg 2,459; SD1neg 2,881 (a tabela arredonda a 3 casas)
    const z = (v) => calcularIndicador(C, { indicador: 'pi', sexo: 'M', idadeDias: 0, valor: v }).z;
    perto(z(3.3464), 0, 1e-9); perto(z(2.459), -2, 0.01); perto(z(2.08), -3, 0.01); perto(z(2.881), -1, 0.01);
    // comprimento para a idade, menino, dia 0: SD4neg = 42,312 (L = 1)
    perto(calcularIndicador(C, { indicador: 'ei', sexo: 'M', idadeDias: 0, valor: 42.312 }).z, -4, 0.01);
});

test('inverso e z ajustado da cauda', () => {
    const [L, M, S] = C.m.pi0[0];
    perto(zLms(valorNoZ(L, M, S, 2.5), L, M, S), 2.5, 1e-9);
    assert.equal(zAjustado(valorNoZ(L, M, S, 2), L, M, S) > 1.99, true);
    const r = calcularIndicador(C, { indicador: 'pi', sexo: 'M', idadeDias: 0, valor: 1.5 });
    assert.equal(r.ajustado, true); assert.ok(r.z > zLms(1.5, L, M, S) - 1e-9);   // o ajustado é menos extremo que a extrapolação
    // estatura para a idade não é ajustada
    assert.equal(calcularIndicador(C, { indicador: 'ei', sexo: 'M', idadeDias: 100, valor: 40 }).ajustado, false);
});

test('tabelas: 0-5 anos por dia, 5-19 anos por mês, peso para a estatura por faixa', () => {
    assert.equal(C.m.pi0.length, 1857); assert.equal(C.f.imc0.length, 1857);
    assert.equal(C.m.ei5.dados.length, 168); assert.equal(C.m.pi5.dados.length, 60);
    assert.deepEqual(lmsPorIdade(C, 'M', 'pi', 0), C.m.pi0[0]);
    assert.ok(lmsPorIdade(C, 'F', 'ei', 4000));                        // 5-19 anos
    assert.equal(lmsPorIdade(C, 'F', 'pi', 4500), null);               // peso/idade só até 120 meses
    assert.ok(lmsPesoEstatura(C, 'F', 400, 72.3));                      // comprimento (menos de 24 meses)
    assert.equal(lmsPesoEstatura(C, 'F', 400, 120), null);              // fora de 45-110 cm
    assert.ok(lmsPesoEstatura(C, 'M', 1000, 100));                      // estatura (24 meses ou mais)
});

test('idade em dias, limites e classificação', () => {
    assert.equal(idadeEmDias('2026-01-01', '2026-01-31'), 30);
    assert.equal(idadeEmDias('2026-02-01', '2026-01-31'), null);
    assert.match(calcularIndicador(C, { indicador: 'pc', sexo: 'M', idadeDias: 2000, valor: 50 }).erro, /não tem curva/);
    assert.match(calcularIndicador(C, { indicador: 'pe', sexo: 'F', idadeDias: 400, valor: 9, estaturaCm: 120 }).erro, /fora da tabela/);
    assert.equal(classificar('imc', 1.5, 1000), 'risco de sobrepeso');
    assert.equal(classificar('imc', 1.5, 3650), 'sobrepeso');
    assert.equal(classificar('imc', -2.5, 1000), 'magreza');
    assert.equal(classificar('ei', -2.5, 100), 'baixa estatura para a idade');
    assert.equal(classificar('pi', 0, 100), 'peso adequado para a idade');
});
