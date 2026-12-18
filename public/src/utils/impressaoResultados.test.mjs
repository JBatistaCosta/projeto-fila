import test from 'node:test';
import assert from 'node:assert/strict';
import { montarTabela } from './resultadosLab.js';
import { filtrarParaImpressao, opcoesDeExames, dentroDoIntervalo, htmlImpressaoHistorico, resumoDoFiltro } from './impressaoResultados.js';

const col = (data, itens, extra = {}) => ({ data, itens, ...extra });
const it = (exameId, nome, valor, unidade, ref = {}) => ({ exameId, nome, valor, unidade, ...ref });
const coletas = [
    col('2026-10-01', [it('hb', 'Hemoglobina', 9.1, 'g/dL', { refMin: 12, refMax: 16, refFonte: 'laboratorio', refTexto: '12 a 16' }), it('na', 'Sódio', 140, 'mEq/L')], { identificacao: 'A1' }),
    col('2026-11-10', [it('hb', 'Hemoglobina', 11, 'g/dL', { refMin: 12, refMax: 16, refFonte: 'laboratorio', refTexto: '12 a 16' })]),
    col('2026-12-05', [it('na', 'Sódio', 131, 'mEq/L', { refMin: 135, refMax: 145, refFonte: 'laboratorio', refTexto: '135 a 145' }), it('k', 'Potássio', 4.1, 'mEq/L')]),
];
const tab = montarTabela(coletas, {});

test('intervalo de datas: limites incluídos, vazio = sem limite, invertido é trocado', () => {
    assert.ok(dentroDoIntervalo('2026-11-10', '2026-11-10', '2026-11-10'));
    assert.ok(dentroDoIntervalo('2026-01-01', '', ''));
    assert.ok(dentroDoIntervalo('2026-11-10', '2026-12-01', '2026-10-01'));
    assert.ok(!dentroDoIntervalo('2026-09-30', '2026-10-01', ''));
    assert.ok(!dentroDoIntervalo('', '', ''));
});

test('filtra por datas e por exames; exame sem resultado no período sai', () => {
    const f = filtrarParaImpressao(tab, { de: '2026-11-01', ate: '2026-12-31' });
    assert.deepEqual(f.datas, ['2026-11-10', '2026-12-05']);
    assert.deepEqual(f.linhas.map((l) => l.exameId).sort(), ['hb', 'k', 'na']);
    const g = filtrarParaImpressao(tab, { chaves: new Set(tab.linhas.filter((l) => l.exameId === 'na').map((l) => l.chave)) });
    assert.deepEqual(g.linhas.map((l) => l.exameId), ['na']);
    assert.equal(g.datas.length, 3);
    const h = filtrarParaImpressao(tab, { de: '2026-12-01', chaves: new Set(tab.linhas.filter((l) => l.exameId === 'hb').map((l) => l.chave)) });
    assert.equal(h.linhas.length, 0);
});

test('opções do filtro trazem exame, unidade, grupo e quantidade', () => {
    const o = opcoesDeExames(tab);
    assert.equal(o.length, 3);
    assert.deepEqual(o.find((x) => x.nome === 'Hemoglobina'), { chave: o.find((x) => x.nome === 'Hemoglobina').chave, nome: 'Hemoglobina', unidade: 'g/dL', grupo: 'Hemograma', n: 2 });
});

test('HTML de impressão: paciente, datas, setas, referência, nota; sem referência quando desligada', () => {
    const f = filtrarParaImpressao(tab, {});
    const h = htmlImpressaoHistorico({ paciente: { nome: 'Fulano Teste', nascimento: '1980-01-01' }, tabela: f, filtro: resumoDoFiltro(f, {}), emitidoEm: '14/12/2026' });
    assert.ok(h.includes('Fulano Teste') && h.includes('01/10/2026') && h.includes('10/11/2026') && h.includes('05/12/2026'));
    assert.ok(h.includes('↓') && h.includes('12 a 16') && h.includes('135 a 145') && h.includes('ID A1'));
    assert.ok(/não são conduta|Não são conduta/i.test(h));
    const s = htmlImpressaoHistorico({ paciente: { nome: 'X' }, tabela: f, referencia: false });
    assert.ok(!s.includes('12 a 16'));
});

test('muitas coletas viram vários blocos de colunas (quebra de página)', () => {
    const muitas = Array.from({ length: 20 }, (_, i) => col(`2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + i).padStart(2, '0')}`, [it('hb', 'Hemoglobina', 10 + i / 10, 'g/dL')]));
    const f = filtrarParaImpressao(montarTabela(muitas, {}), {});
    const h = htmlImpressaoHistorico({ paciente: { nome: 'X' }, tabela: f });
    assert.equal((h.match(/<table/g) || []).length, 3);
    assert.ok(h.includes('class="nova"'));
});

test('nome do paciente com HTML é escapado', () => {
    const h = htmlImpressaoHistorico({ paciente: { nome: '<img src=x onerror=1>' }, tabela: filtrarParaImpressao(tab, {}) });
    assert.ok(!h.includes('<img src=x'));
});

test('referência interna: só aparece quando pedida (marcada como interna, a conferir)', () => {
    const cs = [col('2026-12-01', [it('hb', 'Hemoglobina', 9, 'g/dL')])];
    const pac = { sexo: 'Masculino', nascimento: '1980-01-01' };
    const com = filtrarParaImpressao(montarTabela(cs, { ...pac, incluirAConferir: true }), {});
    const sem = filtrarParaImpressao(montarTabela(cs, { ...pac, incluirAConferir: false }), {});
    const a = htmlImpressaoHistorico({ paciente: pac, tabela: com, refInterna: true });
    const b = htmlImpressaoHistorico({ paciente: pac, tabela: sem, refInterna: false });
    assert.equal(com.linhas[0].celulas[0].refFonte, 'interna');
    assert.ok(a.includes('(interna)') && a.includes('a conferir') && a.includes('class="v fora"'));
    assert.ok(!b.includes('(interna)') && !b.includes('class="v fora"'));
    assert.ok(a.includes('inclui referências internas do sistema'));
    assert.ok(!b.includes('inclui referências internas do sistema'));
});
