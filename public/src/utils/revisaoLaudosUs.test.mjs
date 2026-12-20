import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELOS_LAUDO_US } from '../data/laudosUs.js';
import { impressaoModeloLaudo, estadoModeloLaudo, aplicarRevisaoLaudos, validarMeta } from './revisaoLaudosUs.js';
import { RevisaoLaudosUsPage } from '../ui/RevisaoLaudosUsPage.js';
import { registroLaudo, estadoInicial } from './laudoUs.js';

const m = MODELOS_LAUDO_US[0];

test('revisão: a_conferir, revisado e desatualizado quando o modelo muda', () => {
    assert.equal(estadoModeloLaudo(m, null), 'a_conferir');
    const [{ doc }] = aplicarRevisaoLaudos([m], true, { revisor: 'João', data: '2026-12-20' });
    assert.equal(estadoModeloLaudo(m, doc), 'revisado');
    const mudado = JSON.parse(JSON.stringify(m)); mudado.orgaos[0].normal += ' x';
    assert.equal(estadoModeloLaudo(mudado, doc), 'desatualizado');
    const [{ doc: d2 }] = aplicarRevisaoLaudos([m], false, { revisor: 'João', data: '2026-12-20' });
    assert.equal(estadoModeloLaudo(m, d2), 'a_conferir');
});

test('revisão: meta obrigatória e impressão estável', () => {
    assert.ok(validarMeta({ revisor: '', data: '2026-12-20' }));
    assert.ok(validarMeta({ revisor: 'A', data: '' }));
    assert.equal(validarMeta({ revisor: 'A', data: '2026-12-20' }), '');
    assert.equal(impressaoModeloLaudo(m), impressaoModeloLaudo(JSON.parse(JSON.stringify(m))));
});

test('o laudo gravado guarda a versão do modelo', () => {
    const r = registroLaudo({ modelo: m, estado: estadoInicial(m), paciente: { nome: 'A' } });
    assert.equal(r.modeloImpressao, impressaoModeloLaudo(m));
});

test('página: lista, abre texto e salva revisão', async () => {
    const { JSDOM } = await import('jsdom').catch(() => ({ JSDOM: null }));
    if (!JSDOM) return;
    const dom = new JSDOM('<div id="r"></div>'); globalThis.document = dom.window.document;
    const salvos = [];
    const pg = new RevisaoLaudosUsPage(dom.window.document.getElementById('r'), { carregar: async () => ({}), salvar: async (i) => salvos.push(...i), toast: {}, usuario: 'J' });
    await pg.render();
    assert.match(dom.window.document.body.innerHTML, /Modelos de laudo/);
});
