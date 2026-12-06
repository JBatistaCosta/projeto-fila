import test from 'node:test';
import assert from 'node:assert/strict';
import { medicamentosDoDocumento, expandirSiglas, ehPosologiaReal, medicamentoDe, ehTitulo, dividirProtocolo, tituloCurto, extrairPosologiasDeProtocolo, montarDocProtocolo } from './posologiaProtocolo.js';

const TEXTO = `PROTOCOLO CLÍNICO E DIRETRIZES TERAPÊUTICAS DA GOTA
Introdução geral do documento.
4. TRATAMENTO DA CRISE AGUDA
4.1 Anti-inflamatórios
Naproxeno 500 mg por via oral, 12/12 horas, por 5 dias.
Colchicina 0,5 mg por via oral, 1 vez ao dia, por 7 dias.
5. TRATAMENTO DE MANUTENÇÃO
Alopurinol 100 mg por via oral, 1 vez ao dia, uso contínuo.
Página 12`;

test('títulos: numerados e em maiúsculas; frase de dose não é título', () => {
    assert.ok(ehTitulo('4.1 Anti-inflamatórios'));
    assert.ok(ehTitulo('TRATAMENTO DE MANUTENÇÃO'));
    assert.ok(!ehTitulo('Naproxeno 500 mg por via oral, 12/12 horas, por 5 dias.'));
    assert.ok(!ehTitulo('500 mg 12/12 horas'));
    assert.ok(!ehTitulo('Página 12'));
});

test('divide por tópicos e rotula com o tópico', () => {
    const s = dividirProtocolo(TEXTO);
    assert.ok(s.some((x) => /Anti-inflamat/.test(x.title)));
    const ach = extrairPosologiasDeProtocolo(TEXTO, { titulo: 'PCDT Gota' });
    assert.equal(ach.length, 3);
    assert.match(ach[0].label, /Anti-inflamatórios/);
    assert.match(ach[2].label, /Tratamento de manutenção/);
    assert.match(ach[0].comando, /500 ?mg/);
});

test('documento do protocolo: id estável, fonte, link e decisões mantidas', () => {
    const ach = extrairPosologiasDeProtocolo(TEXTO);
    const { id, doc } = montarDocProtocolo({ titulo: 'PCDT Gota', entidade: 'Conitec', ano: '2022', link: 'https://x' }, ach);
    assert.match(id, /^protocolo_/);
    assert.equal(doc.fonte, 'protocolo');
    assert.equal(doc.publico_bula, 'Conitec');
    assert.equal(doc.link, 'https://x');
    doc.itens[0] = { ...doc.itens[0], status: 'aprovada', revisor: 'J', data: '2026-12-05' };
    const de = montarDocProtocolo({ titulo: 'PCDT Gota', entidade: 'Conitec', ano: '2022' }, ach, doc);
    assert.equal(de.id, id);
    assert.equal(de.doc.itens[0].status, 'aprovada');
});

test('tituloCurto tira a numeração e baixa a caixa alta', () => {
    assert.equal(tituloCurto('4. TRATAMENTO DA CRISE AGUDA'), 'Tratamento da crise aguda');
    assert.equal(tituloCurto('4.1 Anti-inflamatórios'), 'Anti-inflamatórios');
});

test('filtro: dose real passa; estudo, exame e epidemiologia não', () => {
    assert.ok(ehPosologiaReal('Ácido Fólico: 5 a 10 mg/dia, por via oral, 1 vez ao dia.'));
    assert.ok(!ehPosologiaReal('15% dos pacientes do grupo pasireotida 40 mg alcançaram resposta bioquímica.'));
    assert.ok(!ehPosologiaReal('Já a albuminúria corresponde a valores maiores que 300 mg/24 horas.'));
    assert.ok(!ehPosologiaReal('Esquema completo sem dose'));
});

test('nome do medicamento sai da própria frase', () => {
    assert.equal(medicamentoDe('Esquemas de administração - Ácido Fólico: 5 a 10 mg/dia, por via oral.'), 'Ácido Fólico');
    assert.equal(medicamentoDe('- Ciclofosfamida: 100 mg/dia, por via oral'), 'Ciclofosfamida');
    assert.equal(medicamentoDe('A dose de abiraterona é 1.000 mg ao dia, via oral.'), 'Abiraterona');
    assert.equal(medicamentoDe('Tratamento: 500 mg ao dia'), '');
});

test('tópicos de diagnóstico são ignorados e o medicamento entra no rótulo', () => {
    const txt = 'DIAGNÓSTICO\nSe níveis acima de 300 mg/dL, por via oral 1 vez ao dia.\nTRATAMENTO\nAlopurinol: 100 mg por via oral, 1 vez ao dia.';
    const ach = extrairPosologiasDeProtocolo(txt, { titulo: 'x' });
    assert.equal(ach.length, 1);
    assert.match(ach[0].label, /Alopurinol/);
});

test('identifica o medicamento (e a sigla) antes das doses; resultados de estudo ficam de fora', () => {
    const txt = 'Anemia hemolítica autoimune (AHAI). O Rituximabe (RTX) é usado.\n4. TRATAMENTO\nRTX – 375 mg/m2/semana por 4 semanas, por via intravenosa.\nRESULTADOS\nRTX – 100 mg/semana por 4 semanas em 20 pacientes, via intravenosa.';
    const { nomes, siglas } = medicamentosDoDocumento(txt);
    assert.deepEqual(siglas, { RTX: 'Rituximabe' });
    assert.ok(!nomes.some((n) => /Anemia/.test(n)));
    assert.match(expandirSiglas('RTX – 375 mg', siglas), /^Rituximabe/);
    const ach = extrairPosologiasDeProtocolo(txt, { titulo: 'x' });
    assert.equal(ach.length, 1);
    assert.equal(ach[0].medicamento, 'Rituximabe');
});

test('frase sem medicamento identificado não vira posologia', () => {
    assert.equal(extrairPosologiasDeProtocolo('TRATAMENTO\nA dose sugerida é de 600 mg ao dia, por via oral.', { titulo: 'x' }).length, 0);
});

test('legenda com "+" (SMX+TMP) vira o nome da associação em todo o texto', () => {
    const txt = 'Legenda: SMX+TMP: Sulfametoxazol +\nTrimetoprima; IV: intravenosa.\nTRATAMENTO\nSMX+TMP 800 mg + 160 mg por via oral, 12/12 horas, por 6 semanas.';
    const { siglas } = medicamentosDoDocumento(txt);
    assert.equal(siglas['SMX+TMP'], 'Sulfametoxazol + Trimetoprima');
    const ach = extrairPosologiasDeProtocolo(txt, { titulo: 'x' });
    assert.equal(ach.length, 1);
    assert.equal(ach[0].medicamento, 'Sulfametoxazol + Trimetoprima');
});
