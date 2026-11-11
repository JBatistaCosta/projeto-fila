import test from 'node:test';
import assert from 'node:assert/strict';
import { caminhoModelosAtestado, montarExportacaoAtestado, lerImportacaoAtestado, juntarCid, FORMATO_MODELOS_ATESTADO } from './modelosAtestado.js';

test('caminho fica no perfil do usuário', () => {
    assert.equal(caminhoModelosAtestado('u1'), 'user_profiles/u1/modelos_atestado');
});

test('exporta só os pessoais e lê de volta', () => {
    const arq = montarExportacaoAtestado([
        { name: 'Padrão 3 dias', title: 'ATESTADO MÉDICO', text: 'Atesto que...', html: '<p>Atesto que...</p>', scope: 'Pessoal', id: 'x' },
        { name: 'Global', text: 'x', scope: 'Sistema' },
    ], new Date('2026-11-11T12:00:00Z'));
    assert.equal(arq.formato, FORMATO_MODELOS_ATESTADO);
    assert.equal(arq.modelos.length, 1);
    assert.equal(arq.modelos[0].id, undefined);
    const lido = lerImportacaoAtestado(JSON.stringify(arq));
    assert.equal(lido.modelos.length, 1);
    assert.equal(lido.modelos[0].name, 'Padrão 3 dias');
    assert.equal(lido.modelos[0].html, '<p>Atesto que...</p>');
});

test('importação recusa arquivo errado e ignora modelos ruins', () => {
    assert.ok(lerImportacaoAtestado('não é json').erro);
    assert.ok(lerImportacaoAtestado('{"formato":"regexmed-modelos-receita","modelos":[]}').erro);
    assert.ok(lerImportacaoAtestado({ formato: FORMATO_MODELOS_ATESTADO, versao: 9, modelos: [] }).erro);
    const r = lerImportacaoAtestado({ formato: FORMATO_MODELOS_ATESTADO, versao: 1, modelos: [{ name: '', text: 'a' }, { name: 'Vazio' }, { name: 'Ok', text: 'a' }] });
    assert.equal(r.modelos.length, 1);
    assert.equal(r.avisos.length, 2);
});

test('juntarCid soma sem repetir', () => {
    assert.equal(juntarCid('', 'j03.9'), 'J03.9');
    assert.equal(juntarCid('J03.9', 'R50.9'), 'J03.9 / R50.9');
    assert.equal(juntarCid('J03.9 / R50.9', 'j03.9'), 'J03.9 / R50.9');
});
