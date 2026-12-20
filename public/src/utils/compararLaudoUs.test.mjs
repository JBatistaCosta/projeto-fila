import test from 'node:test';
import assert from 'node:assert/strict';
import { acharModeloLaudo } from '../data/laudosUs.js';
import { estadoInicial, normalizarEstado, montarAchados, validarLaudo, registroLaudo, textoLesoes, temLesoes } from './laudoUs.js';
import { anterioresDoPaciente, compararLaudos, valoresDoLaudo, variacao } from './compararLaudoUs.js';

const tireoide = acharModeloLaudo('tireoide');

function laudo({ nome = 'Maria Souza', pid = 'p1', ms, vol = ['3', '1.5', '1.2'], les = [] }) {
    const e = estadoInicial(tireoide);
    e.orgaos.lobo_direito.medidas = { comp: vol[0], larg: vol[1], ap: vol[2] };
    if (les.length) { e.orgaos.lobo_direito.estado = 'alterado'; e.orgaos.lobo_direito.opcoes = ['nodulo']; e.orgaos.lobo_direito.lesoes = les; }
    return { id: `l${ms}`, modeloId: 'tireoide', pacienteId: pid, pacienteNome: nome, emitida_em_ms: ms, estado: normalizarEstado(tireoide, e) };
}

test('lesões: estruturas com opção de nódulo ganham o registro; texto e validação', () => {
    assert.equal(temLesoes(tireoide.orgaos.find((o) => o.id === 'lobo_direito')), true);
    assert.equal(temLesoes({ id: 'x', opcoes: [{ id: 'outra' }] }), false);
    assert.equal(temLesoes({ id: 'x', lesoes: true, opcoes: [] }), true);
    const e = estadoInicial(tireoide);
    const o = e.orgaos.lobo_direito; o.estado = 'alterado'; o.opcoes = ['nodulo'];
    o.lesoes = [{ local: 'terço médio', comp: '12', larg: '8,5', ap: '6', carac: 'hipoecoico' }, { local: '', comp: '', larg: '', ap: '', carac: '' }, { local: 'polo inferior', comp: '5', larg: '', ap: '', carac: '' }];
    const t = montarAchados(tireoide, e).find((a) => a.orgao === 'Lobo direito').texto;
    assert.match(t, /Lesões registradas: 1\) terço médio, 12 x 8,5 x 6 mm, hipoecoico; 3\) polo inferior, 5 mm\./);   // a numeração é a da lista
    assert.equal(textoLesoes([]), '');
    o.lesoes[0].comp = 'abc';
    assert.ok(validarLaudo(tireoide, { ...e, impressao: 'x' }).some((x) => /medidas das lesões precisam ser números/.test(x)));
    // normal: as lesões não aparecem no texto
    o.estado = 'normal'; o.lesoes[0].comp = '12';
    assert.doesNotMatch(montarAchados(tireoide, e).find((a) => a.orgao === 'Lobo direito').texto, /Lesões registradas/);
    // histórico guarda sem linhas em branco
    o.estado = 'alterado';
    const r = registroLaudo({ modelo: tireoide, estado: e, paciente: { name: 'Ana' }, agora: 1 });
    assert.equal(r.estado.orgaos.lobo_direito.lesoes.length, 2);
    // limite de 10 lesões
    o.lesoes = Array.from({ length: 15 }, (_, i) => ({ local: `L${i}`, comp: '', larg: '', ap: '', carac: '' }));
    assert.equal(normalizarEstado(tireoide, e).orgaos.lobo_direito.lesoes.length, 10);
});

test('anteriores: só o mesmo paciente (id ou nome sem acento) e o mesmo exame, do mais novo ao mais antigo', () => {
    const base = [laudo({ ms: 100 }), laudo({ ms: 300 }), laudo({ ms: 200, nome: 'MARIA  SOUZA', pid: '' }), laudo({ ms: 250, nome: 'Outra', pid: 'p2' }), { ...laudo({ ms: 400 }), modeloId: 'abdome-total' }];
    const r = anterioresDoPaciente(base, { modeloId: 'tireoide', pacienteId: 'p1', nome: 'Maria Souza' });
    assert.deepEqual(r.map((l) => l.emitida_em_ms), [300, 200, 100]);
    assert.deepEqual(anterioresDoPaciente(base, { modeloId: 'tireoide', nome: 'maria souza' }).map((l) => l.emitida_em_ms), [300, 200, 100]);
    assert.deepEqual(anterioresDoPaciente(base, { modeloId: 'tireoide', nome: '' }), []);
    assert.equal(anterioresDoPaciente(Array.from({ length: 9 }, (_, i) => laudo({ ms: i + 1 })), { modeloId: 'tireoide', pacienteId: 'p1' }).length, 4);
});

test('comparação: números, volume calculado e diferença (sem interpretar)', () => {
    assert.equal(variacao(12, 10, 'mL'), '+2 mL (+20%)');
    assert.equal(variacao(8, 10, 'mL'), '-2 mL (-20%)');
    assert.equal(variacao(10, 10), 'sem diferença');
    const antigo = laudo({ ms: Date.UTC(2026, 0, 10, 12), vol: ['3', '1.5', '1.2'] });
    const atual = laudo({ ms: 0, vol: ['4', '2', '1.5'] });
    const v = valoresDoLaudo(tireoide, atual.estado);
    assert.ok([...v.values()].some((x) => x.rotulo === 'Volume estimado' && x.unid === 'mL'));
    const c = compararLaudos(tireoide, atual.estado, [antigo]);
    assert.deepEqual(c.colunas, ['Atual', '10/01/2026']);
    const vol = c.medidas.find((m) => m.rotulo === 'Volume estimado');
    assert.deepEqual(vol.valores, ['5,7', '2,6']);          // 4×2×1,5×0,479 = 5,7; 3×1,5×1,2×0,479 = 2,6
    assert.match(vol.variacao, /^\+3,1 mL \(\+/);
    const comp = c.medidas.find((m) => m.rotulo === 'Comprimento');
    assert.equal(comp.variacao, '+1 cm (+33%)');
    // sem valor no exame atual, a linha não aparece
    assert.equal(compararLaudos(tireoide, estadoInicial(tireoide), [antigo]).medidas.length, 0);
});

test('comparação de lesões: ligadas pelo número, com diferença do maior eixo', () => {
    const antigo = laudo({ ms: Date.UTC(2026, 0, 10, 12), les: [{ local: 'terço médio', comp: '10', larg: '8', ap: '6', carac: '' }] });
    const atual = laudo({ ms: 0, les: [{ local: 'terço médio', comp: '12', larg: '8', ap: '6', carac: 'hipoecoico' }, { local: 'novo', comp: '4', larg: '', ap: '', carac: '' }] });
    const c = compararLaudos(tireoide, atual.estado, [antigo]);
    assert.equal(c.lesoes.length, 1);                       // a lesão 2 só existe agora: sem par para comparar
    assert.equal(c.lesoes[0].numero, 1);
    assert.equal(c.lesoes[0].variacao, 'maior eixo +2 mm (+20%)');
    assert.deepEqual(c.lesoes[0].itens, ['terço médio, 12 x 8 x 6 mm, hipoecoico', 'terço médio, 10 x 8 x 6 mm']);
    assert.doesNotMatch(JSON.stringify(c), /cresc|aument|reduz|melhor|piora/i);
});
