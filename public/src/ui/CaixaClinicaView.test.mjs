import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlCaixa, htmlFormDespesa, htmlFormRecibo, htmlReciboImpressao, htmlCaixaImpressao } from './CaixaClinicaView.js';

const R = (o) => ({ id: 'a', numero: 1, dia: '2026-12-13', valorCentavos: 15000, forma: 'pix', pacienteNome: 'Ana <b>', descricao: 'Consulta', situacao: 'emitido', ...o });

test('caixa vazio: estado vazio e zeros', () => {
    const h = htmlCaixa({ recibos: [], dia: '2026-12-13' });
    assert.match(h, /Nenhum recibo neste período/); assert.match(h, /R\$ 0,00/); assert.match(h, /id="cx-novo"/);
    assert.ok(!h.includes('cx-imprimir-caixa'));
});
test('caixa: total sem cancelados, escapa HTML, só admin vê Cancelar', () => {
    const l = [R({}), R({ id: 'b', numero: 2, valorCentavos: 5000, forma: 'dinheiro', situacao: 'cancelado', motivoCancelamento: 'Erro' })];
    const h = htmlCaixa({ recibos: l, dia: '2026-12-13', souAdmin: true });
    assert.match(h, /R\$ 150,00<\/b><span>recebido/); assert.ok(h.includes('Ana &lt;b&gt;')); assert.ok(!h.includes('Ana <b>'));
    assert.match(h, /data-cx-cancelar="a"/); assert.ok(!h.includes('data-cx-cancelar="b"')); assert.match(h, /CANCELADO/);
    assert.ok(!htmlCaixa({ recibos: l, dia: '2026-12-13' }).includes('data-cx-cancelar'));
    assert.ok(!htmlCaixa({ recibos: l, dia: '2026-12-13' }).includes('Por profissional'));
});
test('caixa: período de vários dias não mostra seletor de dia; erro e carregando', () => {
    assert.ok(!htmlCaixa({ modo: '7', de: '2026-12-07', ate: '2026-12-13' }).includes('id="cx-dia"'));
    assert.match(htmlCaixa({ erro: true }), /Não foi possível carregar o caixa/); assert.match(htmlCaixa({ carregando: true }), /Carregando/);
});
test('formulário do recibo: busca com "+ Cadastrar paciente", ou paciente fixo', () => {
    const h = htmlFormRecibo({ profissionais: [{ uid: 'm', nome: 'Dr. A' }] });
    assert.match(h, /id="cx-novo-pac"/); assert.match(h, /Não escreva diagnóstico/); assert.match(h, /Dr\. A/);
    const f = htmlFormRecibo({ inicial: { pacienteId: 'p1', pacienteNome: 'Bia' } });
    assert.ok(!f.includes('cx-busca')); assert.match(f, /value="p1"/);
});
test('recibo impresso: extenso, CPF, cancelado, sem contato do paciente', () => {
    const h = htmlReciboImpressao({ clinica: { nome: 'Clínica X', cnpj: '00.000.000/0001-00' }, recibo: R({ pagadorNome: 'Pai', pagadorCpf: '12345678901' }) });
    assert.match(h, /cento e cinquenta reais/); assert.match(h, /123\.456\.789-01/); assert.match(h, /Nº 000001/); assert.match(h, /não substitui nota fiscal/);
    assert.match(htmlReciboImpressao({ recibo: R({ situacao: 'cancelado' }) }), /RECIBO CANCELADO/);
});
test('caixa impresso: riscado se cancelado e fora do total', () => {
    const h = htmlCaixaImpressao({ clinicaNome: 'X', rotuloPeriodo: '13/12/2026', recibos: [R({}), R({ id: 'b', numero: 2, situacao: 'cancelado' })] });
    assert.match(h, /1 recibo · total R\$ 150,00/); assert.match(h, /line-through/); assert.match(h, /Cancelados \(fora do total\): 1/);
});

test('despesas: só o administrador vê; resultado, vazio, cancelada, escapa HTML', () => {
    const dp = { id: 'd1', dia: '2026-12-10', valorCentavos: 4000, categoria: 'materiais', descricao: 'Luvas <i>', situacao: 'lancada' };
    const adm = htmlCaixa({ recibos: [R({})], despesas: [dp, { ...dp, id: 'd2', situacao: 'cancelada', motivoCancelamento: 'Duplicada' }], dia: '2026-12-13', souAdmin: true });
    assert.match(adm, /R\$ 40,00<\/b><span>despesas/); assert.match(adm, /R\$ 110,00<\/b><span>resultado/); assert.ok(adm.includes('Luvas &lt;i&gt;')); assert.match(adm, /CANCELADA/); assert.match(adm, /data-dp-cancelar="d1"/); assert.ok(!adm.includes('data-dp-cancelar="d2"'));
    const aten = htmlCaixa({ recibos: [R({})], despesas: [dp], dia: '2026-12-13', souAdmin: false });
    assert.ok(!aten.includes('Despesas') && !aten.includes('dp-novo') && !aten.includes('resultado'));
    assert.match(htmlCaixa({ recibos: [], despesas: [], souAdmin: true }), /Nenhuma despesa neste período/);
    assert.match(htmlFormDespesa({ hoje: '2026-12-13' }), /id="dp-valor"/);
});

test('recibo mostra o logo da clínica (código ou link https); SVG com script não entra', async () => {
    const { montarLogoTexto, svgParaDataUri } = await import('../utils/logoVetor.js');
    const uri = svgParaDataUri(montarLogoTexto({ texto: 'Clínica X', forma: 'cruz' }));
    assert.ok(htmlReciboImpressao({ clinica: { nome: 'X', config: { logo: uri } }, recibo: R({}) }).includes(`<img class="logo" src="${uri}"`));
    assert.ok(htmlReciboImpressao({ clinica: { nome: 'X', config: { logo: 'https://x.test/a.png' } }, recibo: R({}) }).includes('<img class="logo" src="https://x.test/a.png"'));
    assert.ok(htmlCaixaImpressao({ clinicaNome: 'X', logo: 'https://x.test/a.png', recibos: [] }).includes('class="logo"'));
    assert.ok(!htmlCaixaImpressao({ clinicaNome: 'X', logo: 'http://x.test/a.png', recibos: [] }).includes('class="logo"'));
    assert.ok(!htmlReciboImpressao({ clinica: { nome: 'X', config: { logo: 'data:image/svg+xml;utf8,%3Csvg%20onload%3D%22x%22%3E%3C/svg%3E' } }, recibo: R({}) }).includes('class="logo"'));
    assert.ok(!htmlReciboImpressao({ clinica: { nome: 'X' }, recibo: R({}) }).includes('class="logo"'));
});
