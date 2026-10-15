const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { FIELD_SCHEMA, buildPrompt } = require('./aiEnrichment.js');

const NOVOS = [
    'clinical.adverse_reactions', 'clinical.overdose', 'clinical.mechanism_of_action',
    'clinical.pharmacokinetics', 'clinical.special_populations', 'clinical.iv_administration',
    'clinical.lab_interference', 'clinical.lifestyle_restrictions',
    'clinical.source_excerpts', 'clinical.bula_info',
];

test('campos novos da bula existem no schema com tipo e descrição', () => {
    for (const f of NOVOS) {
        assert.ok(FIELD_SCHEMA[f], f);
        assert.ok(FIELD_SCHEMA[f].type && FIELD_SCHEMA[f].description, f);
    }
});

test('a tela (rótulos e lista do grupo) conhece todos os campos clínicos do schema', () => {
    const labels = fs.readFileSync(path.join(__dirname, '../public/src/ui/EnrichmentField.js'), 'utf8');
    const grupo = fs.readFileSync(path.join(__dirname, '../public/src/ui/SubstanceGroupModal.js'), 'utf8');
    for (const f of Object.keys(FIELD_SCHEMA).filter(k => k.startsWith('clinical.'))) {
        assert.ok(labels.includes(`'${f}'`), `rótulo ausente: ${f}`);
        assert.ok(grupo.includes(`'${f}'`), `campo ausente no grupo: ${f}`);
    }
});

test('prompt da bula usa o texto inteiro até 60k e pede trechos literais', () => {
    const bulaText = 'x'.repeat(50000) + 'FIM';
    const { sysPrompt, userPrompt } = buildPrompt({
        target: 'group', ctx: { kind: 'group', data: { display_name: 'Teste', substance: 'T' } },
        fields: Object.keys(FIELD_SCHEMA), bulaText,
    });
    assert.ok(userPrompt.includes('FIM'));
    assert.match(sysPrompt, /trechos literais/);
});

test('a extração de bula escolhe o provedor do roteamento (não força o Gemini)', () => {
    const src = fs.readFileSync(path.join(__dirname, 'bulaPipeline.js'), 'utf8');
    assert.match(src, /provider === 'anthropic'\s*\?\s*await callAnthropic/);
    assert.match(src, /secrets:\s*\[geminiKey, anthropicKey\]/);
});
