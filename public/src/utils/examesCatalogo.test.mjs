import test from 'node:test';
import assert from 'node:assert/strict';
import {
    construirCatalogos, tuplasParaItens, montarLab, montarImagem, preservarManuais, comparar, resumo, buscar,
    paraDocumento, deDocumento, paraCsv, susValido,
    nomeDoPedido, normalizarApelidos, validarPacote, pacotesParaDocumento, deDocumentoPacotes, buscarPacotes,
    importarModelos, mesclarModelos, textoIndicacao,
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
    assert.deepEqual(resumo(mant), { total: 2, comSus: 1, manuais: 1, apelidos: 0 });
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
    assert.ok(csv.startsWith('﻿"tuss";"nome_oficial";"nome_do_pedido";"apelidos"'));
    assert.ok(csv.includes('"Exame ""1"""') && csv.includes('"sim"'));
});

test('nome do pedido: editado > "mais pedidos" > nome oficial; apelidos entram na busca e na tela', () => {
    const it = labItens();
    const hemo = it.find((i) => i.t === '40304361');
    assert.equal(nomeDoPedido(hemo), 'Hemograma completo');             // nome de balcão dos mais pedidos
    assert.match(hemo.n, /contagem de plaquetas/);                       // oficial é outro
    assert.equal(nomeDoPedido({ ...hemo, p: 'Hemograma' }), 'Hemograma');
    const novo = it.map((i) => (i.t === '40304361' ? { ...i, p: 'Hemograma', a: ['HMG', 'sangue completo'] } : i));
    assert.ok(buscar(novo, 'hmg').some((i) => i.t === '40304361'));
    assert.ok(buscar(novo, 'sangue completo').some((i) => i.t === '40304361'));
    const { frequentes } = montarLab(novo);
    const tupla = frequentes[0][1].find((x) => x[0] === '40304361');
    assert.equal(tupla[1], 'Hemograma');
    assert.equal(tupla[4], hemo.n);                                      // oficial fica como dica
    assert.equal(tupla[5], 'HMG ; sangue completo');
    const img = montarImagem([{ t: '40805026', n: 'RX - Tórax', s: '', sn: '', m: 'RX', p: 'RX de tórax', a: ['raio x'] }]);
    assert.deepEqual(img[0], ['40805026', 'RX de tórax', '', '', 'RX', 'raio x']);
});

test('apelidos: separa por vírgula/ponto e vírgula, sem repetir', () => {
    assert.deepEqual(normalizarApelidos(' TSH, tsh ;  glicemia\n'), ['TSH', 'glicemia']);
    assert.deepEqual(normalizarApelidos(['a', ' a ', 'b']), ['a', 'b']);
    assert.deepEqual(normalizarApelidos(''), []);
});

test('nome e apelidos editados vão e voltam pelo documento e sobrevivem à importação', () => {
    const atuais = [{ t: '40300001', n: 'Exame 1', s: '', sn: '', p: 'Meu nome', a: ['x', 'y'] }];
    const doc = paraDocumento(atuais, { agoraMs: 1 });
    const volta = deDocumento(doc);
    assert.equal(volta[0].p, 'Meu nome');
    assert.deepEqual(volta[0].a, ['x', 'y']);
    const novos = [{ t: '40300001', n: 'Exame 1 (novo nome oficial)', s: '0202010090', sn: 'X' }];
    const mant = preservarManuais(novos, volta);
    assert.equal(mant[0].p, 'Meu nome');
    assert.deepEqual(mant[0].a, ['x', 'y']);
    assert.equal(mant[0].s, '0202010090');   // SUS não era manual: vem da planilha nova
});

test('pacotes: validação, documento e busca por nome/apelido', () => {
    const base = { lab: [{ t: '40302547' }, { t: '40301605' }, { t: '40301583' }], imagem: [{ t: '40805026' }] };
    const ok = { id: 'pk_1', n: 'Perfil lipídico', tp: 'lab', t: ['40301605', '40301583', '40302547'], a: ['lipidograma'] };
    assert.deepEqual(validarPacote(ok, base), []);
    assert.match(validarPacote({ ...ok, n: '' }, base).join(' '), /nome/);
    assert.match(validarPacote({ ...ok, t: ['40301605'] }, base).join(' '), /2 exames/);
    assert.match(validarPacote({ ...ok, t: ['40301605', '40301605'] }, base).join(' '), /repetido/);
    assert.match(validarPacote({ ...ok, t: ['40301605', '40805026'] }, base).join(' '), /40805026/);   // código de imagem em pacote de lab
    const doc = pacotesParaDocumento([ok], { agoraMs: 5 });
    assert.ok(doc.itens.every((x) => !Array.isArray(x)));
    assert.deepEqual(deDocumentoPacotes(doc), [ok]);
    assert.deepEqual(deDocumentoPacotes(null), []);
    assert.equal(buscarPacotes([ok], 'perfil lip').length, 1);
    assert.equal(buscarPacotes([ok], 'lipidograma').length, 1);
    assert.equal(buscarPacotes([ok], 'perfil', 'imagem').length, 0);
    assert.equal(buscarPacotes([ok], '').length, 0);
});

test('busca também pelo nome do procedimento SIGTAP', () => {
    const itens = [{ t: '40105016', n: 'Determinação das pressões respiratórias máximas', s: '0211080012', sn: 'DETERMINACAO DE PRESSOES RESPIRATORIAS MAXIMAS' },
        { t: '41101014', n: 'RM - Crânio', s: '0207010064', sn: 'RESSONANCIA MAGNETICA DE CRANIO' }];
    assert.deepEqual(buscar(itens, 'ressonancia').map((i) => i.t), ['41101014']);   // só existe no nome SIGTAP
    assert.deepEqual(buscar(itens, 'RESSONÂNCIA magnetica').map((i) => i.t), ['41101014']);
});

test('modelos de protocolo: importa, descarta TUSS inexistente e CID fora do catálogo', () => {
    const lab = labItens();
    const [a, b, c] = lab.slice(0, 3).map((i) => i.t);
    const base = { lab, imagem: [] };
    const r = importarModelos([
        { nome: 'Rastreio de diabetes', tipo: 'lab', apelidos: ['dm'], indicacao: 'Rastreio', cid10: ['e11.9', 'Z99.9', 'xx'], fonte: 'SBD', exames: [a, b, c] },
        { nome: 'Modelo com código falso', tipo: 'lab', exames: [a, '99999999'] },
        { nome: 'Curto', tipo: 'lab', exames: [a] },
    ], base, new Set(['E11.9']));
    assert.equal(r.modelos.length, 1);
    assert.equal(r.erros.length, 2);
    const m = r.modelos[0];
    assert.deepEqual(m.cid, ['E11.9']);
    assert.equal(m.k, 'modelo'); assert.equal(m.rev, false);
    assert.equal(r.avisos.length, 2);   // formato inválido + fora do catálogo
    assert.equal(textoIndicacao(m), 'Rastreio (CID-10: E11.9)');
});

test('modelos: ida e volta no documento e mesclagem mantém "revisado" se nada mudou', () => {
    const lab = labItens();
    const t = lab.slice(0, 3).map((i) => i.t);
    const novo = importarModelos([{ nome: 'Rastreio de diabetes', tipo: 'lab', indicacao: 'Rastreio', cid10: ['E11.9'], exames: t }], { lab, imagem: [] }).modelos;
    const doc = pacotesParaDocumento(novo);
    const volta = deDocumentoPacotes(doc);
    assert.equal(volta[0].k, 'modelo'); assert.deepEqual(volta[0].cid, ['E11.9']);
    const revisado = [{ ...volta[0], rev: true }];
    assert.equal(mesclarModelos(revisado, novo)[0].rev, true);
    const mudou = importarModelos([{ nome: 'Rastreio de diabetes', tipo: 'lab', indicacao: 'Outro texto', cid10: ['E11.9'], exames: t }], { lab, imagem: [] }).modelos;
    assert.equal(mesclarModelos(revisado, mudou)[0].rev, false);
});

test('validarPacote recusa CID em formato inválido', () => {
    const lab = labItens();
    const t = lab.slice(0, 2).map((i) => i.t);
    assert.ok(validarPacote({ n: 'X', tp: 'lab', t, cid: ['abc'] }, { lab, imagem: [] }).some((e) => /CID-10/.test(e)));
    assert.equal(validarPacote({ n: 'X', tp: 'lab', t, cid: ['E11.9'] }, { lab, imagem: [] }).length, 0);
});
