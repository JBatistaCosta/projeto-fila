import test from 'node:test';
import assert from 'node:assert/strict';
import { candidatoCmed, forcasDoCmed, mgSimples, linhaDoPerfil } from './apresentacaoCmed.js';

const P = (forma, conc, via = 'oral') => ({ forma, conc, via, presentation: `${conc} ${forma}` });

test('mgSimples só aceita mg isolado', () => {
    assert.equal(mgSimples('500mg'), 500);
    assert.equal(mgSimples('0.625mg'), 0.625);
    assert.equal(mgSimples('500mg + 5mg'), null);
    assert.equal(mgSimples('5mg/mL'), null);
    assert.equal(mgSimples('3000UI'), null);
});
test('forma e concentração únicas: candidato com conversão possível', () => {
    const c = candidatoCmed([P('Comprimido', '25mg'), P('Comprimido', '25mg')]);
    assert.equal(c.unico, true);
    assert.deepEqual(forcasDoCmed(c), { unidade: 'comprimido', mgs: [25] });
    assert.match(c.resumo, /via oral/);
});
test('várias concentrações: só lista, não converte', () => {
    const c = candidatoCmed([P('Comprimido', '250mg'), P('Comprimido', '500mg')]);
    assert.deepEqual(c.concentracoes, ['250mg', '500mg']);
    assert.equal(c.unico, false);
    assert.equal(forcasDoCmed(c), null);
    assert.match(c.resumo, /250mg ou 500mg/);
});
test('formas diferentes ou sem perfil: não decide', () => {
    assert.equal(candidatoCmed([P('Comprimido', '10mg'), P('Solução', '10mg/mL')]), null);
    assert.equal(candidatoCmed([]), null);
    assert.equal(candidatoCmed([P('', '10mg')]), null);
});
test('bula cita outros mg: descarta a concentração do CMED, mantém a forma', () => {
    const c = candidatoCmed([P('Comprimido', '25mg')], { mgsBula: [6.25, 12.5] });
    assert.equal(c.forma, 'Comprimido');
    assert.deepEqual(c.concentracoes, []);
    assert.equal(forcasDoCmed(c), null);
});
test('bula cita o mesmo mg: mantém', () => {
    assert.equal(candidatoCmed([P('Cápsula', '100mg')], { mgsBula: [100] }).unico, true);
});
test('associação (dois mg) nunca converte', () => {
    const c = candidatoCmed([P('Comprimido', '500mg + 2.5mg')]);
    assert.equal(c.unico, true);
    assert.equal(forcasDoCmed(c), null);
});
test('via: duas diferentes = vazia; injetável sem via fica vazia', () => {
    assert.equal(candidatoCmed([P('Pomada', '1mg/g', 'cutânea'), P('Pomada', '1mg/g', 'vaginal')]).via, '');
    assert.equal(candidatoCmed([P('Solução', '20mg/mL', '')]).via, '');
    assert.equal(candidatoCmed([P('Creme', '1mg/g', 'cutânea')]).via, 'tópica');
});
test('linhaDoPerfil usa cmed.parsed e cai nos campos soltos', () => {
    assert.deepEqual(linhaDoPerfil({ parsed: { form_base: 'Creme', implicit_route: 'cutânea' }, concentration: '1mg/g', presentation: 'x' }), { forma: 'Creme', conc: '1mg/g', via: 'cutânea', presentation: 'x' });
    assert.equal(linhaDoPerfil({ form: 'Cápsula' }).forma, 'Cápsula');
});

import { extrairPosologiasDeSecoes, rastrearApresentacao } from './posologiaBula.js';
const BULA = [{ title: '6. COMO DEVO USAR ESTE MEDICAMENTO?', text: 'A dose recomendada é de 50 mg por via oral, 1 vez ao dia.' }];
test('CMED com concentração única completa o que a bula não diz (mg → comprimidos)', () => {
    const cmed = candidatoCmed([P('Comprimido', '25mg')]);
    const com = extrairPosologiasDeSecoes(BULA, { nome: 'Teste', cmed });
    const sem = extrairPosologiasDeSecoes(BULA, { nome: 'Teste' });
    assert.ok(com.length === 1 && sem.length === 1);
    assert.match(com[0].comando, /2 comprimidos/);
    assert.doesNotMatch(sem[0].comando, /comprimidos/);
});
test('CMED com várias concentrações não converte', () => {
    const cmed = candidatoCmed([P('Comprimido', '25mg'), P('Comprimido', '50mg')]);
    assert.doesNotMatch(extrairPosologiasDeSecoes(BULA, { nome: 'Teste', cmed })[0].comando, /comprimidos/);
});
test('rastreio mostra o candidato do CMED', () => {
    const r = rastrearApresentacao('Teste', BULA, candidatoCmed([P('Comprimido', '25mg')]));
    assert.match(r.resumo, /CMED: comprimido · 25mg/);
    assert.equal(r.cmed.concentracoes[0], '25mg');
    assert.equal(rastrearApresentacao('Teste', BULA).cmed, null);
});
