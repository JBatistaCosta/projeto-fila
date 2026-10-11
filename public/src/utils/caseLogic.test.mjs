// Rodar com: node --test public/src/utils/caseLogic.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    normalizeSet, unionSets, intersectSets, complementSet, differenceSets, xorSets, isEmptySet, setContains,
    conditionAspect, conditionToSet, validateCondition, describeCondition, describeSet,
    parseAllergies, hasAllergy, evalCondition, evaluateTree, coverageOfNode, analyzeTree, ASPECTS,
} from './caseLogic.js';

const I = (lo, hi, loC = true, hiC = true) => ({ lo, hi, loC, hiC });
const cmp = (aspect, op, value) => ({ type: 'cmp', aspect, op, value });
const between = (aspect, lo, hi, loClosed, hiClosed) => ({ type: 'between', aspect, lo, hi, loClosed, hiClosed });
const rx = (t) => ({ rx: t });

// ── álgebra de intervalos ──────────────────────────────────────────────────

test('normalizeSet funde sobreposições e toques com extremo fechado, mas não [1,2) com (2,3]', () => {
    assert.deepEqual(normalizeSet([I(1, 3), I(2, 5)]), [I(1, 5)]);
    assert.deepEqual(normalizeSet([I(1, 2, true, false), I(2, 3, true, true)]), [I(1, 3)]);
    assert.deepEqual(normalizeSet([I(1, 2, true, false), I(2, 3, false, true)]), [I(1, 2, true, false), I(2, 3, false, true)]);
    assert.deepEqual(normalizeSet([I(5, 5, false, true)]), []);          // vazio
    assert.deepEqual(normalizeSet([I(5, 5)]), [I(5, 5)]);                // ponto
});

test('união, interseção, complemento, diferença e XOU', () => {
    const a = [I(0, 10, true, false)], b = [I(5, 15)];
    assert.deepEqual(unionSets(a, b), [I(0, 15)]);
    assert.deepEqual(intersectSets(a, b), [I(5, 10, true, false)]);
    assert.deepEqual(complementSet([I(2, 4, true, false)]), [I(-Infinity, 2, false, false), I(4, Infinity, true, false)]);
    assert.deepEqual(differenceSets(a, b), [I(0, 5, true, false)]);
    assert.deepEqual(xorSets(a, b), [I(0, 5, true, false), I(10, 15, true, true)]);
    assert.deepEqual(complementSet(complementSet(a)), a);
    assert.equal(isEmptySet(intersectSets([I(0, 5, true, false)], [I(5, 9)])), true);   // [0,5) ∩ [5,9] = ∅
    assert.equal(isEmptySet(intersectSets([I(0, 5)], [I(5, 9)])), false);               // [0,5] ∩ [5,9] = {5}
    assert.equal(setContains([I(0, 5, true, false)], 5), false);
    assert.equal(setContains([I(0, 5, true, false)], 0), true);
});

// ── condições ──────────────────────────────────────────────────────────────

test('conditionToSet: comparadores, entre, E, OU, XOU, NÃO', () => {
    assert.deepEqual(conditionToSet(cmp('peso', '<', 10)), [I(-Infinity, 10, false, false)]);
    assert.deepEqual(conditionToSet(cmp('peso', '>=', 10)), [I(10, Infinity, true, false)]);
    assert.deepEqual(conditionToSet(cmp('peso', '=', 10)), [I(10, 10)]);
    assert.deepEqual(conditionToSet(between('idade', 12, 18, true, false)), [I(12, 18, true, false)]);
    assert.deepEqual(conditionToSet({ type: 'and', args: [cmp('idade', '>=', 12), cmp('idade', '<', 18)] }), [I(12, 18, true, false)]);
    assert.deepEqual(conditionToSet({ type: 'or', args: [cmp('idade', '<', 2), cmp('idade', '>=', 65)] }), [I(-Infinity, 2, false, false), I(65, Infinity, true, false)]);
    assert.deepEqual(conditionToSet({ type: 'not', arg: cmp('idade', '<', 12) }), [I(12, Infinity, true, false)]);
    // XOU de [0,10] e [5,15] = [0,5) ∪ (10,15]
    assert.deepEqual(conditionToSet({ type: 'xor', args: [between('peso', 0, 10), between('peso', 5, 15)] }), [I(0, 5, true, false), I(10, 15, false, true)]);
});

test('uma condição não mistura aspectos', () => {
    assert.equal(conditionAspect({ type: 'and', args: [cmp('idade', '<', 2), cmp('idade', '>', 1)] }), 'idade');
    assert.throws(() => conditionAspect({ type: 'and', args: [cmp('idade', '<', 2), cmp('peso', '>', 10)] }), /não pode misturar idade e peso/);
    assert.deepEqual(validateCondition({ type: 'or', args: [cmp('idade', '<', 2), cmp('peso', '>', 10)] }).length, 1);
});

test('validateCondition: valor vazio, "entre" invertido, substância vazia', () => {
    assert.deepEqual(validateCondition(cmp('peso', '<', 20)), []);
    assert.deepEqual(validateCondition(cmp('peso', '<', '')), ['Informe o valor da comparação.']);
    assert.deepEqual(validateCondition(cmp('peso', '??', 5)), ['Escolha um comparador.']);
    assert.deepEqual(validateCondition(between('peso', 20, 10)), ['No "entre", o primeiro valor não pode ser maior que o segundo.']);
    assert.deepEqual(validateCondition(between('peso', '', 10)), ['Informe os dois extremos do "entre".']);
    assert.deepEqual(validateCondition({ type: 'allergy', substance: '  ' }), ['Informe a substância da alergia.']);
});

test('describeCondition e describeSet em português', () => {
    assert.equal(describeCondition(cmp('peso', '<', 20)), 'peso < 20 kg');
    assert.equal(describeCondition(cmp('idade', '>=', 12)), 'idade ≥ 12 anos');
    assert.equal(describeCondition(between('peso', 10, 20, true, false)), 'peso entre 10 e 20 kg (exclusivo)');
    assert.equal(describeCondition({ type: 'allergy', substance: 'Penicilina' }), 'alérgico a Penicilina');
    assert.equal(describeCondition({ type: 'not', arg: { type: 'allergy', substance: 'dipirona' } }), 'NÃO (alérgico a dipirona)');
    assert.equal(describeCondition({ type: 'and', args: [cmp('idade', '>=', 12), cmp('idade', '<', 18)] }), 'idade ≥ 12 anos E idade < 18 anos');
    assert.equal(describeSet([I(20, 30, false, true)], 'peso'), 'entre 20 kg (exclusivo) e 30 kg');
    assert.equal(describeSet([I(-Infinity, 10, false, false)], 'peso'), 'abaixo de 10 kg');
    assert.equal(describeSet([I(65, Infinity, true, false)], 'idade'), 'a partir de 65 anos');
    assert.equal(describeSet([I(18, 18)], 'peso'), 'exatamente 18 kg');
});

// ── alergias ───────────────────────────────────────────────────────────────

test('parseAllergies: texto livre da triagem', () => {
    assert.deepEqual(parseAllergies('Dipirona, Penicilina'), { informed: true, list: ['dipirona', 'penicilina'] });
    assert.deepEqual(parseAllergies('Nega'), { informed: true, list: [] });
    assert.deepEqual(parseAllergies('NEGA ALERGIAS'), { informed: true, list: [] });
    assert.deepEqual(parseAllergies('Sem alergias'), { informed: true, list: [] });
    assert.deepEqual(parseAllergies('Dipirona e AAS; Látex'), { informed: true, list: ['dipirona', 'aas', 'latex'] });
    assert.deepEqual(parseAllergies(''), { informed: false, list: [] });
    assert.deepEqual(parseAllergies(undefined), { informed: false, list: [] });
});

test('hasAllergy: sem acento, caixa e plural', () => {
    const al = parseAllergies('Penicilinas, Dipirona');
    assert.equal(hasAllergy(al, 'penicilina'), true);
    assert.equal(hasAllergy(al, 'DIPIRONA'), true);
    assert.equal(hasAllergy(al, 'amoxicilina'), false);
    assert.equal(hasAllergy(parseAllergies('Nega'), 'dipirona'), false);
});

// ── avaliação ──────────────────────────────────────────────────────────────

test('evalCondition: dados ausentes dão null (Kleene)', () => {
    assert.equal(evalCondition(cmp('peso', '<', 20), { peso: 18 }), true);
    assert.equal(evalCondition(cmp('peso', '<', 20), { peso: 20 }), false);
    assert.equal(evalCondition(cmp('peso', '<', 20), {}), null);
    assert.equal(evalCondition({ type: 'and', args: [cmp('idade', '>=', 12), cmp('idade', '<', 18)] }, { idade: 15 }), true);
    assert.equal(evalCondition({ type: 'and', args: [cmp('peso', '>', 10), cmp('peso', '<', 5)] }, { peso: 7 }), false);
    assert.equal(evalCondition({ type: 'or', args: [cmp('peso', '>', 10), cmp('altura', '<', 5)] }, { peso: 20 }), true);
    assert.equal(evalCondition({ type: 'xor', args: [between('peso', 0, 10), between('peso', 5, 15)] }, { peso: 7 }), false);
    assert.equal(evalCondition({ type: 'xor', args: [between('peso', 0, 10), between('peso', 5, 15)] }, { peso: 3 }), true);
    assert.equal(evalCondition({ type: 'allergy', substance: 'dipirona' }, { alergias: { informed: false, list: [] } }), null);
    assert.equal(evalCondition({ type: 'not', arg: { type: 'allergy', substance: 'dipirona' } }, { alergias: parseAllergies('Nega') }), true);
});

const PESO_SET = {
    aspect: 'peso',
    cases: [
        { when: cmp('peso', '<', 10), then: rx('lactente') },
        { when: between('peso', 10, 20, true, false), then: rx('criança') },
        { when: cmp('peso', '>=', 20), then: rx('adulto') },
    ],
};

test('evaluateTree: escolhe o caso, com o motivo', () => {
    const r = evaluateTree(PESO_SET, { peso: 18 });
    assert.equal(r.ok, true);
    assert.equal(r.rx, 'criança');
    assert.equal(r.path[0].name, 'Caso 2');
    assert.equal(r.path[0].reason, 'peso 18 kg: Caso 2 (peso entre 10 e 20 kg (exclusivo))');
    assert.equal(evaluateTree(PESO_SET, { peso: 20 }).rx, 'adulto');
    assert.equal(evaluateTree(PESO_SET, { peso: 9.9 }).rx, 'lactente');
});

test('evaluateTree: falta de dado bloqueia e explica', () => {
    const r = evaluateTree(PESO_SET, {});
    assert.equal(r.ok, false);
    assert.equal(r.code, 'missing-data');
    assert.match(r.message, /Informe o peso/);
    assert.match(evaluateTree({ aspect: 'alergia', cases: [{ when: { type: 'allergy', substance: 'x' }, then: rx(1) }] }, { alergias: { informed: false, list: [] } }).message, /Informe as alergias/);
});

test('evaluateTree: sem caso aplicável e sem "caso contrário" bloqueia; com "caso contrário" usa', () => {
    const gap = { aspect: 'peso', cases: [{ when: cmp('peso', '<', 10), then: rx('a') }] };
    const r = evaluateTree(gap, { peso: 30 });
    assert.equal(r.ok, false);
    assert.equal(r.code, 'no-case');
    assert.match(r.message, /Nenhum caso se aplica a peso 30 kg/);
    const ok = evaluateTree({ ...gap, otherwise: rx('resto') }, { peso: 30 });
    assert.equal(ok.rx, 'resto');
    assert.equal(ok.path[0].name, 'Caso contrário');
});

test('evaluateTree: caso anterior indecidível por falta de dado não é pulado', () => {
    const node = { aspect: 'idade', cases: [
        { when: { type: 'and', args: [cmp('idade', '>', 1)] }, then: rx('a') },
    ] };
    assert.equal(evaluateTree(node, { idade: null }).code, 'missing-data');
});

test('evaluateTree: sobreposição usa o primeiro e avisa', () => {
    const node = { aspect: 'peso', cases: [{ when: cmp('peso', '<', 20), then: rx('A') }, { when: cmp('peso', '<', 30), then: rx('B') }] };
    const r = evaluateTree(node, { peso: 10 });
    assert.equal(r.rx, 'A');
    assert.deepEqual(r.overlaps, ['Caso 1 e Caso 2']);
});

test('árvore: exceção por alergia antes da idade', () => {
    const idade = { aspect: 'idade', cases: [{ when: cmp('idade', '<', 12), then: rx('criança') }, { when: cmp('idade', '>=', 12), then: rx('adulto') }] };
    const tree = { aspect: 'alergia', cases: [{ label: 'Exceção: alérgico', when: { type: 'allergy', substance: 'penicilina' }, then: rx('alternativa') }], otherwise: { node: idade } };
    const crianca = { idade: 5, alergias: parseAllergies('Nega') };
    assert.equal(evaluateTree(tree, crianca).rx, 'criança');
    assert.equal(evaluateTree(tree, { ...crianca, alergias: parseAllergies('Penicilina') }).rx, 'alternativa');
    const r = evaluateTree(tree, { idade: 30, alergias: parseAllergies('Nega') });
    assert.deepEqual(r.path.map(p => p.aspect), ['alergia', 'idade']);
    assert.equal(r.rx, 'adulto');
    assert.equal(evaluateTree(tree, { idade: 30 }).code, 'missing-data');       // alergias não informadas
});

// ── cobertura ──────────────────────────────────────────────────────────────

test('cobertura completa: sem lacunas nem sobreposições', () => {
    const c = coverageOfNode(PESO_SET);
    assert.deepEqual([c.gaps.length, c.overlaps.length, c.empty.length, c.shadowed.length], [0, 0, 0, 0]);
    assert.deepEqual(c.segments.map(s => s.kind), ['covered', 'covered', 'covered']);
    assert.equal(analyzeTree(PESO_SET).ok, true);
});

test('lacuna entre 20 (exclusivo) e 30', () => {
    const node = { aspect: 'peso', cases: [{ when: cmp('peso', '<=', 20), then: rx(1) }, { when: cmp('peso', '>=', 30), then: rx(2) }] };
    const c = coverageOfNode(node);
    assert.equal(c.gaps.length, 1);
    assert.equal(c.gaps[0].text, 'Falta cobrir peso entre 20 kg (exclusivo) e 30 kg (exclusivo).');
    assert.deepEqual(c.segments.map(s => s.kind), ['covered', 'gap', 'covered']);
    assert.equal(analyzeTree(node).ok, false);
    assert.match(analyzeTree(node).problems[0], /Falta cobrir peso entre 20 kg/);
});

test('lacuna de um ponto só: [0,10) e (10,20] deixam o 10 de fora', () => {
    const node = { aspect: 'peso', cases: [{ when: cmp('peso', '<', 10), then: rx(1) }, { when: { type: 'and', args: [cmp('peso', '>', 10), cmp('peso', '<=', 20)] }, then: rx(2) }, { when: cmp('peso', '>', 20), then: rx(3) }] };
    const c = coverageOfNode(node);
    assert.equal(c.gaps.length, 1);
    assert.equal(c.gaps[0].text, 'Falta cobrir peso exatamente 10 kg.');
});

test('lacunas nas pontas do domínio: sem nada abaixo de 12 anos', () => {
    const node = { aspect: 'idade', cases: [{ when: cmp('idade', '>=', 12), then: rx(1) }] };
    const c = coverageOfNode(node);
    assert.equal(c.gaps[0].text, 'Falta cobrir idade entre 0 anos e 12 anos (exclusivo).');
});

test('"caso contrário" cobre as lacunas', () => {
    const node = { aspect: 'peso', cases: [{ when: cmp('peso', '<', 10), then: rx(1) }], otherwise: rx(2) };
    const c = coverageOfNode(node);
    assert.equal(c.gaps.length, 0);
    assert.deepEqual(c.segments.map(s => s.kind), ['covered', 'otherwise']);
    assert.equal(analyzeTree(node).ok, true);
});

test('sobreposição entre 12 e 18 anos', () => {
    const node = { aspect: 'idade', cases: [{ when: cmp('idade', '<=', 18), then: rx(1) }, { when: cmp('idade', '>=', 12), then: rx(2) }] };
    const c = coverageOfNode(node);
    assert.equal(c.overlaps.length, 1);
    assert.equal(c.overlaps[0].text, 'Caso 1 e Caso 2 valem juntos entre 12 anos e 18 anos; vale o primeiro (Caso 1).');
    assert.deepEqual(c.segments.map(s => s.kind), ['covered', 'overlap', 'covered']);
    const t = analyzeTree(node);
    assert.equal(t.ok, true, 'sobreposição é aviso, não falha');
    assert.ok(t.warnings.some(w => w.includes('valem juntos')));
});

test('caso vazio e caso nunca usado', () => {
    const empty = { aspect: 'peso', cases: [{ when: { type: 'and', args: [cmp('peso', '<', 5), cmp('peso', '>', 10)] }, then: rx(1) }, { when: cmp('peso', '>=', 0), then: rx(2) }] };
    assert.deepEqual(coverageOfNode(empty).empty, [0]);
    const shadow = { aspect: 'peso', cases: [{ when: cmp('peso', '>=', 0), then: rx(1) }, { when: cmp('peso', '>', 50), then: rx(2) }] };
    const c = coverageOfNode(shadow);
    assert.deepEqual(c.shadowed, [1]);
    assert.match(c.messages[0], /Caso 2 nunca é usado/);
});

test('condições fora do domínio biológico não cobrem nada', () => {
    const node = { aspect: 'idade', cases: [{ when: cmp('idade', '>', 200), then: rx(1) }] };
    assert.match(coverageOfNode(node).messages[0], /nunca se aplica/);
});

test('XOU e NÃO entram na cobertura', () => {
    // XOU de (idade < 12) e (idade < 18) = [12, 18); NÃO disso = [0,12) ∪ [18,120] → completo com os dois casos
    const x = { type: 'xor', args: [cmp('idade', '<', 12), cmp('idade', '<', 18)] };
    const node = { aspect: 'idade', cases: [{ when: x, then: rx('adolescente') }, { when: { type: 'not', arg: x }, then: rx('outros') }] };
    const c = coverageOfNode(node);
    assert.deepEqual([c.gaps.length, c.overlaps.length], [0, 0]);
    assert.equal(evaluateTree(node, { idade: 15 }).rx, 'adolescente');
    assert.equal(evaluateTree(node, { idade: 18 }).rx, 'outros');
});

test('cobertura de alergia: tabela-verdade', () => {
    const peni = { type: 'allergy', substance: 'penicilina' };
    const dip = { type: 'allergy', substance: 'dipirona' };
    // só trata "alérgico a penicilina" e "alérgico a dipirona": falta quem tem as duas? não: OU cobre; falta quem não tem nenhuma
    const node = { aspect: 'alergia', cases: [{ when: peni, then: rx(1) }, { when: dip, then: rx(2) }] };
    const c = coverageOfNode(node);
    assert.equal(c.gaps.length, 1);
    assert.equal(c.gaps[0].text, 'Falta cobrir: não alérgico a penicilina e não alérgico a dipirona.');
    assert.equal(c.overlaps.length, 1);
    assert.match(c.overlaps[0].text, /alérgico a penicilina e alérgico a dipirona/);
    assert.ok(c.messages.some(m => m.includes('não estiverem informadas')));
    const full = coverageOfNode({ ...node, otherwise: rx(3) });
    assert.equal(full.gaps.length, 0);
    const exclusive = { aspect: 'alergia', cases: [{ when: peni, then: rx(1) }, { when: { type: 'not', arg: peni }, then: rx(2) }] };
    const e = coverageOfNode(exclusive);
    assert.deepEqual([e.gaps.length, e.overlaps.length], [0, 0]);
});

test('alergia: limite de substâncias no teste', () => {
    const cases = Array.from({ length: 9 }, (_, i) => ({ when: { type: 'allergy', substance: `s${i}` }, then: rx(i) }));
    const c = coverageOfNode({ aspect: 'alergia', cases });
    assert.equal(c.tooMany, true);
    assert.match(c.messages[0], /até 8/);
});

test('conjunto com condição de outro aspecto é erro', () => {
    const c = coverageOfNode({ aspect: 'peso', cases: [{ when: cmp('idade', '<', 12), then: rx(1) }] });
    assert.match(c.error, /fala de idade, mas este conjunto é de peso/);
    assert.equal(analyzeTree({ aspect: 'peso', cases: [{ when: cmp('idade', '<', 12), then: rx(1) }] }).ok, false);
});

test('analyzeTree percorre a árvore e acusa caso sem prescrição', () => {
    const idade = { aspect: 'idade', cases: [{ when: cmp('idade', '<', 12), then: rx('c') }], otherwise: rx('a') };
    const tree = { aspect: 'alergia', cases: [{ when: { type: 'allergy', substance: 'x' }, then: { node: idade } }, { when: { type: 'not', arg: { type: 'allergy', substance: 'x' } }, then: {} }] };
    const t = analyzeTree(tree);
    assert.equal(t.ok, false);
    assert.ok(t.problems.some(p => p.includes('Caso 2 está sem prescrição')));
    assert.deepEqual(t.reports.map(r => r.path), ['', 'Caso 1']);
    const good = { aspect: 'alergia', cases: [{ when: { type: 'allergy', substance: 'x' }, then: { node: idade } }], otherwise: rx('z') };
    assert.equal(analyzeTree(good).ok, true);
});

test('ASPECTS tem domínio para os numéricos', () => {
    for (const a of ['idade', 'peso', 'altura', 'sc']) assert.ok(ASPECTS[a].domain.lo < ASPECTS[a].domain.hi);
    assert.equal(ASPECTS.alergia.kind, 'boolean');
});
