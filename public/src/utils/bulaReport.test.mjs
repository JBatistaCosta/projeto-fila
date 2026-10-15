import test from 'node:test';
import assert from 'node:assert/strict';
import { describeBulaReport } from './bulaReport.js';

test('simulação não promete gravação', () => {
    const t = describeBulaReport({ dryRun: true, candidates: 10, scanned: 500, samples: ['a', 'b'] }).join(' ');
    assert.match(t, /Simulação: 10/);
    assert.match(t, /Nada foi gravado/);
});
test('bloqueio da Anvisa é explicado', () => {
    const t = describeBulaReport({ dryRun: false, candidates: 3, linked: 0, not_found: 0, errors: 1, blocked: true }).join(' ');
    assert.match(t, /bloqueou/);
});
test('sucesso mostra os números', () => {
    const t = describeBulaReport({ dryRun: false, candidates: 10, linked: 8, not_found: 2, errors: 0, blocked: false }).join(' ');
    assert.match(t, /Link guardado: 8/);
    assert.match(t, /Funcionou/);
});
test('resposta vazia não quebra', () => {
    assert.deepEqual(describeBulaReport(null), ['Sem resposta da função.']);
});
