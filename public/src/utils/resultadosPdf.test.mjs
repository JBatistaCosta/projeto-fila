import test from 'node:test';
import assert from 'node:assert/strict';
import { linhasDaPagina, prepararTextoLaudo } from './resultadosPdf.js';
import { lerTextoResultados } from './resultadosTexto.js';

const it = (str, x, y) => ({ str, transform: [1, 0, 0, 1, x, y] });

test('células da mesma linha ficam juntas e em ordem', () => {
    const l = linhasDaPagina([it('13,5', 200, 700), it('Hemoglobina', 20, 700.5), it('g/dL', 260, 700), it('Hematócrito', 20, 680), it('40', 200, 680), it('%', 260, 680)]);
    assert.deepEqual(l, ['Hemoglobina 13,5 g/dL', 'Hematócrito 40 %']);
});

test('laudo típico: data da coleta, referência fora, cabeçalho fora', () => {
    const pdf = ['Laboratório Exemplo', 'Paciente: Fulana de Tal', 'CRM 12345', 'Data da coleta: 05/12/2026', 'HEMOGRAMA',
        'Hemoglobina 13,5 g/dL 12,0 a 16,0', 'Hematócrito 40 % Valores de referência: 36 - 46', 'Leucócitos 9.670 /mm³ 4.000 a 11.000',
        'Colesterol total 210 mg/dL < 190', 'PCR 29,5 mg/L até 5,0', 'Método: Imunoturbidimetria', 'Anti-HIV 1/2 Não reagente', 'Página 1 de 2'].join('\n');
    const { texto, data } = prepararTextoLaudo(pdf);
    assert.equal(data, '05/12/2026');
    assert.ok(texto.startsWith('(05/12/2026): '));
    assert.ok(!/Fulana|CRM|Página|Método|12,0 a 16,0|< 190|até 5,0|36 - 46/.test(texto), texto);
    const r = lerTextoResultados(texto, { hoje: '2026-12-13' });
    assert.equal(r.coletas.length, 1);
    assert.equal(r.coletas[0].data, '2026-12-05');
    const por = Object.fromEntries(r.coletas[0].itens.map((i) => [i.exameId || i.nome, i.valorTxt || i.valor]));
    assert.ok(Object.keys(por).length >= 4, JSON.stringify(por));
});

test('sem data da coleta: texto sem prefixo e data vazia', () => {
    const { texto, data } = prepararTextoLaudo('Hemoglobina 13,5 g/dL');
    assert.equal(data, '');
    assert.equal(texto, 'Hemoglobina 13,5 g/dL');
});
