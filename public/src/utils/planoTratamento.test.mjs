import test from 'node:test';
import assert from 'node:assert/strict';
import { horariosDoIntervalo, linhaDoPlano, montarPlano, diasDeDuracao } from './planoTratamento.js';
import { PlanoTratamentoView } from '../ui/PlanoTratamentoView.js';

const P = (qty, unit, kind, value, dur, du, extra = {}) => ({ dose: { qty, unit }, frequency: { kind, value }, duration: { value: dur, unit: du }, ...extra });

test('horários usuais por intervalo', () => {
    assert.deepEqual(horariosDoIntervalo(8), [6, 14, 22]);
    assert.deepEqual(horariosDoIntervalo(12), [8, 20]);
    assert.deepEqual(horariosDoIntervalo(24), [8]);
    assert.deepEqual(horariosDoIntervalo(0), []);
});

test('linha do plano: intervalo, vezes ao dia, sob demanda, dose única, periódico e texto livre', () => {
    const a = linhaDoPlano({ posology: P('1', 'cápsula', 'interval', '8', '7', 'dias', { timing: 'apos_refeicoes' }) }, 'Amox');
    assert.equal(a.dias, 7); assert.deepEqual(a.quando.map((q) => q.hora), [6, 14, 22]); assert.equal(a.momento, 'Após as refeições');
    const b = linhaDoPlano({ posology: P('1', 'comprimido', 'daily', '2', '', 'continuo') }, 'X');
    assert.deepEqual(b.quando.map((q) => q.periodo), ['manha', 'noite']); assert.equal(b.continuo, true);
    assert.equal(linhaDoPlano({ posology: P('1', 'comprimido', 'prn', '', '', 'dias', { condition: 'dor' }) }, 'Y').tipo, 'sob_demanda');
    assert.equal(linhaDoPlano({ posology: P('1', 'comprimido', 'once', '', '', '') }, 'Z').tipo, 'unica');
    const w = linhaDoPlano({ posology: P('1', 'comprimido', 'weekdays', '1,3,5', '3', 'meses') }, 'W');
    assert.equal(w.tipo, 'periodico'); assert.equal(w.avisoDia, 'Seg, Qua, Sex'); assert.equal(w.dias, 90);
    const l = linhaDoPlano({ usage: 'Passar na lesão.' }, 'Pomada');
    assert.equal(l.semEstrutura, true); assert.equal(l.texto, 'Passar na lesão.');
    assert.equal(diasDeDuracao({ value: '2', unit: 'semanas' }), 14);
});

test('folha do paciente: quadro, linha do tempo e texto escapado', () => {
    const plano = montarPlano([
        { name: 'Amoxicilina <b>', finalidade: 'Tratar <infecção>', posology: P('1', 'cápsula', 'interval', '8', '7', 'dias') },
        { name: 'Pomada', usage: 'Passar <i>à noite</i>.' },
        { name: 'Obs', isObs: true, usage: 'x' },
    ]);
    assert.equal(plano.linhas.length, 2); assert.equal(plano.maxDias, 7);
    const h = PlanoTratamentoView.getPrintHTML(plano, { paciente: { name: 'Maria' }, inicio: '2026-12-01' });
    assert.ok(h.includes('Seu tratamento') && h.includes('Quando tomar, no dia a dia') && h.includes('Por quanto tempo'));
    assert.ok(h.includes('Amoxicilina &lt;b&gt;') && !h.includes('<b>Amoxicilina <b>'));
    assert.ok(h.includes('Passar &lt;i&gt;') && h.includes('06h'));
    assert.ok(h.includes('Para: Tratar &lt;infecção&gt;'));
});

import { quandoPorRefeicao } from './planoTratamento.js';
test('refeições: antes do almoço vai para a tarde, após o jantar para a noite', () => {
    assert.deepEqual(quandoPorRefeicao('antes do almoço', 1), [{ periodo: 'tarde', rotulo: 'antes do almoço' }]);
    assert.deepEqual(quandoPorRefeicao('Após o jantar', 1), [{ periodo: 'noite', rotulo: 'após o jantar' }]);
    assert.deepEqual(quandoPorRefeicao('antes do café da manhã', 1), [{ periodo: 'manha', rotulo: 'antes do café da manhã' }]);
});
test('refeições: "antes/após as refeições" distribui 2x (café e jantar) e 3x (café, almoço, jantar)', () => {
    assert.deepEqual(quandoPorRefeicao('após as refeições', 2).map((q) => q.periodo), ['manha', 'noite']);
    assert.deepEqual(quandoPorRefeicao('antes_refeicoes', 3).map((q) => q.rotulo), ['antes do café da manhã', 'antes do almoço', 'antes do jantar']);
    assert.equal(quandoPorRefeicao('em jejum', 1), null);
});
test('plano: insulina "antes do almoço" 1x/dia cai na coluna da tarde com rótulo', () => {
    const l = linhaDoPlano({ name: 'NPH', posology: { dose: { value: 6, unit: 'UI' }, frequency: { kind: 'daily', value: 1 }, timing: 'antes do almoço', duration: { unit: 'continuo' } } }, 'NPH');
    assert.deepEqual(l.quando, [{ periodo: 'tarde', rotulo: 'antes do almoço' }]);
});
