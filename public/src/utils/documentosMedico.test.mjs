import test from 'node:test';
import assert from 'node:assert/strict';
import { textoInicialDoTipo, temTextoProprio, TIPOS_EXTRAS, TITULO_ATESTADO } from './documentosMedico.js';

test('encaminhamento e declaração de comparecimento têm texto inicial com as variáveis e lacunas', () => {
    const e = textoInicialDoTipo('Encaminhamento médico');   // ignora maiúsculas
    assert.match(e, /@\{Nome do paciente\}/); assert.match(e, /@\{CID10\}/); assert.match(e, /____/);
    const c = textoInicialDoTipo('DECLARAÇÃO DE COMPARECIMENTO');
    assert.match(c, /COMPARECEU/); assert.match(c, /@\{Dia de início do afastamento\}/);
});

test('atestado e título livre não têm texto próprio (vale o padrão do atestado)', () => {
    assert.equal(textoInicialDoTipo(TITULO_ATESTADO), null);
    assert.equal(textoInicialDoTipo('Meu título livre'), null);
    assert.equal(temTextoProprio('LAUDO MÉDICO'), true);
    assert.equal(temTextoProprio(TITULO_ATESTADO), false);
});

test('todo tipo extra do menu tem texto inicial', () => {
    for (const t of TIPOS_EXTRAS) assert.ok(temTextoProprio(t.titulo), t.titulo);
});

test('só variáveis que o editor conhece', () => {
    const conhecidas = ['Nome do paciente', 'Idade', 'CPF', 'CNS', 'Dias de afastamento', 'Dia de início do afastamento', 'Nome do Acompanhante', 'CID10'];
    for (const t of ['DECLARAÇÃO MÉDICA', 'DECLARAÇÃO DE COMPARECIMENTO', 'ENCAMINHAMENTO MÉDICO', 'LAUDO MÉDICO', 'RELATÓRIO MÉDICO']) {
        for (const [, v] of textoInicialDoTipo(t).matchAll(/@\{([^}]+)\}/g)) assert.ok(conhecidas.includes(v), `${t}: ${v}`);
    }
});
