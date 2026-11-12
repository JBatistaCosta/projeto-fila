import test from 'node:test';
import assert from 'node:assert/strict';
import {
    construirCatalogos, tuplasParaItens, montarLab, montarImagem, preservarManuais, comparar, resumo, buscar,
    paraDocumento, deDocumento, paraCsv, susValido,
} from './examesCatalogo.js';
import { LAB_FREQUENTES, LAB_CATALOGO } from '../data/examesLabTuss.js';
import { IMAGEM_CATALOGO } from '../data/examesImagemTuss.js';
import { SUS_ESCOLHIDO } from '../data/examesConfig.js';

const labItens = () => tuplasParaItens([...LAB_FREQUENTES.flatMap(([, l]) => l), ...LAB_CATALOGO]).sort((a, b) => (a.t < b.t ? -1 : 1));

test('dados embutidos -> itens -> telas devolvem exatamente os dados embutidos (paridade com o gerador)', () => {
    const { frequentes, resto } = montarLab(labItens());
    assert.deepEqual(frequentes, LAB_FREQUENTES);
    assert.deepEqual(resto, LAB_CATALOGO);
    assert.deepEqual(montarImagem(tuplasParaItens(IMAGEM_CATALOGO, { imagem: true })), IMAGEM_CATALOGO);
});

test('SUS escolhido à mão consta nos dados embutidos', () => {
    const por = new Map(labItens().map((i) => [i.t, i]));
    for (const [t, s] of Object.entries(SUS_ESCOLHIDO)) assert.equal(por.get(t).s, s, t);
});

function planilhaFalsa() {
    // 1100 códigos 40300001.. (laboratório) e 40801xxx (RX); o resto do mapeamento define o SUS
    const tuss = [['Código', '', 'Termo']];
    for (let i = 1; i <= 1100; i++) tuss.push([String(40300000 + i), '', `Exame ${i}`]);
    tuss.push(['40805026', '', 'RX - Tórax']);
    tuss.push(['40304361', '', 'Hemograma completo']);
    const mapa = [['TUSS', '', 'SIGTAP', 'Nome', 'Situação']];
    mapa.push(['40300001', '', 202010090, 'DOSAGEM X', 'Mapeado']);          // único candidato (número perde o zero à esquerda)
    mapa.push(['40300002', '', '0202010091', 'A', 'Mapeado'], ['40300002', '', '0202010092', 'B', 'Mapeado']);  // dois: sem SUS
    mapa.push(['40304361', '', '0202020380', 'HEMOGRAMA COMPLETO', 'Mapeado'], ['40304361', '', '0202020999', 'OUTRO', 'Mapeado']);
    mapa.push(['40805026', '', '0204030153', 'RADIOGRAFIA DE TORAX', 'Mapeado']);
    mapa.push(['40300003', '', '0202010093', 'NÃO MAPEADO', 'Não mapeado']);
    return { tuss, mapa };
}

test('construirCatalogos: regra do SUS (único candidato, escolha manual, ambíguo em branco)', () => {
    const { tuss, mapa } = planilhaFalsa();
    const c = construirCatalogos(tuss, mapa);
    const lab = new Map(c.lab.map((i) => [i.t, i]));
    assert.equal(lab.get('40300001').s, '0202010090');   // zero à esquerda restaurado
    assert.equal(lab.get('40300002').s, '');
    assert.equal(lab.get('40300003').s, '');             // situação diferente de "Mapeado"
    assert.equal(lab.get('40304361').s, '0202020380');   // escolhido à mão entre dois candidatos
    const rx = c.imagem.find((i) => i.t === '40805026');
    assert.equal(rx.s, '0204030153');
    assert.equal(rx.m, 'RX');
    assert.ok(c.avisos.some((a) => a.includes('não existe na tabela')));   // códigos "mais pedidos" ausentes na planilha falsa
});

test('construirCatalogos recusa planilha que não é a tabela 22', () => {
    assert.throws(() => construirCatalogos([['1', '', 'x']], []), /tabela 22/);
    const { tuss } = planilhaFalsa();
    assert.throws(() => construirCatalogos(tuss, []), /Mapeamento/);
});

test('SUS escolhido que não consta no mapeamento é ignorado com aviso', () => {
    const { tuss, mapa } = planilhaFalsa();
    const c = construirCatalogos(tuss, mapa, { susEscolhido: { 40300001: '0299999999' } });
    assert.ok(c.avisos.some((a) => a.includes('0299999999')));
    assert.equal(c.lab.find((i) => i.t === '40300001').s, '0202010090');
});

test('edição manual do SUS é preservada na importação e aparece na comparação', () => {
    const atuais = [{ t: '40300001', n: 'Exame 1', s: '0202010999', sn: 'MEU', man: true }, { t: '40300009', n: 'Velho', s: '', sn: '' }];
    const novos = [{ t: '40300001', n: 'Exame 1', s: '0202010090', sn: 'DOSAGEM X' }, { t: '40300002', n: 'Exame 2', s: '', sn: '' }];
    const mant = preservarManuais(novos, atuais);
    assert.equal(mant[0].s, '0202010999');
    assert.equal(mant[0].man, true);
    assert.equal(mant[1].s, '');
    const d = comparar(atuais, mant);
    assert.deepEqual([d.adicionados.length, d.removidos.length, d.susMudou.length], [1, 1, 0]);
    assert.deepEqual(resumo(mant), { total: 2, comSus: 1, manuais: 1 });
});

test('busca por nome sem acento, TUSS e SUS', () => {
    const it = labItens();
    assert.ok(buscar(it, 'hemograma contagem plaquetas').some((i) => i.t === '40304361'));
    assert.ok(buscar(it, '40304361').length >= 1);
    assert.ok(buscar(it, '0202020380').some((i) => i.t === '40304361'));
    assert.deepEqual(buscar(it, '  '), []);
});

test('documento do Firestore: ida e volta, e rejeita dados inválidos', () => {
    const itens = [{ t: '40300001', n: 'Exame 1', s: '0202010090', sn: 'X', man: true }, { t: '40300002', n: 'Exame 2', s: '', sn: '' }, { t: '40805026', n: 'RX', s: '', sn: '', m: 'RX' }];
    const doc = paraDocumento(itens, { fonte: 'f', versao: 'v1', agoraMs: 1, por: 'u' });
    assert.equal(doc.total, 3);
    assert.ok(doc.itens.every((x) => !Array.isArray(x)));   // Firestore não aceita lista dentro de lista
    assert.deepEqual(deDocumento(doc), itens);
    assert.equal(deDocumento({ itens: [{ t: '123', n: 'x' }] }), null);
    assert.equal(deDocumento({ itens: [{ t: '40300001', n: 'x', s: '123' }] }), null);
    assert.equal(deDocumento(null), null);
    assert.equal(deDocumento({ itens: [] }), null);
});

test('susValido e CSV', () => {
    assert.ok(susValido('') && susValido('0202020380'));
    assert.ok(!susValido('123') && !susValido('02020203801') && !susValido('abcdefghij'));
    const csv = paraCsv([{ t: '40300001', n: 'Exame "1"', s: '0202010090', sn: 'X', man: true }]);
    assert.ok(csv.startsWith('﻿"tuss";"nome"'));
    assert.ok(csv.includes('"Exame ""1"""') && csv.includes('"sim"'));
});
