import test from 'node:test';
import assert from 'node:assert/strict';
import { extrairPosologias, frasesDe, relatorioMarkdown } from './posologiaBula.js';

// Texto inventado só para o teste (não é bula real), no modelo de títulos da Anvisa.
const BULA = `1. INDICAÇÕES
Para dor e febre.

2. RESULTADOS DE EFICÁCIA
Estudos mostraram melhora em 7 dias.

8. POSOLOGIA E MODO DE USAR
Adultos: tomar 1 comprimido por via oral de 8 em 8 horas por 7 dias.
Crianças: 15 mg/kg por via oral de 6 em 6 horas.
Pingar 1 gota em cada olho 4 vezes ao dia.
Em caso de insuficiência renal consulte o médico.

9. REAÇÕES ADVERSAS
Pode causar tontura 2 vezes por semana.
`;

test('pega só a seção de posologia e uma frase por posologia', () => {
    const r = extrairPosologias(BULA);
    assert.equal(r.length, 3);
    assert.ok(r.every((x) => /POSOLOGIA/.test(x.secao)));
    assert.equal(r[0].comando, '1 comprimido vo 8/8h 7dias');
    assert.equal(r[0].publico, 'Adultos');
    assert.match(r[1].comando, /15mg\/kg/);
    assert.match(r[2].frase, /Em cada olho\./);
});
test('frase não entendida fica marcada, nunca em silêncio', () => {
    const r = extrairPosologias('8. POSOLOGIA E MODO DE USAR\nTomar 2 comprimidos conforme o ritmo do paciente 3 vezes ao dia por 5 dias.\n\n9. OUTRA\nx\n\n10. OUTRA\ny');
    assert.equal(r.length, 1);
    assert.equal(r[0].completo, false);
});
test('frasesDe junta linhas quebradas e relatório sai em tabela', () => {
    assert.deepEqual(frasesDe('Tomar 1 comprimido\npor dia. Beber água.'), ['Tomar 1 comprimido por dia.', 'Beber água.']);
    assert.match(relatorioMarkdown('teste.pdf', extrairPosologias(BULA)), /\| revisar|\| OK/);
});
