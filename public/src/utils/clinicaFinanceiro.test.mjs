import test from 'node:test';
import assert from 'node:assert/strict';
import { parseValor, fmtReais, valorPorExtenso, validarRecibo, montarRecibo, numeroRecibo, fmtCpf, resumoCaixa, recibosDoDia, FORMAS, ROTULO_FORMA } from './clinicaFinanceiro.js';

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
