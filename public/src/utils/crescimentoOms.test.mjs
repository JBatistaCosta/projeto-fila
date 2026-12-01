import test from 'node:test';
import assert from 'node:assert/strict';
import { CURVAS_OMS as C } from '../data/curvasOms.js';
import { calcularIndicador, calcularVelocidade, curvaIndicador, ZS_PERCENTIS, normalCdf, zLms, zAjustado, valorNoZ, idadeEmDias, lmsPorIdade, lmsPesoEstatura, classificar } from './crescimentoOms.js';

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

test('perímetro do braço e pregas: tabela diária de 91 a 1856 dias; a mediana dá z = 0', () => {
    for (const k of ['pb0', 'pt0', 'ps0']) { assert.equal(C.m[k].ini, 91); assert.equal(C.f[k].dados.length, 1766); }
    const [, M] = lmsPorIdade(C, 'M', 'pb', 91);
    assert.ok(Math.abs(calcularIndicador(C, { indicador: 'pb', sexo: 'M', idadeDias: 91, valor: M }).z) < 1e-9);
    assert.match(calcularIndicador(C, { indicador: 'pb', sexo: 'M', idadeDias: 90, valor: 13 }).erro, /3 meses/);
    assert.match(calcularIndicador(C, { indicador: 'pt', sexo: 'F', idadeDias: 2000, valor: 8 }).erro, /não tem curva/);
    // ponto da tabela da OMS: prega subescapular de menina no dia 1856 na mediana
    const r = calcularIndicador(C, { indicador: 'ps', sexo: 'F', idadeDias: 1000, valor: lmsPorIdade(C, 'F', 'ps', 1000)[1] });
    assert.ok(Math.abs(r.z) < 1e-9 && r.ajustado === false);
});

test('velocidades: pontos da tabela da OMS (peso de menino, intervalo de 1 mês, 0 a 4 semanas)', () => {
    // tabela: -2 SD = 321 g, mediana = 1023 g, +2 SD = 1608 g (Delta = 400 g)
    const z = (x) => calcularVelocidade(C, { tipo: 'vp', sexo: 'M', idade1Dias: 0, idade2Dias: 30, incremento: x }).z;
    assert.ok(Math.abs(z(321) + 2) < 0.01 && Math.abs(z(1023)) < 0.01 && Math.abs(z(1608) - 2) < 0.01);
    const r = calcularVelocidade(C, { tipo: 'vc', sexo: 'M', idade1Dias: 0, idade2Dias: 61, incremento: 8.5 });   // comprimento 0-2 meses, mediana 8,5 cm
    assert.ok(Math.abs(r.z) < 0.05); assert.equal(r.intervalo, 2);
    assert.equal(r.classificacao, 'velocidade dentro do esperado (entre -2 e +2)');
    assert.match(calcularVelocidade(C, { tipo: 'vp', sexo: 'F', idade1Dias: 0, idade2Dias: 30, incremento: 200 }).classificacao, /abaixo do esperado/);
});

test('velocidades: intervalo sem tabela, idade inicial fora da tabela e datas invertidas viram erro', () => {
    assert.match(calcularVelocidade(C, { tipo: 'vc', sexo: 'M', idade1Dias: 0, idade2Dias: 45, incremento: 5 }).erro, /2, 3, 4 e 6 meses/);
    assert.match(calcularVelocidade(C, { tipo: 'vh', sexo: 'F', idade1Dias: 500, idade2Dias: 561, incremento: 1 }).erro, /até 10 meses/);
    assert.match(calcularVelocidade(C, { tipo: 'vp', sexo: 'M', idade1Dias: 100, idade2Dias: 100, incremento: 1 }).erro, /posterior/);
    assert.match(calcularVelocidade(C, { tipo: 'vp', sexo: 'M', idade1Dias: 900, idade2Dias: 930, incremento: 1 }).erro, /até 11 meses/);
    assert.equal(calcularVelocidade(C, { tipo: 'vp', sexo: 'M', idade1Dias: 330, idade2Dias: 360, incremento: 100 }).intervalo, 1);   // 10 a 11 meses ainda tem linha
});

test('gráfico: curvas por faixa de idade e SVG com o ponto', async () => {
    const { svgCurvas } = await import('./graficoCurvas.js');
    const c = curvaIndicador(C, 'M', 'pi', 400);
    assert.equal(c.series.length, 7); assert.ok(c.xs.length > 200 && c.xs[0] === 0);
    assert.ok(c.series.every((s) => s.ys.length === c.xs.length));
    // mediana (z = 0) do dia 0 de menino = 3,3464 kg
    assert.ok(Math.abs(c.series.find((s) => s.z === 0).ys[0] - 3.3464) < 1e-3);
    assert.ok(curvaIndicador(C, 'F', 'ei', 4000).xs[0] === 61);
    assert.equal(curvaIndicador(C, 'F', 'pb', 500).xs[0] > 2.9, true);          // braço começa aos 3 meses
    const pe = curvaIndicador(C, 'F', 'pe', 400); assert.equal(pe.eixo, 'cm'); assert.equal(pe.xs[0], 45);
    const svg = svgCurvas({ titulo: 'T', xRotulo: 'x', yRotulo: 'y', eixo: 'meses', xs: c.xs, series: c.series, ponto: { x: 13, y: 9, texto: 'z 0,5' } });
    assert.match(svg, /^<svg/); assert.match(svg, /<circle/); assert.match(svg, /z 0,5/);
    assert.doesNotMatch(svgCurvas({ titulo: 'T', xRotulo: 'x', yRotulo: 'y', eixo: 'meses', xs: c.xs, series: c.series, ponto: { x: 200, y: 9, texto: 'z' } }), /<circle/);   // fora da faixa: sem ponto, com aviso
});

test('gráfico em percentis: P50 = mediana e P3/P97 batem com z de ±1,88', () => {
    const cp = curvaIndicador(C, 'M', 'pi', 400, ZS_PERCENTIS.map((q) => q.z));
    assert.equal(cp.series.length, 5);
    const med = curvaIndicador(C, 'M', 'pi', 400).series.find((s) => s.z === 0).ys;
    assert.deepEqual(cp.series[2].ys, med);
    assert.ok(Math.abs(normalCdf(-1.8808) * 100 - 3) < 0.01 && Math.abs(normalCdf(1.0364) * 100 - 85) < 0.01);
});

test('eixo da idade: só os anos têm número; meses intermediários são traços', async () => {
    const { rotuloIdade, marcasIdade, svgCurvas } = await import('./graficoCurvas.js');
    assert.deepEqual([0, 5, 6, 12, 18, 30, 60, 126].map(rotuloIdade), ['0', '5 m', '6 m', '1 a', '1 a 6 m', '2 a 6 m', '5 a', '10 a 6 m']);
    assert.deepEqual(marcasIdade(0, 60), { maiores: [0, 12, 24, 36, 48, 60], menores: [3, 6, 9, 15, 18, 21, 27, 30, 33, 39, 42, 45, 51, 54, 57] });
    assert.deepEqual(marcasIdade(61, 228).maiores, [72, 84, 96, 108, 120, 132, 144, 156, 168, 180, 192, 204, 216, 228]);
    assert.deepEqual(marcasIdade(61, 228).menores.slice(0, 3), [66, 78, 90]);
    const c = curvaIndicador(C, 'M', 'pi', 400);
    const svg = svgCurvas({ titulo: 'T', xRotulo: 'x', yRotulo: 'y', eixo: 'meses', xs: c.xs, series: c.series, ponto: null });
    const rotulos = [...svg.matchAll(/text-anchor="middle" fill="#475569">([^<]+)</g)].map((m) => m[1]);
    assert.ok(['1 a', '2 a', '5 a'].every((t) => rotulos.includes(t)) && !rotulos.some((t) => /m$/.test(t)), 'só anos com número');
});
