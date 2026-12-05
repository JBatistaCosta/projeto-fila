import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFases, partirFases } from './fasesPosologia.js';
import { fasesParaFhir } from './fhirDosage.js';

test('desmame de prednisona: fases herdam via e frequência', () => {
    const r = parseFases('4cp vo 24h 5d > 2cp 5d > 1cp 5d');
    assert.deepEqual(r.erros, []);
    assert.equal(r.frase, 'Tomar 4 comprimidos por via oral, de 24/24 horas, por 5 dias. Em seguida, tomar 2 comprimidos por via oral, de 24/24 horas, por 5 dias. Em seguida, tomar 1 comprimido por via oral, de 24/24 horas, por 5 dias.');
    assert.deepEqual(r.total, { qty: '35', unit: 'comprimido' });
});

test('separadores e fase intermediária sem duração', () => {
    assert.deepEqual(partirFases('1cp vo 8h 3d depois 1cp vo 12h 3d'), ['1cp vo 8h 3d', '1cp vo 12h 3d']);
    const r = parseFases('2cp vo 12h > 1cp vo 12h 5d');
    assert.ok(r.erros.some((e) => /Fase 1/.test(e) && /duração/.test(e)));
});

test('uma fase só continua igual e o FHIR numera as fases', () => {
    const r = parseFases('1cp vo 8/8h 7d');
    assert.equal(r.frase, 'Tomar 1 comprimido por via oral, de 8/8 horas, por 7 dias.');
    const f = parseFases('2cp vo 24h 5d > 1cp 5d');
    const di = fasesParaFhir(f.posologias);
    assert.deepEqual(di.map((d) => d.sequence), [1, 2]);
});

test('"0cp 6d" e "pausa 6d" no meio são pausas; a fase seguinte herda da anterior à pausa', () => {
    for (const mid of ['0cp 6d', 'pausa 6d']) {
        const r = parseFases(`1cp vo 24h 5d > ${mid} > 1cp 5d`);
        assert.deepEqual(r.erros, [], mid);
        assert.equal(r.frase, 'Tomar 1 comprimido por via oral, de 24/24 horas, por 5 dias. Em seguida, não tomar por 6 dias (pausa). Em seguida, tomar 1 comprimido por via oral, de 24/24 horas, por 5 dias.');
        assert.deepEqual(r.total, { qty: '10', unit: 'comprimido' });
    }
});

test('pausa sem duração ou no fim dá erro; no início é espera', () => {
    assert.ok(parseFases('1cp vo 24h 5d > pausa > 1cp 5d').erros.some((e) => /duração/.test(e)));
    assert.deepEqual(parseFases('0cp 30d > 1cp vo 24h 5d').erros, []);   // pausa no início = aguardar para começar
    assert.ok(parseFases('1cp vo 24h 5d > 0cp 6d').erros.some((e) => /última/.test(e)));
});
