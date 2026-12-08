import test from 'node:test';
import assert from 'node:assert/strict';
import * as a from './anvisaPdf.js';

// Trecho no formato do pdftotext de uma bula profissional da Anvisa (modelo real, encurtado).
const BULA = `Meronem® I.V.
Pfizer Brasil Ltda.
Pó para solução injetável

MERONEM® I.V.
meropeném
I - IDENTIFICAÇÃO DO MEDICAMENTO
Nome comercial: Meronem® I.V.
Nome genérico: meropeném
APRESENTAÇÕES
Pó para solução injetável contendo 500 mg ou 1 g.

1

II - INFORMAÇÕES TÉCNICAS AOS PROFISSIONAIS DE SAÚDE
1. INDICAÇÕES
Infecções do trato respiratório inferior (ver item
9. Reações Adversas).
2. RESULTADOS DE EFICÁCIA
O meropeném é estável em testes de suscetibilidade.
3. CARACTERÍSTICAS FARMACOLÓGICAS
Propriedades farmacodinâmicas e mais texto da seção.
10. SUPERDOSE
Em caso de superdose, tratamento sintomático.
III - DIZERES LEGAIS
Registro: 1.2110.0433
Registrado por:
Pfizer Brasil Ltda.
Rua Alexandre Dumas, 1.860
Esta bula foi aprovada pela Anvisa em 30/09/2026.
MERPOI_24

14
`;

test('registro, data, público, nome e fabricante', () => {
    const r = a.parseBulaAnvisa(BULA, 'meronem.pdf');
    assert.deepEqual(r.registros, ['121100433']);
    assert.equal(r.bula_date, '2026-09-30');
    assert.equal(r.audience, 'profissional');
    assert.equal(r.name, 'Meronem® I.V.');
    assert.equal(r.manufacturer, 'Pfizer Brasil Ltda.');
});
test('seções: títulos numerados e romanos; remissão em caixa mista não vira título; página some', () => {
    const r = a.parseBulaAnvisa(BULA);
    const t = r.sections.map((s) => s.title);
    assert.ok(t.includes('1. INDICAÇÕES') && t.includes('10. SUPERDOSE') && t.includes('III - DIZERES LEGAIS'));
    assert.ok(!t.some((x) => /Reações Adversas/.test(x)));
    assert.ok(r.sections.every((s) => s.text.length > 0));
    assert.ok(!r.sections.some((s) => /^\d{1,3}$/m.test(s.text.split('\n').pop())));
    assert.ok(r.sections.find((s) => s.title === '1. INDICAÇÕES').text.includes('9. Reações Adversas).'));
});
test('menos de 3 títulos vira uma seção só', () => {
    const r = a.parseBulaAnvisa('Texto solto sem títulos. '.repeat(40));
    assert.equal(r.sections.length, 1);
    assert.equal(r.sections[0].title, 'Bula');
    assert.ok(r.avisos.includes('nenhum número de registro legível'));
});
test('sumário sem corpo, repetido adiante, é descartado', () => {
    const txt = '1. INDICAÇÕES\n2. CONTRAINDICAÇÕES\n3. POSOLOGIA E MODO DE USAR\n1. INDICAÇÕES\nTexto das indicações aqui.\n2. CONTRAINDICAÇÕES\nTexto das contraindicações.\n3. POSOLOGIA E MODO DE USAR\nTexto da posologia.';
    const s = a.dividirSecoes(txt);
    assert.deepEqual(s.map((x) => x.title), ['1. INDICAÇÕES', '2. CONTRAINDICAÇÕES', '3. POSOLOGIA E MODO DE USAR']);
});
test('bula do paciente e vários registros', () => {
    const txt = '1. PARA QUE ESTE MEDICAMENTO É INDICADO?\nTexto.\n2. COMO ESTE MEDICAMENTO FUNCIONA?\nTexto.\n3. QUANDO NÃO DEVO USAR ESTE MEDICAMENTO?\nTexto.\nReg. MS - 1.0180.0279\nMS 1.0573.0187\nRegistro: 1.0180.0279';
    const r = a.parseBulaAnvisa(txt);
    assert.equal(r.audience, 'paciente');
    assert.deepEqual(r.registros, ['101800279', '105730187']);
});
test('extrairData pega a última citada e aceita "atualizada"', () => {
    assert.equal(a.extrairData('aprovada pela Anvisa em 01/02/2020 ... Bula atualizada em 15/03/2024'), '2024-03-15');
    assert.equal(a.extrairData('sem data'), null);
});
test('ids, alias e registro do catálogo', () => {
    assert.equal(a.docIdAnvisa('121100433', '2026-09-30'), 'anvisa_121100433_20260930');
    assert.equal(a.docIdAnvisa('121100433', null), 'anvisa_121100433_semdata');
    assert.equal(a.aliasDeRegistro('121100433'), 'anvisa_reg_121100433');
    assert.equal(a.registro9('1211004330012'), '121100433');
    assert.equal(a.registro9('1.2110.0433'), '121100433');
    assert.equal(a.registro9('1234'), null);
    const m = a.mapaDePerfis([{ id: 'a', cmed: { registro_anvisa: '1211004330012' } }, { id: 'b', cmed: { registro_anvisa: '1211004330020' } }, { id: 'c', cmed: {} }]);
    assert.deepEqual(m.get('121100433'), ['a', 'b']);
});
test('texto gigante é cortado com aviso', () => {
    const grande = '1. A AAAA\n' + 'x'.repeat(a.MAX_CHARS + 500) + '\n2. B BBBB\ny\n3. C CCCC\nz';
    const r = a.parseBulaAnvisa(grande);
    assert.ok(r.chars <= a.MAX_CHARS);
    assert.ok(r.avisos.some((x) => /cortado/.test(x)));
});

test('montarDocumentoBula e situacaoDaFila', () => {
    const r = a.parseBulaAnvisa(BULA, 'meronem.pdf');
    const d = a.montarDocumentoBula(r, 3);
    assert.equal(d.id, 'anvisa_121100433_20260930');
    assert.equal(d.data.source, 'anvisa');
    assert.deepEqual(d.data.aliases, ['anvisa_reg_121100433']);
    assert.equal(d.data.perfis_casados, 3);
    assert.equal(d.data.file, 'meronem.pdf');
    assert.equal(a.montarDocumentoBula(a.parseBulaAnvisa('Texto sem registro. '.repeat(40))), null);
    assert.equal(a.situacaoDaFila(r, false), 'pronto');
    assert.equal(a.situacaoDaFila(r, true), 'ja-existe');
    assert.equal(a.situacaoDaFila({ registros: [], chars: 999 }, false), 'sem-registro');
    assert.equal(a.situacaoDaFila({ registros: ['121100433'], chars: 10 }, false), 'sem-texto');
});

test('registro: "Reg. M.S. nº:" e lista "Registros:" com um número por linha', () => {
    assert.deepEqual(a.extrairRegistros('VENDA SOB PRESCRIÇÃO\nReg. M.S. nº: 1.0311.0139\nResp. Técnico'), ['103110139']);
    assert.deepEqual(a.extrairRegistros('DIZERES LEGAIS\nRegistros:\n1.0475.0052.001-3\n1.0475.0052.002-1\n1.0475.0052.004-8\nVenda sob prescrição'), ['104750052']);
    assert.deepEqual(a.extrairRegistros('Registro: 1.2110.0433'), ['121100433']);
});
