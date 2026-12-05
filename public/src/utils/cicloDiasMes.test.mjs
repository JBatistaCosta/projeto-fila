import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCiclo, parseDiasMes, diasTotaisCiclo } from './cicloDiasMes.js';
import { parseFases } from './fasesPosologia.js';
import { duracaoDiasItem } from './inicioItem.js';

test('parseCiclo e parseDiasMes', () => {
    assert.deepEqual(parseCiclo('ciclo:21/7x6'), { com: 21, sem: 7, vezes: 6 });
    assert.ok(parseCiclo('ciclo:21/7').erro);
    assert.ok(parseCiclo('ciclo:21/7x1').erro);
    assert.deepEqual(parseDiasMes('dias:15,1,15'), { dias: [1, 15] });
    assert.ok(parseDiasMes('dias:40').erro);
    assert.equal(diasTotaisCiclo({ com: 21, sem: 7, vezes: 6 }), 161);
});

test('ciclo na barra de comando', () => {
    const r = parseFases('1cp vo 24h ciclo:21/7x6');
    assert.deepEqual(r.erros, []);
    assert.match(r.frase, /por 21 dias\. Em seguida, pausar por 7 dias e repetir o ciclo, num total de 6 ciclos\./);
    assert.deepEqual(r.total, { qty: '126', unit: 'comprimido' });
    assert.equal(duracaoDiasItem({ ciclo: r.ciclo, posology: r.posologias[0] }), 161);
});

test('dias do mês na barra de comando', () => {
    const r = parseFases('1cp vo dias:1,15 6m');
    assert.deepEqual(r.erros, []);
    assert.match(r.frase, /nos dias 1 e 15 de cada mês, por 6 meses\./);
    assert.equal(r.total.qty, '12');
});

test('erros de combinação', () => {
    assert.ok(parseFases('1cp vo dias:1,15').erros.length);
    assert.ok(parseFases('1cp vo 24h 5d ciclo:21/7x6').erros.length);
    assert.ok(parseFases('1cp vo 24h ciclo:21/7x6 dias:1,15 6m').erros.length);
    assert.ok(parseFases('1cp vo 24h 5d > 1cp 5d ciclo:5/2x3').erros.length);
});
