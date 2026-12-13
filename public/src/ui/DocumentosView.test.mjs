import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlListaTipos, htmlFormulario } from './DocumentosView.js';
import { htmlModelosIniciais, htmlLinhasModelos, htmlEditorModelo, htmlFormularioModelo } from './DocumentosView.js';
import { valoresPadrao } from '../utils/documentosPersonalizados.js';

test('a lista mostra os dois documentos com botão Novo', () => {
    const h = htmlListaTipos();
    assert.match(h, /data-doc-novo="curva-glicemica"/); assert.match(h, /data-doc-novo="curva-pressorica"/);
});

test('o formulário da glicemia mostra só os campos do modelo escolhido', () => {
    const dia = htmlFormulario('curva-glicemica', valoresPadrao('curva-glicemica'));
    assert.match(dia, /id="doc-dias"/); assert.doesNotMatch(dia, /id="doc-tempos"/);
    const tol = htmlFormulario('curva-glicemica', { ...valoresPadrao('curva-glicemica'), modelo: 'tolerancia' });
    assert.match(tol, /id="doc-tempos"/); assert.doesNotMatch(tol, /id="doc-dias"/);
});

test('escapa o nome do paciente e desabilita imprimir sem cadastro', () => {
    const h = htmlFormulario('curva-pressorica', valoresPadrao('curva-pressorica'), { paciente: '"><img src=x>', pronto: false });
    assert.doesNotMatch(h, /<img src=x>/); assert.match(h, /id="btn-doc-imprimir" disabled/);
});

test('modelos próprios: lista, editor e formulário', () => {
    assert.match(htmlLinhasModelos([]), /Você ainda não criou/);
    assert.match(htmlLinhasModelos([{ id: 'm1', nome: 'Decl <x>', titulo: 'DECLARAÇÃO', campos: [{}] }]), /data-modelo-usar="m1"/);
    assert.doesNotMatch(htmlLinhasModelos([{ id: 'm1', nome: '<img src=x>', campos: [] }]), /<img src=x>/);
    const ed = htmlEditorModelo({ id: null, modelo: { nome: '', titulo: '', campos: [{ rotulo: 'Turno', tipo: 'lista', opcoes: 'A, B' }], corpo: 'x' } }, ['Erro um']);
    assert.match(ed, /data-mod-opcoes/); assert.match(ed, /Erro um/); assert.match(ed, /data-mod-inserir="0"/);
    const f = htmlFormularioModelo({ nome: 'M', titulo: 'T', campos: [{ rotulo: 'Data', tipo: 'data' }, { rotulo: 'Turno', tipo: 'lista', opcoes: ['A', 'B'] }, { rotulo: 'Ok', tipo: 'sim' }], corpo: '{{data}}' }, {});
    assert.match(f, /type="date" id="doc-data"/); assert.match(f, /<option value="A"/); assert.match(f, /class="sw"/);
});

test('exemplos: botão adiciona, e some quando o nome já existe', () => {
    const l = [{ nome: 'A', titulo: 'T', campos: [] }, { nome: 'B <x>', titulo: 'T', campos: [{}] }];
    const h = htmlModelosIniciais(l, new Set(['A']));
    assert.match(h, /data-modelo-inicial="1"/); assert.match(h, /Já adicionado/); assert.doesNotMatch(h, /<x>/);
});
