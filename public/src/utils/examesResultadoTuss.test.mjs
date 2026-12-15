import test from 'node:test';
import assert from 'node:assert/strict';
import { TUSS_POR_EXAME, todosTussLab, tussDoExame, nomeTuss, buscarTussLab } from '../data/examesResultadoTuss.js';
import { EXAMES_RESULTADO, acharExame } from '../data/examesResultado.js';
import { normalizarItem } from './resultadosLab.js';
import { formVazio, adicionarItem, coletaDoForm, formDeColeta } from './resultadosForm.js';

test('TUSS: todo código ligado existe no catálogo e todo exame ligado existe em Resultados', () => {
    for (const [id, v] of Object.entries(TUSS_POR_EXAME)) {
        assert.ok(acharExame(id), `exame ${id}`);
        assert.ok(['proprio', 'pacote'].includes(v.t), id);
        for (const c of v.c) assert.ok(nomeTuss(c), `${id}: código ${c} fora do catálogo TUSS`);
    }
    assert.ok(todosTussLab().size > 1500);
});

test('TUSS: nomes dos principais conferem com o exame de Resultados', () => {
    const cond = { hb: /hemoglobina, dosagem/i, creatinina: /creatinina/i, tsh: /^tsh$/i, ferritina: /ferritina/i, hiv: /hiv/i, vdrl: /vdrl/i, tipagem: /grupo sangu/i, fan: /fator antin/i, tg: /triglic/i, hba1c: /glicada/i, eas: /urina rotina/i, tgo: /tgo/i, tgp: /tgp/i, pcr: /proteína c reativa/i };
    for (const [id, re] of Object.entries(cond)) assert.match(nomeTuss(tussDoExame(id).c[0]), re, id);
    // exame calculado ou sem equivalente não tem código
    for (const id of ['tfg', 'nao-hdl', 'pf', 'igg4', 'ige']) assert.equal(tussDoExame(id), null, id);
});

test('TUSS: busca em todo o catálogo, sem acento, por código, e sem repetir o que já é de Resultados', () => {
    assert.ok(buscarTussLab('urobilinogenio', 5).length >= 1);
    const porCodigo = buscarTussLab('40306852', 3, { semMapeados: false });
    assert.equal(porCodigo[0].codigo, '40306852');
    assert.equal(buscarTussLab('ferritina').some((x) => x.codigo === '40316270'), false);   // já tem exame próprio
    assert.ok(buscarTussLab('ferritina', 5, { semMapeados: false }).some((x) => x.codigo === '40316270'));
    assert.deepEqual(buscarTussLab('', 5), []);
});

test('exame livre escolhido no TUSS guarda o código e volta na edição', () => {
    const f = formVazio('2026-12-13');
    assert.ok(adicionarItem(f, { nome: nomeTuss('40303136'), tuss: '40303136' }));
    assert.equal(adicionarItem(f, { nome: nomeTuss('40303136'), tuss: '40303136' }), false);   // não duplica
    f.itens[0].valorTxt = 'negativo';
    const c = coletaDoForm(f);
    assert.equal(c.itens[0].tuss, '40303136');
    assert.equal(formDeColeta(c).itens[0].tuss, '40303136');
    assert.equal(normalizarItem({ nome: 'x', texto: 'y', tuss: 'abc' }).tuss, '');   // só 8 dígitos
});

test('só estes exames ficam sem código TUSS (calculados ou sem item equivalente no catálogo)', () => {
    const sem = EXAMES_RESULTADO.filter((e) => !TUSS_POR_EXAME[e.id]).map((e) => e.id).sort();
    assert.deepEqual(sem, ['folato', 'igg4', 'ige', 'nao-hdl', 'pf', 'proteinuria-24h', 'rac', 'tfg', 'tfg-afro', 'tfg-caucas'].sort());
});
