import test from 'node:test';
import assert from 'node:assert/strict';
import { CEAF_FICHAS } from '../data/ceafFichas.js';
import { fichasDoMedicamento, gruposDoMedicamento, cidContemplado, fichaPorCid, rotuloFicha } from './ceafFichas.js';
import { altoCustoLme } from './altoCusto.js';

test('fichas importadas: campos essenciais e tudo "a conferir"', () => {
    assert.ok(CEAF_FICHAS.length >= 15);
    const ids = new Set();
    for (const f of CEAF_FICHAS) {
        assert.ok(f.id && f.medicamento && f.condicao && f.atualizadoEm, f.id);
        assert.equal(f.status, 'a_conferir');
        assert.ok(f.cids?.length, `${f.id}: CIDs`);
        assert.ok(f.primeiraSolicitacao.length >= 3 && f.renovacao.length >= 2, `${f.id}: documentos`);
        assert.ok(f.primeiraSolicitacao[0].titulo.startsWith('Laudo de Solicitação'), `${f.id}: item 1 é o LME`);
        assert.ok(!ids.has(f.id), `${f.id} repetido`); ids.add(f.id);
    }
});

test('medicamentos das fichas têm o selo LME (lista da SES-SP)', () => {
    const sem = [...new Set(CEAF_FICHAS.map((f) => f.medicamento))].filter((m) => !altoCustoLme(m));
    assert.deepEqual(sem, []);
});

test('fichasDoMedicamento: nome do ativo, com dose depois; acento e caixa; marca não casa', () => {
    assert.ok(fichasDoMedicamento('adalimumabe 40 mg').length >= 5);
    assert.ok(fichasDoMedicamento('ÁCIDO ZOLEDRÔNICO').length === 2);
    assert.ok(fichasDoMedicamento('acido zoledronico 5 mg').length === 2);
    assert.deepEqual(fichasDoMedicamento('Humira'), []);
    assert.deepEqual(fichasDoMedicamento(''), []);
    assert.deepEqual(fichasDoMedicamento('adalimumab'), []);
});

test('grupos e CID', () => {
    assert.deepEqual(gruposDoMedicamento('adalimumabe'), ['1A']);
    assert.deepEqual(gruposDoMedicamento('acitretina'), ['1B']);
    const f = fichasDoMedicamento('adalimumabe');
    assert.equal(fichaPorCid(f, 'M07.0').condicao, 'Artrite Psoriásica');
    assert.equal(fichaPorCid(f, 'L40.0 - Psoríase vulgar').condicao, 'Psoríase');
    assert.ok(cidContemplado(f.find((x) => x.condicao === 'Artrite Reumatoide'), 'M05'));   // M05 casa com M05.x
    assert.equal(fichaPorCid(f, 'Z99.9'), null);
    assert.match(rotuloFicha(f[0]), /ADALIMUMABE – .* \(1A\)/);
});

test('Termo de Esclarecimento: artrite psoriásica consta; psoríase não é necessário', () => {
    const f = fichasDoMedicamento('adalimumabe');
    assert.equal(f.find((x) => x.condicao === 'Artrite Psoriásica').termoEsclarecimento, true);
    assert.equal(f.find((x) => x.condicao === 'Psoríase').termoEsclarecimento, false);
});
