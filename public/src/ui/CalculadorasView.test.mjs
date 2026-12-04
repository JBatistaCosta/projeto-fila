import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlListaCalculadoras, htmlCalculadora, htmlResultado, filtrarCalculadoras, estadoCalcInicial } from './CalculadorasView.js';
import { CALCULADORAS, calculadoraPorId } from '../data/calculadoras/index.js';
import { calcular } from '../utils/calculadoras.js';

test('busca por nome, finalidade ou especialidade, sem acento', () => {
    assert.deepEqual(filtrarCalculadoras('apendicite').map(c => c.id), ['alvarado']);
    assert.deepEqual(filtrarCalculadoras('PNEUMONIA').map(c => c.id), ['curb65']);
    assert.deepEqual(filtrarCalculadoras('nefrologia').map(c => c.id), ['ckdepi2021', 'gpa-2022', 'mpa-2022', 'repos-sodio', 'repos-agua-livre', 'repos-potassio', 'repos-magnesio']);
    assert.equal(filtrarCalculadoras("").length, 83);
    assert.deepEqual(filtrarCalculadoras('gota').map(c => c.id), ['gota']);
    assert.deepEqual(filtrarCalculadoras('behcet').map(c => c.id), ['behcet-icbd', 'behcet-isg']);
    assert.deepEqual(filtrarCalculadoras('lupus').map(c => c.id), ['les-2019', 'slicc-2012']);
    assert.deepEqual(filtrarCalculadoras('sepse').map(c => c.id), ['qsofa']);
    assert.equal(filtrarCalculadoras('xyz').length, 0);
});

test('filtra por especialidade e objetivo; agrupa com título de grupo; toda calculadora tem objetivo', () => {
    assert.ok(CALCULADORAS.every(c => c.tema), 'toda calculadora tem tema');
    assert.deepEqual(filtrarCalculadoras('', CALCULADORAS, { tema: 'dose' }).length, 18);
    assert.ok(filtrarCalculadoras('', CALCULADORAS, { esp: 'reumatologia' }).every(c => c.especialidades.includes('reumatologia')));
    assert.equal(filtrarCalculadoras('', CALCULADORAS, { esp: 'reumatologia', tema: 'dose' }).length, 0);
    const h = htmlListaCalculadoras({ agrupar: 'tema' });
    assert.match(h, /calc-grupo/);
    assert.match(h, /id="calc-esp"/);
    assert.match(htmlListaCalculadoras({ tema: 'dose', esp: 'reumatologia' }), /Nenhuma calculadora encontrada/);
});

test('lista mostra todas e avisa "a conferir"; sem resultado mostra mensagem', () => {
    const h = htmlListaCalculadoras({});
    assert.equal((h.match(/data-calc-abrir/g) || []).length, 10, 'primeira página: 10 por página');
    assert.match(h, /data-pag="calc:2"/);
    assert.equal((htmlListaCalculadoras({ pagina: 2 }).match(/data-calc-abrir/g) || []).length, 10);
    assert.equal((htmlListaCalculadoras({ pagina: 3 }).match(/data-calc-abrir/g) || []).length, 10);
    assert.equal((htmlListaCalculadoras({ pagina: 4 }).match(/data-calc-abrir/g) || []).length, 10);
    assert.match(h, /a conferir/);
    assert.match(htmlListaCalculadoras({ busca: 'xyz' }), /Nenhuma calculadora encontrada/);
});

test('tela da calculadora tem aviso, fontes, cuidados e campos; texto de usuário é escapado', () => {
    const c = calculadoraPorId('curb65');
    const e = estadoCalcInicial();
    e.nomePaciente = '<img src=x onerror=alert(1)>';
    const h = htmlCalculadora(c, e);
    assert.match(h, /Apoio à decisão clínica/);
    assert.match(h, /Abrir a fonte/);
    assert.match(h, /data-calc-campo="fr"/);
    assert.doesNotMatch(h, /<img src=x/);
    assert.match(h, /Para calcular, preencha: Frequência respiratória; Idade/);
});

test('campo vindo do cadastro é marcado; resultado completo mostra faixa e botão de copiar', () => {
    const c = calculadoraPorId('curb65');
    const e = estadoCalcInicial();
    e.valores = { fr: '32', idade: '70', confusao: true };
    e.doCadastro = ['idade'];
    const h = htmlCalculadora(c, e);
    assert.match(h, /do cadastro/);
    assert.match(h, /Risco alto/);
    assert.match(h, /id="calc-copiar"/);
    assert.match(htmlResultado(c, calcular(c, { fr: '999', idade: '70' })), /fora do esperado/);
});

test('gota: critério de entrada e critério suficiente escondem o total; pontos negativos e decimais aparecem formatados', async () => {
    const g = calculadoraPorId('gota');
    const semEntrada = htmlResultado(g, calcular(g, {}));
    assert.match(semEntrada, /Critério de entrada não atendido/);
    assert.doesNotMatch(semEntrada, /calc-valor/);
    const h = htmlResultado(g, calcular(g, { entrada: true, urato: 'menor4', sinovial: 'negativo', eritema: true }));
    assert.match(h, /<b>-4<\/b>/);
    const w = calculadoraPorId('wells-tep');
    assert.match(htmlResultado(w, calcular(w, { fc: true })), /1,5 <small>de 12,5/);
    const tela = htmlCalculadora(g, estadoCalcInicial());
    assert.doesNotMatch(tela, /Escolha…/, 'campo com padrão não pede escolha');
    assert.match(tela, /Notas|Cuidados/);
});

test('padrão de campos: sanitizarNumero deixa só o tipo esperado; interruptor Sim/Não com tom', async () => {
    const { sanitizarNumero } = await import('./padroesCampos.js');
    assert.equal(sanitizarNumero('DSADAS'), '');
    assert.equal(sanitizarNumero('4a5b'), '45');
    assert.equal(sanitizarNumero('1,5,3', { decimal: true }), '1,53');
    assert.equal(sanitizarNumero('12.5', { decimal: false }), '125');
    assert.equal(sanitizarNumero('-3-4', { negativo: true }), '-34');
    assert.equal(sanitizarNumero('-3', {}), '3');
    const html = htmlCalculadora(calculadoraPorId('centor-mcisaac'), estadoCalcInicial());
    assert.match(html, /class="sw"[^>]*data-tom="risco"/);
    assert.match(html, /data-num="int"/);
    assert.ok(!/inputmode="decimal"[^>]*data-calc-campo="idade"/.test(html));
});

test('campo de paciente: mostra o nome escolhido (sem texto de código) e some na página pública', () => {
    const calc = CALCULADORAS[0];
    const comPac = htmlCalculadora(calc, { ...estadoCalcInicial(), nomePaciente: 'Maria "Teste"' });
    assert.match(comPac, /id="calc-paciente"[^>]*value="Maria &quot;Teste&quot;"/);
    assert.match(htmlCalculadora(calc, estadoCalcInicial()), /id="calc-paciente"[^>]*value=""/);
    for (const c of CALCULADORAS) assert.ok(!/\$\{|esc\(/.test(htmlCalculadora(c, estadoCalcInicial())), `${c.id}: sobrou código no HTML`);
    assert.ok(!/calc-paciente/.test(htmlCalculadora(calc, estadoCalcInicial(), null, null, { semPaciente: true })));
});
