// Rodar com: node --test public/src/utils/escapeHtml.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml as e } from './escapeHtml.js';

test('escapa caracteres especiais de HTML e de atributos', () => {
    assert.equal(e('<img src=x onerror="a()">'), '&lt;img src=x onerror=&quot;a()&quot;&gt;');
    assert.equal(e(`Vit B&C 'x'`), 'Vit B&amp;C &#39;x&#39;');
});

test('nulo, indefinido e números', () => {
    assert.equal(e(null), '');
    assert.equal(e(undefined), '');
    assert.equal(e(0), '0');
});

test('texto comum não muda (inclui quebras de linha e acentos)', () => {
    assert.equal(e('Tomar 1 cp\n• 8/8h — ação'), 'Tomar 1 cp\n• 8/8h — ação');
});
