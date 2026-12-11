import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlListaTipos, htmlFormulario } from './DocumentosView.js';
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
