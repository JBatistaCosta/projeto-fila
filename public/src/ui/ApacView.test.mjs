import test from 'node:test';
import assert from 'node:assert/strict';
import { ApacView } from './ApacView.js';
import { montarApac } from '../utils/apac.js';

const apac = montarApac({
    paciente: { nome: 'Maria <b>', cns: '898001234567890', sexo: 'F', nascimento: '1980-05-17' },
    procedimentos: { principal: { codigo: '0206010079', nome: 'TOMOGRAFIA', qtde: 1 }, secundarios: [] },
    solicitante: { nome: 'Dr. X', data: '2026-11-25', documento: 'CPF', numero: '52998224725' },
});

test('laudo APAC: fundo do formulário por padrão e opção sem fundo', () => {
    assert.match(ApacView.getPrintHTML(apac), /<img src="[^"]*\/img\/apac-fls1\.png"/);
    assert.doesNotMatch(ApacView.getPrintHTML(apac, { fundo: false }), /<img/);
});

test('laudo APAC: dados escapados, um dígito por caixinha e data em partes', () => {
    const h = ApacView.getPrintHTML(apac);
    assert.ok(h.includes('Maria &lt;b&gt;') && !h.includes('Maria <b>'));
    assert.ok((h.match(/>8</g) || []).length >= 1);
    assert.ok(h.includes('>17<') && h.includes('>05<') && h.includes('>1980<'));
});

test('laudo APAC: carimbo de identificação só quando pedido', () => {
    const com = montarApac({ ...{ paciente: { nome: 'M' } }, procedimentos: { principal: null, secundarios: [] }, solicitante: { nome: 'Dr. Fulano', conselho: 'CREMEC 999', carimbo: true } });
    const sem = montarApac({ paciente: { nome: 'M' }, procedimentos: { principal: null, secundarios: [] }, solicitante: { nome: 'Dr. Fulano', conselho: 'CREMEC 999' } });
    assert.ok(ApacView.getPrintHTML(com).includes('Médico') && ApacView.getPrintHTML(com).includes('CREMEC 999'));
    assert.ok(!ApacView.getPrintHTML(sem).includes('CREMEC 999'));
});
