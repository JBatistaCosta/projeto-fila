const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('./posologiaIA.js');

test('pedido: de 1 a 8 trechos, texto cortado em 1500 caracteres', () => {
    assert.ok(P.validarPedido({ trechos: [] }).erro);
    assert.ok(P.validarPedido({ trechos: Array(9).fill({ id: 'a', texto: 'x' }) }).erro);
    const ok = P.validarPedido({ trechos: [{ id: 'a', texto: 'y'.repeat(3000) }], nome: 'Teste' });
    assert.equal(ok.trechos[0].texto.length, 1500);
});

test('saneamento: enum fora da lista e número absurdo não passam', () => {
    const itens = P.sanearResposta({ itens: [{
        trecho_id: 'z', tipo: 'inventado', rotulo: ' adultos ', faixa: { tipo_faixa: 'peso', min: 10, max: -5 },
        fases: [{ dose_qtd: 1e9, dose_unidade: 'litros', via: 'oral', frequencia_tipo: 'vezes_dia', frequencia_valor: 2, duracao_unidade: 'dias', duracao_valor: 7 }],
    }, null] });
    assert.equal(itens.length, 1);
    assert.equal(itens[0].tipo, 'outro');
    assert.equal(itens[0].rotulo, 'adultos');
    assert.equal(itens[0].trecho_id, 'z');
    assert.equal(itens[0].faixa.max, null);
    assert.equal(itens[0].faixa.unidade, 'kg');
    const f = itens[0].fases[0];
    assert.equal(f.dose_qtd, null); assert.equal(f.dose_unidade, null); assert.equal(f.via, null);
    assert.equal(f.frequencia_valor, 2); assert.equal(f.momento, 'nao_informado');
});

test('esquema: usa enums e campos obrigatórios; prompt traz os trechos com id', () => {
    assert.equal(P.ESQUEMA.properties.itens.items.properties.tipo.format, 'enum');
    assert.ok(P.ESQUEMA.properties.itens.items.required.includes('fases'));
    assert.match(P.montarPrompt([{ id: 'i1', texto: 'Tomar 1 comprimido 2 vezes ao dia.' }], 'Dipirona'), /\[i1\][\s\S]*Tomar 1 comprimido/);
});

test('interpretarTrechos usa a chamada injetada, passa o esquema e sanea a resposta', async () => {
    let visto;
    const r = await P.interpretarTrechos({ trechos: [{ id: 'a', texto: 'x' }], nome: 'N', model: 'm', chamar: async (a) => { visto = a; return { json: { itens: [{ tipo: 'posologia', rotulo: 'adultos', fases: [{ dose_qtd: 5, dose_unidade: 'mg', via: 'vo' }] }] }, tokens_in: 10, tokens_out: 5 }; } });
    assert.equal(visto.schema, P.ESQUEMA);
    assert.equal(r.itens[0].fases[0].dose_qtd, 5);
    assert.equal(r.tokens_out, 5);
});

test('protocolo: prompt diz a fonte; instrução tem regras, exemplos e campo medicamento', () => {
    assert.match(P.montarPrompt([{ id: 'a', texto: 'x' }], 'PCDT Teste', 'protocolo'), /protocolo clínico/);
    assert.match(P.montarPrompt([{ id: 'a', texto: 'x' }], 'Dipirona', 'bula'), /Medicamento: Dipirona/);
    assert.equal(P.validarPedido({ trechos: [{ id: 'a', texto: 'x' }], fonte: 'protocolo' }).fonte, 'protocolo');
    assert.equal(P.validarPedido({ trechos: [{ id: 'a', texto: 'x' }], fonte: 'qualquer' }).fonte, 'bula');
    assert.match(P.INSTRUCAO, /Exemplos:/);
    assert.ok(P.ESQUEMA.properties.itens.items.properties.medicamento);
    assert.equal(P.sanearItem({ trecho_id: 'a', tipo: 'posologia', medicamento: ' Ácido Fólico ', fases: [] }).medicamento, 'Ácido Fólico');
});
