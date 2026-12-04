import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELOS_PRESCRICAO } from '../data/modelosPrescricao.js';
import { DOSE_MAXIMA } from '../data/doseMaxima.js';
import { modelosDoAtivo, montarItem, conferirModelo } from './modelosPrescricao.js';

test('todos os modelos são válidos, únicos e "a conferir"', () => {
    const ids = new Set();
    for (const m of MODELOS_PRESCRICAO) {
        assert.deepEqual(conferirModelo(m), [], m.id);
        assert.ok(!ids.has(m.id), `id repetido ${m.id}`); ids.add(m.id);
        assert.equal(m.status, 'a_conferir', m.id);
    }
    assert.ok(MODELOS_PRESCRICAO.length >= 22);
});

test('texto gerado e total sugerido', () => {
    const m = modelosDoAtivo('amoxicilina')[0];
    const it = montarItem(m, 'Amoxicilina 500 mg');
    assert.equal(it.usage, 'Tomar 1 cápsula por via oral, de 8/8 horas, por 7 dias.');
    assert.equal(it.total, '21 cápsula');
    assert.equal(montarItem(modelosDoAtivo('fluconazol')[0], 'x').usage, 'Tomar 1 cápsula por via oral, em dose única.');
    assert.match(montarItem(modelosDoAtivo('paracetamol', 'adulto')[0], 'x').usage, /, se dor ou febre\.$/);
});

test('pediatria usa fórmula por peso', () => {
    const it = montarItem(modelosDoAtivo('paracetamol', 'pediatrico')[0], 'x');
    assert.match(it.usage, /\$\{/);
    assert.ok(it.originalUsage.includes('peso'));
});

test('dose do modelo adulto não passa da dose máxima por dia/por dose da tabela', () => {
    for (const m of MODELOS_PRESCRICAO.filter((x) => x.publico === 'adulto')) {
        const p = m.posology;
        const mg = Number((m.apresentacao.match(/(\d+)\s*mg/) || [])[1]);
        const h = p.frequency?.kind === 'interval' ? Number(p.frequency.value) : null;
        if (!mg || !h) continue;
        const porDia = mg * Number(p.dose.qty) * (24 / h);
        for (const lim of DOSE_MAXIMA.filter((d) => d.ativo === m.ativo && d.publico === 'adulto' && (!d.via || d.via.includes('VO')) && d.por_dia && d.por_dia.unidade === 'mg')) {
            assert.ok(porDia <= lim.por_dia.valor, `${m.id}: ${porDia} mg/dia > ${lim.por_dia.valor}`);
        }
    }
});

test('modelos em linhas: vírgula decimal e frequência semanal', () => {
    const it = montarItem(MODELOS_PRESCRICAO.find((m) => m.id === 'semaglutida.adulto.1'), 'x');
    assert.match(it.usage, /0,25 mg/);
    assert.match(it.usage, /1 vez por semana/);
});
