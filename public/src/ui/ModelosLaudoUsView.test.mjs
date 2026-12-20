import test from 'node:test';
import assert from 'node:assert/strict';
import { acharModeloLaudo } from '../data/laudosUs.js';
import { copiaPessoal, modeloVazioPessoal } from '../utils/modelosLaudoUs.js';
import { htmlLinhasModelosLaudo, htmlEditorModeloLaudo } from './ModelosLaudoUsView.js';

test('lista: vazia explica; com modelos tem Usar, Editar, Duplicar, Exportar e Excluir', () => {
    assert.match(htmlLinhasModelosLaudo([]), /não tem modelos próprios/);
    const c = { id: 'm1', ...copiaPessoal(acharModeloLaudo('tireoide')) };
    const h = htmlLinhasModelosLaudo([c]);
    for (const a of ['usar', 'editar', 'duplicar', 'exportar', 'excluir']) assert.match(h, new RegExp(`data-usm-${a}="m1"`));
    assert.match(htmlLinhasModelosLaudo([c], false), /data-usm-usar="m1" disabled/);
});

test('editor: campos por estrutura e opção, medidas mantidas, escapa texto e mostra erros', () => {
    const c = copiaPessoal(acharModeloLaudo('tireoide')); c.titulo = '"><img src=x>';
    const h = htmlEditorModeloLaudo({ id: 'm1', modelo: c }, ['<b>erro</b>']);
    assert.doesNotMatch(h, /<img src=x>/); assert.doesNotMatch(h, /<b>erro<\/b>/);
    assert.match(h, /data-ml-orgao="0:normal"/); assert.match(h, /data-ml-op="0:0:achado"/); assert.match(h, /data-ml-op-add="0"/);
    assert.match(h, /Medidas, cálculos e nódulos/); assert.match(h, /data-ml-med="0:0:rotulo"/); assert.match(h, /id="btn-ml-salvar"/);
    assert.match(htmlEditorModeloLaudo({ id: null, modelo: modeloVazioPessoal() }), /Novo modelo/);
});
