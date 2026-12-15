import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlAbaResultados, htmlTabela, htmlGrafico, htmlFormulario, htmlSugestoes } from './ResultadosView.js';
import { montarTabela } from '../utils/resultadosLab.js';
import { formVazio, adicionarPainel } from '../utils/resultadosForm.js';

const coletas = Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, data: `2026-0${i + 1}-10`, criado_em_ms: i, itens: [{ exameId: 'hb', valor: 10 + i, unidade: 'g/dL', refMin: 12, refMax: 16 }, { exameId: 'hiv', texto: 'não reagente' }] }));

test('sem paciente só mostra a busca', () => {
    const h = htmlAbaResultados({ nome: '', pacienteId: '', coletas: [] });
    assert.match(h, /id="res-paciente"/);
    assert.ok(!h.includes('btn-res-nova'));
});

test('tabela: 6 colunas por página, abre na mais recente, marca fora da referência com texto', () => {
    const t = montarTabela(coletas);
    const h = htmlTabela(t, {});
    assert.equal((h.match(/<th style="text-align:right/g) || []).length, 6);
    assert.match(h, /10\/08\/2026/);
    assert.ok(!h.includes('10/01/2026'));
    assert.match(h, /data-pag="resCol:2"/);
    assert.match(h, /aria-label="acima da referência"/);
    const h1 = htmlTabela(t, { col: 2 });
    assert.match(h1, /10\/01\/2026/);
    assert.match(h1, /aria-label="abaixo da referência"/);
});

test('tabela vazia', () => {
    assert.match(htmlTabela(montarTabela([])), /Nenhuma coleta/);
});

test('gráfico só com 2 pontos numéricos', () => {
    const t = montarTabela(coletas);
    assert.match(htmlGrafico(t, 'hb||g/dL'), /<svg/);
    assert.match(htmlGrafico(t, 'hiv||'), /ao menos 2 coletas/);
});

test('formulário lista painéis e itens; sugestões com exame livre', () => {
    const f = formVazio('2026-12-11');
    adicionarPainel(f, 'tireoide');
    const h = htmlFormulario(f);
    assert.match(h, /data-res-painel="obstetricia"/);
    assert.match(h, /data-res-f="valorTxt"/);
    assert.match(h, /TSH/);
    assert.match(htmlSugestoes('tsh'), /data-res-add="tsh"/);
    assert.match(htmlSugestoes('xyzabc'), /como exame livre/);
});

test('aba com paciente mostra coletas paginadas (10 por página)', () => {
    const muitas = Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, data: '2026-01-01', itens: [{ exameId: 'hb', valor: 1 }] }));
    const h = htmlAbaResultados({ nome: 'Ana', pacienteId: 'p1', coletas: muitas, pag: {} });
    assert.match(h, /data-pag="resColetas:2"/);
    assert.equal((h.match(/data-res-editar=/g) || []).length, 10);
});

test('prévia da barra mostra lidos e não identificados', async () => {
    const { htmlPreviaBarra } = await import('./ResultadosView.js');
    const h = htmlPreviaBarra({ lidos: [{ nome: 'Hemoglobina', valor: '12,3', unidade: 'g/dL', estado: 'novo' }], ignorados: ['3,1'], avisos: [] });
    assert.match(h, /Hemoglobina/); assert.match(h, /Não identificado \(1\)/); assert.match(h, /3,1/);
    assert.match(htmlPreviaBarra({ lidos: [], ignorados: [] }), /Não reconheci/);
});

test('respostas possíveis: tipagem tem os 8 tipos e todo exame qualitativo do catálogo tem lista', async () => {
    const { respostasDoExame } = await import('../data/respostasResultado.js');
    const { EXAMES_RESULTADO } = await import('../data/examesResultado.js');
    assert.equal(respostasDoExame('tipagem').length, 8);
    assert.ok(respostasDoExame('urina-proteina').includes('+++'));
    for (const e of EXAMES_RESULTADO.filter((x) => x.tipo === 'qual' || x.tipo === 'texto')) assert.ok(respostasDoExame(e.id).length >= 2, e.id);
});

test('titulação e padrão: compõe o texto do FAN', async () => {
    const { comporResposta, partesResposta, titulacaoDoExame } = await import('../data/respostasResultado.js');
    assert.ok(titulacaoDoExame('fan').padroes.length >= 8);
    let t = comporResposta('', { titulo: '1/160' });
    assert.equal(t, 'Reagente 1/160');
    t = comporResposta(t, { padrao: 'nuclear pontilhado fino' });
    assert.equal(t, 'Reagente 1/160, padrão nuclear pontilhado fino');
    assert.deepEqual(partesResposta(t), { base: 'Reagente', titulo: '1/160', padrao: 'nuclear pontilhado fino' });
    assert.equal(comporResposta(t, { titulo: '1/160' }), 'Reagente, padrão nuclear pontilhado fino');   // clicar de novo tira
    assert.equal(comporResposta('Não reagente', {}), 'Não reagente');
});

test('quadro de referências internas mostra fonte, situação e a chave de teste', async () => {
    const { htmlReferencias } = await import('./ResultadosView.js');
    const h = htmlReferencias({ paciente: { incluirAConferir: false }, pag: {} });
    assert.match(h, /Referências internas/); assert.match(h, /Rosenfeld/); assert.match(h, /a conferir/); assert.match(h, /res-ref-teste/);
    assert.match(h, /Abrir a fonte/); assert.match(h, /data-pag="ref:2"/);
});

test('cartão de pedidos: mostra pendente, resultado e botão de lançar', async () => {
    const { htmlPedidosSolicitados } = await import('./ResultadosView.js');
    const pedidos = [{ id: 'p1', tipo: 'lab', emitida_em_ms: Date.UTC(2026, 11, 10, 15), localNome: 'Consultório', pedido: { exams: [{ name: 'TSH', tuss: '40316521' }, { name: 'Exame que ninguém conhece' }] } }];
    const h = htmlPedidosSolicitados(pedidos, [], 1);
    assert.match(h, /Exames solicitados pelo sistema/);
    assert.match(h, /data-res-lancar="p1"/);
});

test('conjunto (EAS): parâmetros da urina aparecem sob um cabeçalho do grupo, no formulário e na tabela', async () => {
    const { htmlFormulario, htmlTabela } = await import('./ResultadosView.js');
    const { formVazio, adicionarItem } = await import('../utils/resultadosForm.js');
    const { montarTabela } = await import('../utils/resultadosLab.js');
    const f = formVazio('2026-12-10');
    adicionarItem(f, { exameId: 'urina-glicose' }); adicionarItem(f, { exameId: 'urina-ph' }); adicionarItem(f, { exameId: 'tsh' });
    const h = htmlFormulario(f);
    assert.equal((h.match(/class="conj-cab"/g) || []).length, 1);
    assert.match(h, /Urina \(EAS\)/);
    const t = montarTabela([{ id: 'a', data: '2026-12-10', itens: [{ exameId: 'urina-glicose', nome: 'Urina: glicose', valorTxt: 'Ausente', tipo: 'texto' }, { exameId: 'urina-ph', nome: 'Urina: pH', valorTxt: '6', tipo: 'num' }, { exameId: 'tsh', nome: 'TSH', valorTxt: '2', tipo: 'num' }] }]);
    const ht = htmlTabela(t);
    assert.equal((ht.match(/class="conj-cab"/g) || []).length, 1);
    assert.doesNotMatch(ht, />Urina: glicose</);
});

test('importação de PDF: quadro de conferência do paciente (confere, diferente, não achei) e campo do laboratório', async () => {
    const { htmlConferenciaPdf, htmlImportar } = await import('./ResultadosView.js');
    assert.match(htmlConferenciaPdf({ conferencia: { nomePdf: 'Maria Silva', nomeTela: 'Maria Silva', ok: true } }), /confere/);
    assert.match(htmlConferenciaPdf({ conferencia: { nomePdf: 'Ana Souza', nomeTela: 'Maria Silva', ok: false } }), /DIFERENTE/);
    assert.match(htmlConferenciaPdf({ conferencia: { nomePdf: '', nomeTela: 'Maria Silva', ok: null } }), /Não achei o nome do paciente/);
    const h = htmlImportar({ texto: 'x', coletas: [{ data: '2026-12-10', observacao: '', incluir: true, itens: [] }], avisos: [], ignorados: [], conferencia: { nomePdf: 'A', nomeTela: 'B', ok: false }, laboratorio: 'Lab X', labOrigem: 'site' }, []);
    assert.match(h, /id="imp-lab"[^>]*value="Lab X"/);
});

test('importar imagem: botão, lista de páginas lidas com confiança e botão para tirar a página', async () => {
    const { htmlImportar, htmlPaginasImagem } = await import('./ResultadosView.js');
    assert.match(htmlImportar({ texto: '', coletas: null, avisos: [], ignorados: [] }, []), /id="btn-imp-img"[^>]*>📷 Importar imagem\(ns\)/);
    const h = htmlPaginasImagem({ paginas: [{ nome: 'a.jpg', texto: 'x', conf: 91 }, { nome: 'b.jpg', texto: 'y', conf: 50 }] });
    assert.match(h, /Páginas lidas \(2\)/);
    assert.match(h, /data-imp-pag-rem="1"/);
    assert.match(h, /#b91c1c[^>]*>50%/);   // confiança baixa em vermelho
    assert.match(htmlImportar({ texto: '', coletas: null, avisos: [], ignorados: [], paginas: [{ nome: 'a', texto: '', conf: 90 }] }, []), /\+ Mais páginas \(imagem\)/);
});
