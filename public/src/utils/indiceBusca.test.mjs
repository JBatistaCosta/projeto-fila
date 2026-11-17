import test from 'node:test';
import assert from 'node:assert/strict';
import { chavesIndice, chavesConsulta } from './indiceBusca.js';

test('chavesIndice: prefixos e som do nome e da mãe, janelas de dígitos e nascimento', () => {
    const k = chavesIndice({ name: 'João Batista', nomeMae: 'Maria', cpf: '529.982.247-25', birthdate: '1990-01-02' });
    for (const x of ['p:joa', 'p:bat', 'p:mar', 'b:1990-01-02', 'd:529982', 'd:822472', 'd:224725']) assert.ok(k.includes(x), x);
    assert.ok(k.some((x) => x.startsWith('n:')));
});

test('chavesConsulta acha o paciente indexado, inclusive pelo som e pela data', () => {
    const p = { name: 'Jhonatan Souza', cpf: '52998224725', birthdate: '1990-01-02' };
    const idx = new Set(chavesIndice(p));
    const bate = (termo, nasc) => chavesConsulta(termo, nasc).some((k) => idx.has(k));
    assert.ok(bate('Jhon'));
    assert.ok(bate('Jonathan'));       // mesmo som
    assert.ok(bate('souza'));
    assert.ok(bate('229.8'.replace('229.8', '982247')));
    assert.ok(bate('', '1990-01-02'));
    assert.ok(!bate('Pedro'));
    assert.deepEqual(chavesConsulta('ab'), []);
});
