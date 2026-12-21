import test from 'node:test';
import assert from 'node:assert/strict';
import { figuraPapel, figuraBatimento, figuraHexaxial } from './ecgFiguras.js';
import { htmlGuiaEcg, htmlPainelEcg } from '../ui/LaudoUsView.js';
import { normalizarEcg } from './ecgCriterios.js';

test('figuras são SVG com descrição e sem script', () => {
    for (const f of [figuraPapel(), figuraBatimento(), figuraHexaxial()]) {
        assert.match(f, /^<svg[^>]*role="img"[^>]*aria-label="[^"]+"/);
        assert.doesNotMatch(f, /<script|onload|href/i);
    }
    assert.match(figuraPapel(), /0,04 s/);
    assert.match(figuraHexaxial(), /−30° a \+90°/);
});
test('guia cita a diretriz e o painel agrupa as medidas em blocos recolhíveis com contagem', () => {
    assert.match(htmlGuiaEcg(), /seção 5\.1\.2/);
    const h = htmlPainelEcg({ ecg: normalizarEcg() });
    assert.match(h, /class="ecg-grupo"/);
    assert.match(h, /id="ecg-contagem"/);
    assert.match(h, /id="btn-ecg-aplicar"/);
});
