// Rodar com: node --test public/src/utils/medSuggest.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestAdministration as sug } from './medSuggest.js';
import { ROUTES, DOSE_UNITS } from './posology.js';

const S = (form, presentation = '') => { const r = sug({ form, presentation }); return r && { routes: r.routes, unit: r.unit }; };

test('tópicos', () => {
    assert.deepEqual(S('Pomada'), { routes: ['topica'], unit: 'aplicação' });
    assert.deepEqual(S('Creme Dermatológico'), { routes: ['topica'], unit: 'aplicação' });
    assert.deepEqual(S('Gel'), { routes: ['topica'], unit: 'aplicação' });
    assert.deepEqual(S('Loção'), { routes: ['topica'], unit: 'aplicação' });
});

test('oftálmico, otológico, nasal e inalatório', () => {
    assert.deepEqual(S('Pomada', 'Pomada Oftálmica, Bisnaga 3,5 g'), { routes: ['oftalmica'], unit: 'aplicação' });
    assert.deepEqual(S('Colírio'), { routes: ['oftalmica'], unit: 'gota' });
    assert.deepEqual(S('Solução Oftálmica'), { routes: ['oftalmica'], unit: 'gota' });
    assert.deepEqual(S('Solução Otológica'), { routes: ['otologica'], unit: 'gota' });
    assert.deepEqual(S('Spray Nasal'), { routes: ['nasal'], unit: 'jato' });
    assert.deepEqual(S('Solução Nasal Gotas'), { routes: ['nasal'], unit: 'gota' });
    assert.deepEqual(S('Aerossol'), { routes: ['inalatoria_oral'], unit: 'jato' });
    assert.deepEqual(S('Solução para Nebulização'), { routes: ['inalatoria_oral'], unit: 'mL' });
});

test('orais', () => {
    assert.deepEqual(S('Comprimido'), { routes: ['oral'], unit: 'comprimido' });
    assert.deepEqual(S('Comprimido Revestido'), { routes: ['oral'], unit: 'comprimido' });
    assert.deepEqual(S('Cápsula'), { routes: ['oral'], unit: 'cápsula' });
    assert.deepEqual(S('Xarope'), { routes: ['oral'], unit: 'mL' });
    assert.deepEqual(S('Suspensão Oral'), { routes: ['oral'], unit: 'mL' });
    assert.deepEqual(S('Solução Oral Gotas'), { routes: ['oral'], unit: 'gota' });
    assert.deepEqual(S('Solução Oral'), { routes: ['oral'], unit: 'mL' });
    assert.deepEqual(S('Pó para Suspensão Oral'), { routes: ['oral'], unit: 'mL' });   // reconstituído: a dose é em mL
    assert.deepEqual(S('Granulado', 'Sachê 5 g'), { routes: ['oral'], unit: 'sachê' });
    assert.deepEqual(S('Comprimido Efervescente'), { routes: ['oral'], unit: 'comprimido' });
    assert.deepEqual(S('Comprimido Sublingual'), { routes: ['sublingual'], unit: 'comprimido' });
});

test('outras vias', () => {
    assert.deepEqual(S('Supositório'), { routes: ['retal'], unit: 'supositório' });
    assert.deepEqual(S('Adesivo Transdérmico'), { routes: ['transdermica'], unit: 'adesivo' });
    assert.deepEqual(S('Óvulo Vaginal'), { routes: ['vaginal'], unit: 'aplicação' });
    assert.deepEqual(S('Creme Vaginal'), { routes: ['vaginal'], unit: 'aplicação' });
});

test('injetáveis: várias vias em destaque, unidade ampola', () => {
    assert.deepEqual(S('Solução Injetável'), { routes: ['intravenosa', 'intramuscular', 'subcutanea'], unit: 'ampola' });
    assert.deepEqual(S('Pó Liofilizado para Solução Injetável'), { routes: ['intravenosa', 'intramuscular', 'subcutanea'], unit: 'ampola' });
});

test('sem forma ou desconhecida: sem sugestão', () => {
    assert.equal(sug({}), null);
    assert.equal(sug({ form: '', presentation: '' }), null);
    assert.equal(sug({ form: 'Xyz' }), null);
});

test('toda via e unidade sugerida existe nas listas da posologia', () => {
    const routes = new Set(ROUTES.map(r => r.value)), units = new Set(DOSE_UNITS.map(u => u.value));
    for (const f of ['Pomada', 'Colírio', 'Spray Nasal', 'Aerossol', 'Adesivo', 'Supositório', 'Óvulo', 'Xarope', 'Cápsula', 'Comprimido', 'Solução Injetável', 'Solução Oral Gotas', 'Solução Otológica', 'Pó para Suspensão Oral']) {
        const r = sug({ form: f });
        assert.ok(r, f);
        assert.ok(r.routes.every(x => routes.has(x)), f + ' via');
        assert.ok(units.has(r.unit), f + ' unidade');
    }
});
