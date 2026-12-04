import test from 'node:test';
import assert from 'node:assert/strict';
import { PlanoTratamentoView } from './PlanoTratamentoView.js';
import { montarPlano } from '../utils/planoTratamento.js';

const plano = montarPlano([{ name: 'Losartana 50 mg', posology: { dose: '1 comprimido', frequency: { kind: 'daily', value: 1 }, duration: { value: 30, unit: 'days' } } }], { nomeDe: (i) => i.name });

test('rodapé: retorno e exames aparecem quando preenchidos', () => {
    const h = PlanoTratamentoView.getPrintHTML(plano, { rodape: { retorno: '2026-12-21', exames: 'hemograma <b>' } });
    assert.match(h, /Retorno:/);
    assert.match(h, /21\/12\/2026/);
    assert.match(h, /Exames para levar:<\/b> hemograma &lt;b&gt;/);
});
test('rodapé: sem dados não cria o quadro; data inválida é ignorada', () => {
    assert.doesNotMatch(PlanoTratamentoView.getPrintHTML(plano, {}), /<div class="volta">/);
    assert.doesNotMatch(PlanoTratamentoView.getPrintHTML(plano, { rodape: { retorno: 'lixo', exames: '' } }), /<div class="volta">/);
});

test('letra maior: só com a opção ligada', () => {
    assert.match(PlanoTratamentoView.getPrintHTML(plano, { rodape: { letraGrande: true } }), /<body class="grande">/);
    assert.doesNotMatch(PlanoTratamentoView.getPrintHTML(plano, {}), /<body class="grande">/);
});

test('cuidados por medicamento aparecem na folha e são escapados', () => {
    const p = montarPlano([{ name: 'Losartana 50 mg', cuidados: 'evitar <sol>', posology: { dose: '1 comprimido', frequency: { kind: 'daily', value: 1 }, duration: { value: 30, unit: 'days' } } }], { nomeDe: (i) => i.name });
    assert.match(PlanoTratamentoView.getPrintHTML(p, {}), /Cuidado: evitar &lt;sol&gt;/);
});
