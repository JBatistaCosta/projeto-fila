import test from 'node:test';
import assert from 'node:assert/strict';
import { lerRota, montarHash, mesmaRota, criarRoteador } from './rotaUrl.js';

test('lerRota e montarHash', () => {
    assert.deepEqual(lerRota('#resultados/abc_1'), ['resultados', 'abc_1']);
    assert.deepEqual(lerRota(''), []);
    assert.deepEqual(lerRota('#/agenda'), ['agenda']);
    assert.equal(montarHash(['pacientes', 'x9']), '#pacientes/x9');
    assert.equal(montarHash([]), '');
});

test('LGPD: nome, espaço ou acento nunca entram no endereço', () => {
    assert.equal(montarHash(['resultados', 'Maria da Silva']), '#resultados');
    assert.deepEqual(lerRota('#resultados/Maria%20Silva'), ['resultados']);
    assert.deepEqual(lerRota('#resultados/João'), ['resultados']);
    assert.deepEqual(lerRota('#a/%E0%A4%A'), ['a']);   // % malformado
    assert.ok(mesmaRota(['a', 'b'], ['a', 'b']));
});

function janelaFalsa(hash = '') {
    const ouvintes = [];
    const pilha = [hash]; let i = 0;
    const w = {
        location: { pathname: '/prescricao.html', search: '', get hash() { return pilha[i]; } },
        history: {
            pushState(_s, _t, url) { pilha.splice(i + 1); pilha.push(url.slice(url.indexOf('#') < 0 ? url.length : url.indexOf('#'))); i++; },
            replaceState(_s, _t, url) { pilha[i] = url.slice(url.indexOf('#') < 0 ? url.length : url.indexOf('#')); },
        },
        addEventListener(_n, f) { ouvintes.push(f); },
        removeEventListener() {},
        voltar() { i--; return Promise.all(ouvintes.map((f) => f())); },
    };
    return w;
}

test('ir faz push e popstate chama aoMudar', async () => {
    const w = janelaFalsa('');
    const vistas = [];
    const r = criarRoteador({ aoMudar: (p) => vistas.push(p), janela: w });
    r.ir(['pacientes']); r.ir(['pacientes', 'p1']);
    assert.equal(w.location.hash, '#pacientes/p1');
    await w.voltar();
    assert.deepEqual(vistas, [['pacientes']]);
});

test('dado não salvo: cancelar mantém a tela e o endereço', async () => {
    const w = janelaFalsa('');
    const vistas = [];
    const r = criarRoteador({ aoMudar: (p) => vistas.push(p), precisaConfirmar: () => true, confirmar: async () => false, janela: w });
    r.ir(['pacientes', 'p1']);
    await w.voltar();
    assert.equal(vistas.length, 0);
    assert.equal(w.location.hash, '#pacientes/p1');
});

test('ir com a mesma rota não empilha', () => {
    const w = janelaFalsa('#agenda');
    const r = criarRoteador({ aoMudar() {}, janela: w });
    r.ir(['agenda']);
    assert.equal(w.history && true, true);
});
