import test from 'node:test';
import assert from 'node:assert/strict';
import { secaoFarmacologica, dividirSecao, extrairFarmacocinetica } from './farmacologiaPdf.mjs';

const BULA = `
2. RESULTADOS DE EFICÁCIA
Texto qualquer.
3. CARACTERÍSTICAS FARMACOLÓGICAS
Propriedades Farmacodinâmicas
A droga é um antibiótico que inibe a síntese da parede celular.
Propriedades Farmacocinéticas
Eliminação
A meia-vida média de eliminação é de aproximadamente 2 horas. O clearance corpóreo total médio é de 120 mL/min.
Pacientes Idosos
A meia-vida foi de 3,5 horas nos idosos.
Crianças e Adolescentes
O volume médio de distribuição foi de 0,3 L/kg. A biodisponibilidade foi de 82% após injeção IM.
Tabela 4: Concentrações médias de excreção 500 mg 0-4 292
4. CONTRAINDICAÇÕES
Hipersensibilidade.
`;

test('secaoFarmacologica pega só a seção 3', () => {
    const s = secaoFarmacologica(BULA);
    assert.ok(s.includes('inibe a síntese'));
    assert.ok(!s.includes('Hipersensibilidade'));
    assert.ok(!s.includes('Texto qualquer'));
});

test('dividirSecao separa mecanismo e farmacocinética', () => {
    const d = dividirSecao(secaoFarmacologica(BULA));
    assert.match(d.farmacodinamica, /parede celular/);
    assert.match(d.farmacocinetica, /meia-vida/);
});

test('extrai meia-vida, clearance, volume e biodisponibilidade com a população do subtítulo', () => {
    const r = extrairFarmacocinetica(BULA);
    const por = (p, pop) => r.find((x) => x.parametro === p && x.populacao === pop);
    assert.deepEqual(por('meia_vida', 'geral').valores, ['2 horas']);
    assert.deepEqual(por('clearance', 'geral').valores, ['120 mL/min']);
    assert.deepEqual(por('meia_vida', 'idosos').valores, ['3,5 horas']);
    assert.deepEqual(por('volume_distribuicao', 'crianças').valores, ['0,3 L/kg']);
    assert.deepEqual(por('biodisponibilidade', 'crianças').valores, ['82%']);
});

test('ignora linhas de tabela', () => {
    assert.ok(!extrairFarmacocinetica(BULA).some((x) => /Tabela 4/.test(x.trecho)));
});
