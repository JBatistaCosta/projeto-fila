import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretarPosologia as ip } from './interpretaPosologia.js';

const f = (t) => ip(t).resultado.frase;
test('frases comuns viram estrutura', () => {
    assert.equal(f('Tomar 1 comprimido por via oral de 8 em 8 horas por 7 dias'), 'Tomar 1 comprimido por via oral, de 8/8 horas, por 7 dias.');
    assert.equal(f('Tomar 1 comprimido por via oral, 2 vezes ao dia, após as refeições, por 30 dias'), 'Tomar 1 comprimido por via oral, 2 vezes ao dia, após as refeições, por 30 dias.');
    assert.equal(f('Tomar 1 cápsula via oral a cada 12 horas durante 10 dias se dor'), 'Tomar 1 cápsula por via oral, de 12/12 horas, por 10 dias, se dor.');
    assert.match(f('Usar 1 gota em cada olho de 6 em 6 horas'), /por via oftálmica, de 6\/6 horas/);
    assert.ok(ip('Tomar 1 comprimido por via oral de 8/8 horas por 7 dias').completo);
});
test('fases e doses por horário', () => {
    assert.match(f('Tomar 4 comprimidos por via oral uma vez ao dia por 5 dias, depois 2 comprimidos por 5 dias'), /Em seguida, tomar 2 comprimidos/);
    const r = ip('Aplicar 10 UI por via subcutânea pela manhã e 6 UI à noite, uso contínuo');
    assert.equal(r.resultado.frase, 'Aplicar 10 UI pela manhã e 6 UI à noite, por via subcutânea, todos os dias, uso contínuo.');
    assert.ok(r.completo);
});
test('nada em silêncio: o que falta ou não se entende fica marcado', () => {
    const a = ip('Tomar meio comprimido por via oral à noite, uso contínuo');
    assert.equal(a.completo, false);
    assert.ok(a.resultado.erros.some((e) => /frequência/.test(e)));
    const b = ip('Tomar 1 comprimido por via oral de 8/8 horas por 7 dias com bastante água');
    assert.equal(b.completo, false);
    assert.ok(b.desconhecidos.length);
    assert.equal(ip('texto qualquer sem dose').resultado.posologias.length, 0);
});

test('condição com várias palavras e semanal', () => {
    assert.match(f('Tomar 20 gotas por via oral de 6 em 6 horas se dor ou febre'), /, se dor ou febre\.$/);
    assert.match(f('Tomar 1 comprimido por via oral 1 vez por semana, uso contínuo'), /1 vez por semana, uso contínuo/);
});
