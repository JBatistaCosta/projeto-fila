import test from 'node:test';
import assert from 'node:assert/strict';
import { forcasDaApresentacao, converterParaUnidades } from './dosePorApresentacao.js';

test('concentração única no nome', () => {
    assert.deepEqual(forcasDaApresentacao('Algum (Comprimido 25 mg)'), { unidade: 'comprimido', mgs: [25] });
    assert.deepEqual(forcasDaApresentacao('Outro', [{ title: 'APRESENTAÇÕES', text: 'Cápsulas de 50 mg em embalagens com 30.' }]), { unidade: 'capsula', mgs: [50] });
});

test('várias concentrações: não converte', () => {
    const f = forcasDaApresentacao('Carvedilol (6,25 mg, 12,5 mg ou 25 mg)', [{ title: 'APRESENTAÇÕES', text: 'Comprimidos de 6,25 mg, 12,5 mg e 25 mg' }]);
    assert.ok(f.mgs.length >= 2);
    assert.equal(converterParaUnidades('vo 50 mg 1x/dia', f), null);
});

test('50 mg ao dia com comprimido de 25 mg = 2 comprimidos, mantendo a frequência', () => {
    const f = { unidade: 'comprimido', mgs: [25] };
    const r = converterParaUnidades('vo 50 mg 1x/dia', f);
    assert.equal(r.comando, 'vo 2 comprimidos 1x/dia');
    assert.match(r.nota, /50 mg/);
    assert.equal(converterParaUnidades('vo 12,5 mg 2x/dia', f).comando, 'vo 0,5 comprimido 2x/dia');
    assert.equal(converterParaUnidades('vo 10 mg 1x/dia', f), null); // 0,4 comprimido: não converte
    assert.equal(converterParaUnidades('vo 5 mg/kg 1x/dia', f), null); // dose por kg
    assert.equal(converterParaUnidades('vo 25 mg 1x/dia > vo 50 mg 1x/dia', f).comando, 'vo 1 comprimido 1x/dia > vo 2 comprimidos 1x/dia');
});

test('lista de concentrações na seção de apresentações (30 mg e 60 mg) impede a conversão', () => {
    const f = forcasDaApresentacao('Cymbalta', [{ title: 'APRESENTAÇÕES', text: 'Cápsulas de 30 mg e 60 mg.' }]);
    assert.deepEqual(f.mgs, [30, 60]);
    assert.equal(converterParaUnidades('vo 60 mg 1x/dia', f), null);
});
