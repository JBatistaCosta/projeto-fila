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
    const a = ip('Tomar meio comprimido por via oral, uso contínuo');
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

test('catálogo: dias da semana, alternados, mensal, ciclo, dias do mês, início e observações', () => {
    assert.match(f('Tomar 1 comprimido por via oral às segundas, quartas e sextas, uso contínuo'), /às segundas, quartas e sextas/);
    assert.match(f('Tomar 1 comprimido por via oral em dias alternados por 30 dias'), /a cada 2 dias/);
    assert.match(f('Aplicar 1 ampola por via intramuscular 1 vez por mês, uso contínuo'), /1 vez ao mês/);
    assert.match(f('Tomar 1 comprimido por via oral 1 vez ao dia por 21 dias, pausa de 7 dias, repetir por 6 ciclos'), /pausar por 7 dias e repetir o ciclo, num total de 6 ciclos/);
    assert.match(f('Aplicar 1 ampola por via intramuscular nos dias 1 e 15 de cada mês por 6 meses'), /nos dias 1 e 15 de cada mês, por 6 meses/);
    assert.ok(ip('Iniciar em 15/12: tomar 1 comprimido por via oral 1 vez ao dia por 30 dias').resultado.inicio);
    assert.match(f('Tomar 1 comprimido por via oral de 12 em 12 horas por 7 dias. Evitar exposição ao sol.'), /Evitar exposição ao sol\.$/);
    assert.match(f('Tomar 1 comprimido por via oral 1 vez ao dia até acabar'), /[Aa]té acabar/);
    assert.match(f('Tomar 1 comprimido e meio por via oral 1 vez ao dia por 7 dias'), /1,5 comprimido/);
    assert.match(f('Aplicar 10 UI por via subcutânea antes do café e 6 UI antes do jantar, uso contínuo'), /10 UI antes do café da manhã e 6 UI antes do jantar/);
    assert.match(f('Usar 4 gotas no ouvido direito de 8 em 8 horas por 7 dias'), /[Oo]uvido direito/);
    assert.match(f('Inalar 2 jatos de 12 em 12 horas, uso contínuo'), /via inalatória/);
});

import { avisosDeEscrita } from './interpretaPosologia.js';
test('siglas e esquema em números; avisos de escrita de risco', () => {
    assert.match(f('1 cp VO BID por 7 dias'), /2 vezes ao dia, por 7 dias/);
    assert.match(f('1 cp VO 12/12h AC por 10 dias'), /antes das refeições/);
    assert.equal(f('1-0-1 cp vo por 30 dias'), 'Tomar 1 comprimido pela manhã e à noite, por via oral, todos os dias, por 30 dias.');
    assert.match(f('1 cp VO SN'), /se necessário/);
    assert.match(f('Tomar 1 comprimido por via oral às 8h, 14h e 20h por 7 dias'), /às 8h, às 14h e às 20h/);
    assert.ok(avisosDeEscrita('1 cp VO QD').some((a) => /QID ou QOD/.test(a)));
    assert.ok(avisosDeEscrita('10 U SC').some((a) => /UI/.test(a)));
    assert.ok(avisosDeEscrita('Tomar 5,0 mg').some((a) => /Zero à direita/.test(a)));
    assert.ok(avisosDeEscrita('1 cp ACM').some((a) => /critério médico/.test(a)));
    assert.equal(avisosDeEscrita('Tomar 1 comprimido por via oral de 8 em 8 horas').length, 0);
});
test('titulação com continuação e orientação no meio da frase', () => {
    const r = ip('Tomar 1 comprimido por via oral 1 vez ao dia por 7 dias, depois 2 comprimidos 1 vez ao dia por 7 dias, depois 3 comprimidos 1 vez ao dia, uso contínuo');
    assert.ok(r.completo);
    assert.equal(r.resultado.fases.length, 3);
    assert.match(f('Tomar 1 comprimido por via oral de 8 em 8 horas por 7 dias, completar o tratamento mesmo sem sintomas'), /Completar o tratamento mesmo sem sintomas\.$/);
});

test('esquema por semana vira fases', () => {
    const a = ip('1ª semana: 1 comprimido 1x/dia; 2ª semana: 2 comprimidos 1x/dia; a partir da 3ª semana: 3 comprimidos 1x/dia por via oral');
    assert.equal(a.comando, '1 comprimido 1x/dia vo 1semanas > 2 comprimidos 1x/dia vo 1semanas > 3 comprimidos 1x/dia vo');
    assert.ok(a.completo);
    const b = ip('Semana 1: 5 mg 1x/dia; semana 2 a 4: 10 mg 1x/dia por via oral');
    assert.equal(b.comando, '5 mg 1x/dia vo 1semanas > 10 mg 1x/dia vo 3semanas');
    const c = ip('na primeira semana 1 comprimido 1x/dia por via oral, na segunda semana 2 comprimidos 1x/dia');
    assert.ok(c.completo);
    assert.match(c.resultado.frase, /por 1 semana\. Em seguida/);
});
