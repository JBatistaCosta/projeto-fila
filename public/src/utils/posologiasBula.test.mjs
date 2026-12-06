import test from 'node:test';
import assert from 'node:assert/strict';
import { idItem, mesclarBula, editarComando, decidirItem, validarMeta, itensPlanos, contagem, exportarMarkdown } from './posologiasBula.js';
import { extrairPosologiasDeSecoes } from './posologiaBula.js';

const bula = { id: 'b1', name: 'Exemplol', source: 'bulasmed', audience: 'profissional', bula_date: '2025-01-01' };
const secoes = [{ title: '8. POSOLOGIA E MODO DE USAR', text: 'Adultos: 1 comprimido por via oral de 8 em 8 horas por 5 dias.\nAbaixo de 20 kg: 5 mL por via oral de 8 em 8 horas por 5 dias.' }];

test('candidatos novos entram "a conferir", com id estável', () => {
    const d = mesclarBula(null, bula, extrairPosologiasDeSecoes(secoes));
    assert.equal(d.itens.length, 2);
    assert.ok(d.itens.every((i) => i.status === 'a_conferir' && i.id.startsWith('b1_')));
    assert.equal(d.itens[0].id, idItem('b1', d.itens[0].trecho));
    assert.deepEqual(d.itens[1].faixa, { type: 'cmp', aspect: 'peso', op: '<', value: 20 });
});
test('ler de novo mantém a decisão e o comando editado; "a conferir" que sumiu sai, decidido que sumiu fica', () => {
    const d1 = mesclarBula(null, bula, extrairPosologiasDeSecoes(secoes));
    d1.itens[0] = decidirItem(editarComando(d1.itens[0], '2cp vo 12/12h 5dias'), 'aprovada', { revisor: 'João', data: '2026-12-05' }, 'ok');
    d1.itens[1] = decidirItem(d1.itens[1], 'descartada', { revisor: 'João', data: '2026-12-05' });
    const d2 = mesclarBula(d1, bula, extrairPosologiasDeSecoes(secoes));
    assert.equal(d2.itens[0].status, 'aprovada');
    assert.equal(d2.itens[0].comando, '2cp vo 12/12h 5dias');
    assert.equal(d2.itens[1].status, 'descartada');
    const d3 = mesclarBula(d2, bula, []);
    assert.equal(d3.itens.length, 2);
    assert.ok(d3.itens.every((i) => i.sumiu));
    const d4 = mesclarBula(mesclarBula(null, bula, extrairPosologiasDeSecoes(secoes)), bula, []);
    assert.equal(d4.itens.length, 0);
});
test('editar o comando volta a "a conferir" e apaga a revisão', () => {
    const it = decidirItem({ id: 'x', comando: 'a', status: 'a_conferir' }, 'aprovada', { revisor: 'Ana', data: '2026-12-05' });
    assert.equal(editarComando(it, 'a').status, 'aprovada');
    const e = editarComando(it, 'b');
    assert.deepEqual([e.status, e.revisor, e.data], ['a_conferir', '', '']);
});
test('revisão exige nome e data; situação inválida dá erro', () => {
    assert.match(validarMeta({ revisor: '', data: '2026-12-05' }), /revisor/);
    assert.match(validarMeta({ revisor: 'Ana', data: '5/12' }), /data/);
    assert.equal(validarMeta({ revisor: 'Ana', data: '2026-12-05' }), '');
    assert.throws(() => decidirItem({}, 'qualquer', {}));
});
test('lista plana ordenada e contagem', () => {
    const docs = { b1: mesclarBula(null, bula, extrairPosologiasDeSecoes(secoes)), b2: mesclarBula(null, { id: 'b2', name: 'Alfa' }, extrairPosologiasDeSecoes(secoes)) };
    const l = itensPlanos(docs);
    assert.equal(l[0].nome, 'Alfa');
    assert.deepEqual(contagem(l), { a_conferir: 4, aprovada: 0, descartada: 0 });
});

test('exportação: Markdown com trecho, comando, frase, situação e revisão', () => {
    const d = mesclarBula(null, bula, extrairPosologiasDeSecoes(secoes));
    d.itens[0] = decidirItem(editarComando(d.itens[0], '2cp vo 12/12h 5dias'), 'aprovada', { revisor: 'João', data: '2026-12-05' }, 'ok');
    const md = exportarMarkdown(itensPlanos({ b1: d }), { filtro: 'busca "exem"', geradoEm: '05/12/2026' }, (c) => `FRASE(${c})`);
    assert.match(md, /^# Posologias das bulas/);
    assert.match(md, /2 posologia\(s\) · filtro: busca "exem"/);
    assert.match(md, /## Exemplol/);
    assert.match(md, /### Adultos — aprovada/);
    assert.match(md, /Comando da barra: `2cp vo 12\/12h 5dias` \(leitor propôs: `1 comprimido vo 8\/8h 5dias`\)/);
    assert.match(md, /Frase gerada: FRASE\(2cp vo 12\/12h 5dias\)/);
    assert.match(md, /Aprovada por João, 2026-12-05 · ok/);
    assert.match(md, /### abaixo de 20 kg — a conferir/);
});

test('sugestão da IA: guardada no item, mantida na releitura e exportada', async () => {
    const { aplicarIA, mesclarBula, exportarMarkdown, itensPlanos } = await import('./posologiasBula.js');
    const ach = [{ secao: 's', tipo: 'posologia', label: 'Geral', trecho: 'Tomar 1 comprimido de 8 em 8 horas.', comando: '1cp 8/8h', frase: 'f', completo: false, avisos: [] }];
    const doc = mesclarBula(null, { id: 'b', name: 'N' }, ach);
    doc.itens[0] = aplicarIA(doc.itens[0], [{ rotulo: 'adultos', comando: '1cp vo 8/8h', frase: 'Tomar…', avisos: ['x'] }], { modelo: 'm' });
    const de = mesclarBula(doc, { id: 'b', name: 'N' }, ach);
    assert.equal(de.itens[0].ia.sugestoes[0].comando, '1cp vo 8/8h');
    const md = exportarMarkdown(itensPlanos({ b: de }), {});
    assert.match(md, /Sugestão da IA \(adultos\): `1cp vo 8\/8h`/);
});
