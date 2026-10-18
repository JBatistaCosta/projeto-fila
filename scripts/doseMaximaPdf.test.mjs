import test from 'node:test';
import assert from 'node:assert/strict';
import { extrairDoseMaxima, valoresDe, normalizar } from './doseMaximaPdf.mjs';

const BULA = `8. POSOLOGIA E MODO DE USAR
Adultos: 1 g a cada 8 horas. Em infecções por Pseudomonas aeruginosa, a dose máxima aprovada é de 6 g por dia,
divididos em 3 doses. Para crianças, a dose máxima é de 120 mg/kg/dia por via intravenosa.
9. REAÇÕES ADVERSAS
A concentração plasmática máxima de 50 mcg/mL foi observada após 1 hora.
`;

test('acha dose máxima de adulto e de criança, com seção e via', () => {
    const r = extrairDoseMaxima(BULA);
    assert.equal(r.length, 2);
    assert.match(r[0].secao, /^8\. POSOLOGIA/);
    assert.equal(r[0].valores[0].texto, '6 g por dia');
    assert.equal(r[1].publico, 'pediátrico');
    assert.equal(r[1].via, 'EV');
    assert.deepEqual(r[1].valores[0].por, 'kg');
});

test('ignora concentração plasmática máxima', () => {
    const r = extrairDoseMaxima('A concentração plasmática máxima de 50 mcg/mL ocorre em 1 hora.');
    assert.equal(r.length, 0);
});

test('junta palavra quebrada em duas linhas', () => {
    assert.match(normalizar('dose má-\nxima'), /dose máxima|má-\nxima/);
    assert.equal(normalizar('intra-\nvenosa'), 'intravenosa');
});

test('valores com milhar e vírgula', () => {
    const v = valoresDe('máximo de 2,5 g por dose e 5.000 mg/dia');
    assert.equal(v[0].numero, '2,5');
    assert.equal(v[1].numero, '5.000');
});

test('reconhece "Limite de dose para adultos" (cefazolina)', () => {
    const r = extrairDoseMaxima('8. POSOLOGIA E MODO DE USAR\nLimite de dose para adultos: 6 g por dia, embora em raras ocasiões doses de até 12 g por dia foram utilizadas.');
    assert.equal(r.length, 1);
    assert.equal(r[0].publico, 'adulto');
    assert.equal(r[0].valores[0].texto, '6 g por dia');
});
