// Rodar com: node --test public/src/utils/catalogTextSearch.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeToken as n, planTextSearch as plan, matchesAllWords as match } from './catalogTextSearch.js';

test('normalizeToken: minúsculas, sem acento e sem símbolos', () => {
    assert.equal(n('Dipirona Sódica'), 'dipironasodica');
    assert.equal(n('Ácido-Fólico'), 'acidofolico');
    assert.equal(n(null), '');
});

test('planTextSearch: palavras ≥3, sem repetição, mais longa e só letras primeiro', () => {
    const p = plan('dipirona 500 mg gotas');
    assert.deepEqual(p.words, ['dipirona', '500', 'gotas']);
    assert.deepEqual(p.candidates, ['dipirona', 'gotas', '500']);
    assert.deepEqual(plan('de da').words, []);
    assert.deepEqual(plan('  Losartana   potássica ').candidates, ['losartana', 'potassica']);
    assert.deepEqual(plan('ácido fólico').candidates, ['folico', 'acido']);
});

test('matchesAllWords: nomes em MAIÚSCULAS e com acento (antes as maiúsculas eram apagadas)', () => {
    const doc = { name: 'DIPIRONA MONOIDRATADA', trade_name: 'Novalgina', presentation: '500 MG COM CT BL X 10', form: 'Comprimido' };
    assert.equal(match(doc, ['dipirona', '500']), true);
    assert.equal(match(doc, ['novalgina', 'comprimido']), true);
    assert.equal(match(doc, ['dipirona', 'xarope']), false);
});

test('matchesAllWords: usa search_terms e substâncias', () => {
    const doc = { name: 'X', substances_detailed: [{ name: 'Amoxicilina' }, { name: 'Clavulanato' }], search_terms: ['augmentin'] };
    assert.equal(match(doc, ['amoxicilina', 'clavulanato', 'augmentin']), true);
    assert.equal(match(doc, ['amoxicilina', 'ibuprofeno']), false);
});

test('matchesAllWords: sem palavras aceita tudo', () => {
    assert.equal(match({ name: 'A' }, []), true);
});
