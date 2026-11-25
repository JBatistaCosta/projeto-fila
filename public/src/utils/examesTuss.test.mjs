import test from 'node:test';
import assert from 'node:assert/strict';
import { LAB_FREQUENTES, LAB_CATALOGO } from '../data/examesLabTuss.js';
import { IMAGEM_CATALOGO } from '../data/examesImagemTuss.js';

const todosLab = [...LAB_FREQUENTES.flatMap(([, l]) => l), ...LAB_CATALOGO];

test('códigos TUSS têm 8 dígitos, não se repetem e o SUS (quando existe) tem 10 dígitos', () => {
    const vistos = new Set();
    for (const [tuss, nome, sus] of [...todosLab, ...IMAGEM_CATALOGO]) {
        assert.match(tuss, /^\d{8}$/, tuss);
        assert.ok(nome.trim().length >= 2, tuss);
        if (sus) assert.match(sus, /^\d{10}$/, `${tuss} → ${sus}`);
        assert.ok(!vistos.has(tuss), `TUSS repetido: ${tuss}`);
        vistos.add(tuss);
    }
    assert.ok(todosLab.length > 1500 && IMAGEM_CATALOGO.length > 600);
});

test('exames comuns têm o código oficial da tabela TUSS 22 e o SUS conferido', () => {
    const por = Object.fromEntries(todosLab.map(([t, n, s]) => [t, { n, s }]));
    assert.match(por['40304361'].n, /^Hemograma/);
    assert.equal(por['40304361'].s, '0202020380');            // hemograma completo
    assert.match(por['40302040'].n, /^Glicose|glicemia/i);
    assert.equal(por['40302040'].s, '0202010473');
    assert.match(por['40304590'].n, /protrombina/i);          // o catálogo antigo trazia outro código para o TP
    assert.match(por['40302571'].n, /Troponina/);             // idem para troponina (antes usava o código da ureia)
    assert.equal(por['40302016'].s, '0202010732');            // gasometria
});

test('imagem: cada item tem modalidade e o RX de tórax existe', () => {
    for (const e of IMAGEM_CATALOGO) assert.ok(['RX', 'USG', 'TC', 'RNM', 'ECG', 'MMG', 'MN', 'PROC', 'OUTROS'].includes(e[4]), e.join('|'));
    const torax = IMAGEM_CATALOGO.find(e => e[0] === '40805026');
    assert.match(torax[1], /Tórax - 2 incidências/);
    assert.equal(torax[4], 'RX');
});

test('imagem: biópsias e punções são PROC (procedimento), tomografia renal é TC', () => {
    const por = Object.fromEntries(IMAGEM_CATALOGO.map(e => [e[0], e]));
    assert.equal(por['40807070'][4], 'TC');
    assert.equal(por['40809161'][4], 'PROC');   // punção/biópsia orientada por US
    assert.equal(por['40808300'][4], 'PROC');   // mamotomia por RM
    assert.equal(por['40809110'][4], 'RX');     // broncografia é exame
    for (const e of IMAGEM_CATALOGO) if (/bi[óo]psia|pun[çc][ãa]o/i.test(e[1]) && !/broncografia|artro-rm/i.test(e[1])) assert.equal(e[4], 'PROC', e.join('|'));
});
