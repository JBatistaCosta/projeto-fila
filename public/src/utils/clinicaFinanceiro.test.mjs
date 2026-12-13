import test from 'node:test';
import assert from 'node:assert/strict';
import { parseValor, fmtReais, valorPorExtenso, validarRecibo, montarRecibo, numeroRecibo, fmtCpf, resumoCaixa, recibosDoDia, csvCaixa, notaFiscalValida, validarDespesa, montarDespesa, resumoDespesas, csvDespesas, FORMAS, ROTULO_FORMA } from './clinicaFinanceiro.js';

test('parseValor: formatos comuns e inválidos', () => {
    assert.equal(parseValor('150'), 15000);
    assert.equal(parseValor('150,5'), 15050);
    assert.equal(parseValor('150,50'), 15050);
    assert.equal(parseValor('1.234,56'), 123456);
    assert.equal(parseValor('1.234'), 123400);
    assert.equal(parseValor('R$ 80'), 8000);
    assert.equal(parseValor('0,01'), 1);
    for (const x of ['', 'abc', '0', '-5', '10,999', '1,2,3', null, undefined, '2000000']) assert.equal(parseValor(x), null, String(x));
});

test('fmtReais', () => {
    assert.equal(fmtReais(15050), 'R$ 150,50');
    assert.equal(fmtReais(5), 'R$ 0,05');
    assert.equal(fmtReais(123456789), 'R$ 1.234.567,89');
    assert.equal(fmtReais(0), 'R$ 0,00');
});

test('valor por extenso', () => {
    assert.equal(valorPorExtenso(15000), 'cento e cinquenta reais');
    assert.equal(valorPorExtenso(10000), 'cem reais');
    assert.equal(valorPorExtenso(100), 'um real');
    assert.equal(valorPorExtenso(15050), 'cento e cinquenta reais e cinquenta centavos');
    assert.equal(valorPorExtenso(1), 'um centavo');
    assert.equal(valorPorExtenso(250000), 'dois mil e quinhentos reais');
    assert.equal(valorPorExtenso(123456), 'mil, duzentos e trinta e quatro reais e cinquenta e seis centavos');
    assert.equal(valorPorExtenso(100000), 'mil reais');
    assert.equal(valorPorExtenso(21100), 'duzentos e onze reais');
    assert.equal(valorPorExtenso(100000000), 'um milhão de reais');
});

test('validarRecibo', () => {
    const bom = { pacienteNome: 'Ana', valor: '150', forma: 'pix', descricao: 'Consulta médica' };
    assert.equal(validarRecibo(bom).ok, true);
    const r = validarRecibo({ valor: '0', forma: 'x', descricao: '', pagadorCpf: '123' });
    assert.deepEqual(Object.keys(r.erros).sort(), ['descricao', 'forma', 'paciente', 'pagadorCpf', 'valor']);
});

test('montarRecibo: só campos aceitos e sem vazios', () => {
    const d = montarRecibo({ pacienteId: 'p1', pacienteNome: ' Ana ', valor: '150,00', forma: 'pix', descricao: 'Consulta', pagadorCpf: '123.456.789-01' }, { numero: 7, uid: 'u1', dia: '2026-12-13', agora: 'T' });
    assert.deepEqual(d, { numero: 7, dia: '2026-12-13', valorCentavos: 15000, forma: 'pix', pacienteId: 'p1', pacienteNome: 'Ana', descricao: 'Consulta', situacao: 'emitido', criadoPor: 'u1', criadoEm: 'T', pagadorCpf: '12345678901' });
});

test('numeroRecibo e CPF', () => {
    assert.equal(numeroRecibo(7), '000007');
    assert.equal(fmtCpf('12345678901'), '123.456.789-01');
});

test('resumoCaixa: cancelados ficam de fora do total', () => {
    const l = [
        { dia: 'd', valorCentavos: 10000, forma: 'pix', profissionalUid: 'm1', profissionalNome: 'Dr. A' },
        { dia: 'd', valorCentavos: 5000, forma: 'dinheiro', profissionalUid: 'm1', profissionalNome: 'Dr. A' },
        { dia: 'd', valorCentavos: 7000, forma: 'pix' },
        { dia: 'd', valorCentavos: 9999, forma: 'pix', situacao: 'cancelado' },
        { dia: 'x', valorCentavos: 1, forma: 'pix' },
    ];
    assert.equal(recibosDoDia(l, 'd').length, 4);
    const r = resumoCaixa(recibosDoDia(l, 'd'));
    assert.equal(r.total, 22000); assert.equal(r.qtd, 3); assert.equal(r.ticketMedio, 7333);
    assert.deepEqual(r.porForma.map((x) => [x.forma, x.qtd, x.total]), [['dinheiro', 1, 5000], ['pix', 2, 17000]]);
    assert.deepEqual(r.porProfissional, [{ uid: 'm1', nome: 'Dr. A', qtd: 2, total: 15000 }]);
    assert.deepEqual(r.cancelados, { qtd: 1, total: 9999 });
    assert.deepEqual(resumoCaixa([]).porForma, []);
});

test('todas as formas têm rótulo', () => { FORMAS.forEach((f) => assert.ok(ROTULO_FORMA[f])); });

test('nota fiscal: validação e entra no recibo só se válida', () => {
    for (const x of ['123', 'NFS-e 2026/45', 'A.1_b']) assert.equal(notaFiscalValida(x), true, x);
    for (const x of ['', '   ', 'x'.repeat(31), '<b>', '1;2']) assert.equal(notaFiscalValida(x), false, x);
    const base = { pacienteNome: 'Ana', valor: '100', forma: 'pix', descricao: 'Consulta' };
    assert.equal(validarRecibo({ ...base, notaFiscal: '<b>' }).ok, false);
    assert.equal(validarRecibo({ ...base, notaFiscal: '55' }).ok, true);
    assert.equal(montarRecibo({ ...base, notaFiscal: '55' }, { numero: 1, uid: 'u', dia: '2026-12-13' }).notaFiscal, '55');
    assert.equal('notaFiscal' in montarRecibo({ ...base, notaFiscal: '' }, { numero: 1, uid: 'u', dia: '2026-12-13' }), false);
});

test('CSV do caixa: separador ;, vírgula decimal, aspas e fórmulas neutralizadas, cancelado marcado, sem CPF', () => {
    const csv = csvCaixa([
        { numero: 2, dia: '2026-12-13', pacienteNome: '=Ana; "X"', descricao: 'Consulta', forma: 'pix', valorCentavos: 15050, situacao: 'emitido', notaFiscal: '77', pagadorCpf: '12345678901' },
        { numero: 1, dia: '2026-12-12', pacienteNome: 'Bia', descricao: 'Retorno', forma: 'dinheiro', valorCentavos: 8000, situacao: 'cancelado' },
    ]);
    const l = csv.replace('\ufeff', '').trim().split('\r\n');
    assert.equal(l[0], 'Número;Data;Paciente;Referente a;Forma;Valor (R$);Situação;Nota fiscal;Profissional');
    assert.equal(l[1], '000001;12/12/2026;Bia;Retorno;Dinheiro;80,00;Cancelado;;');
    assert.equal(l[2], '000002;13/12/2026;"\'=Ana; ""X""";Consulta;Pix;150,50;Emitido;77;');
    assert.ok(!csv.includes('12345678901'));
});

test('despesas: validação, documento, resumo e resultado, CSV', () => {
    const ok = { valor: '1.200,00', categoria: 'aluguel', descricao: 'Aluguel', dia: '2026-12-10' };
    assert.equal(validarDespesa(ok).ok, true);
    for (const x of [{ valor: '0' }, { categoria: 'x' }, { descricao: '' }, { dia: '10/12' }]) assert.equal(validarDespesa({ ...ok, ...x }).ok, false);
    const d = montarDespesa(ok, { uid: 'u', agora: 't' });
    assert.deepEqual(d, { dia: '2026-12-10', valorCentavos: 120000, categoria: 'aluguel', descricao: 'Aluguel', situacao: 'lancada', criadoPor: 'u', criadoEm: 't' });
    const lista = [d, { ...d, valorCentavos: 5000, categoria: 'materiais' }, { ...d, valorCentavos: 99999, situacao: 'cancelada' }];
    const r = resumoDespesas(lista, 200000);
    assert.equal(r.total, 125000); assert.equal(r.qtd, 2); assert.equal(r.canceladas, 1); assert.equal(r.resultado, 75000);
    assert.deepEqual(r.porCategoria.map((c) => c.categoria), ['aluguel', 'materiais']);
    assert.equal(resumoDespesas([], 0).resultado, 0);
    assert.ok(resumoDespesas([d], 0).resultado < 0);
    const csv = csvDespesas(lista).replace('\ufeff', '').trim().split('\r\n');
    assert.equal(csv[0], 'Data;Categoria;Descrição;Valor (R$);Situação'); assert.match(csv[1], /^10\/12\/2026;Aluguel e condomínio;Aluguel;1200,00;Lançada$/); assert.equal(csv.length, 4);
});
