import test from 'node:test';
import assert from 'node:assert/strict';
import { parseComando } from './comandoPosologia.js';
import { interpretarPosologia as ip } from './interpretaPosologia.js';
import { buildFormula } from './doseFormulas.js';

const frase = (t) => parseComando(t).frase;

test('dose por peso, m² e gotas/kg ligam à fórmula', () => {
    assert.match(frase('15mg/kg vo 6/6h 3d'), /\$\{15\*peso\} mg/);
    assert.match(frase('75mg/m2 iv 1x/dia 3d'), /\$\{75\*sc\} mg/);
    assert.match(frase('0,5ml/kg vo 8/8h 3d'), /peso/);
    assert.match(frase('2gotas/kg vo 6/6h 3d'), /peso/);
    assert.match(frase('50mg/kg/dia vo 8/8h 7d'), /peso\/doses_dia/);
});
test('colher de chá e de sopa mostram o mL entre parênteses', () => {
    assert.equal(frase('1csopa vo 3x 5d'), 'Tomar 1 colher de sopa (15 mL) por via oral, 3 vezes ao dia, por 5 dias.');
    assert.match(frase('1ccha vo 2x 5d'), /1 colher de chá \(5 mL\)/);
});
test('tópico sem dose vira só aplicação', () => {
    assert.equal(frase('top 2x/dia 14d'), 'Aplicar por via tópica, 2 vezes ao dia, por 14 dias.');
});
test('manhã, noite e ao deitar sozinhos valem 1 vez ao dia', () => {
    assert.match(frase('1cp vo noite uc'), /1 vez ao dia, à noite/);
    assert.match(frase('1cp vo manhã uc'), /1 vez ao dia, pela manhã/);
});
test('unidades de infusão não pedem frequência', () => {
    assert.equal(frase('5ml/h iv'), 'Administrar 5 mL/h por via intravenosa. Em infusão contínua.');
    assert.equal(parseComando('5ml/h iv').erros.length, 0);
});
test('mg/kg/dia sem doses por dia dá erro; com dividido em N doses funciona', () => {
    assert.ok(parseComando('50mg/kg/dia vo 7d').erros.length);
    const r = ip('50 mg/kg/dia dividido em 3 doses por 7 dias, via oral');
    assert.equal(r.comando, '50mg/kg/dia 3x/dia 7dias vo');
    assert.deepEqual(r.desconhecidos, []);
});
test('interpretador: colher, mg/kg, m², diluição e infusão', () => {
    assert.match(ip('Tomar 1 colher de sopa por via oral 3 vezes ao dia por 5 dias').comando, /1\s*csopa/);
    assert.match(ip('Tomar 15 mg/kg por via oral de 6/6 horas por 3 dias').comando, /15mg\/kg/);
    assert.match(ip('Administrar 75 mg/m2 por via intravenosa 1 vez ao dia por 3 dias').comando, /75mg\/m2/);
    assert.match(ip('Infundir 5 mL/h por via intravenosa em infusão contínua').comando, /5ml\/h/);
});
test('modelo mgm2_dose multiplica pela superfície', () => {
    assert.match(buildFormula('mgm2_dose', { x: '75' }), /75\*sc/);
});
test('xícara, copo e colher de sobremesa mostram o mL', () => {
    assert.match(frase('1xcha vo 2x 5d'), /1 xícara de chá \(240 mL\)/);
    assert.match(frase('1xcafe vo 2x 5d'), /1 xícara de café \(50 mL\)/);
    assert.match(frase('1csobr vo 2x 5d'), /colher de sobremesa \(10 mL\)/);
    assert.match(ip('Tomar 1 xícara de chá por via oral 2 vezes ao dia por 5 dias').comando, /1\s*xcha/);
    assert.match(ip('Tomar 1 colher de sobremesa por via oral 2 vezes ao dia por 5 dias').comando, /csobr/);
});
test('colírio, otológico e pomada: local de aplicação, fina camada e cm', () => {
    assert.equal(frase('1gota oft cadaolho 6/6h 7d'), 'Instilar 1 gota por via oftálmica, de 6/6 horas, por 7 dias. Em cada olho.');
    assert.match(frase('4gotas oto ouvidoesq 8/8h 5d'), /por via otológica.*No ouvido esquerdo\./);
    assert.match(frase('5gotas oto orelhaafetada 8/8h 7d'), /Na orelha afetada\./);
    assert.equal(frase('camada top regiaoafetada 2x 14d'), 'Aplicar fina camada por via tópica, 2 vezes ao dia, por 14 dias. Na região afetada.');
    assert.equal(frase('1cm oft saco olhodir 8/8h 7d'), 'Aplicar 1 cm de pomada por via oftálmica, de 8/8 horas, por 7 dias. No saco conjuntival. No olho direito.');
    // siglas de lado (od/oe) não são aceitas: ficam marcadas, nunca em silêncio
    assert.deepEqual(parseComando('1gota oft od 6/6h 7d').desconhecidos, ['od']);
});
test('interpretador: local do olho/ouvido, fina camada e cm de pomada sem perder palavras', () => {
    const f = (t) => ip(t).resultado.frase;
    assert.match(f('Instilar 1 gota em cada olho de 6/6 horas por 7 dias'), /Em cada olho\./);
    assert.match(f('Aplicar 1 gota em ambos os olhos 2x ao dia'), /Em ambos os olhos\./);
    assert.match(f('Pingar 5 gotas na orelha afetada de 8/8 horas por 7 dias'), /Na orelha afetada\./);
    assert.equal(f('Aplicar fina camada na região afetada 2 vezes ao dia por 14 dias'), 'Aplicar fina camada por via tópica, 2 vezes ao dia, por 14 dias. Na região afetada.');
    assert.equal(f('Aplicar 1 cm de pomada no saco conjuntival do olho direito 3 vezes ao dia por 7 dias'), 'Aplicar 1 cm de pomada por via oftálmica, 3 vezes ao dia, por 7 dias. No saco conjuntival do olho direito.');
    assert.equal(ip('Aplicar uma fina camada de creme na região afetada 2 vezes ao dia').desconhecidos.length, 0);
});
