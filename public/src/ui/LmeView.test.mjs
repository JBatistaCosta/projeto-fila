import test from 'node:test';
import assert from 'node:assert/strict';
import { LmeView, CAIXAS, MARCAS } from './LmeView.js';
import { montarLme } from '../utils/lme.js';

const lme = montarLme({
    estabelecimento: { cnes: '1234567', nome: 'Clínica <x>' }, paciente: { nome: 'Maria <b>', mae: 'Ana', peso: '70', altura: '165' },
    medicamentos: [{ nome: 'Adalimumabe 40 mg', qtdes: ['2', '2', '2', '2', '2', '2'] }], cid: 'M05.8', anamnese: 'Linha 1\nLinha 2',
    tratamentoPrevio: { resposta: 'SIM', relato: 'MTX' }, incapaz: { resposta: 'NAO' },
    medico: { nome: 'Dr. X', cns: '898001234567890', data: '26/11/2026' }, preenchidoPor: { tipo: 'Médico solicitante' }, extras: { raca: 'Parda', documentoTipo: 'CNS', documentoNumero: '898001234567890' },
});

test('LME: fundo oficial por padrão e opção sem fundo', () => {
    assert.match(LmeView.getPrintHTML(lme), /<img src="[^"]*\/img\/lme-6m\.png"/);
    assert.doesNotMatch(LmeView.getPrintHTML(lme, { fundo: false }), /<img/);
});

test('LME: dados escapados e campos principais presentes', () => {
    const h = LmeView.getPrintHTML(lme);
    assert.ok(h.includes('Maria &lt;b&gt;') && !h.includes('Maria <b>'));
    assert.ok(h.includes('Clínica &lt;x&gt;'));
    for (const t of ['Adalimumabe 40 mg', 'M05.8', '1234567', 'MTX', '26/11/2026', 'Dr. X']) assert.ok(h.includes(t), t);
    assert.ok((h.match(/>X</g) || []).length >= 5);   // tratamento prévio SIM, atestado NÃO, preenchido por, raça, documento
    assert.equal((h.match(/>2</g) || []).length, 6);  // 6 quantidades
});

test('LME: caixas dentro da página A4 (pontos) e marcas cobrem as opções do formulário', () => {
    for (const c of Object.values(CAIXAS)) assert.ok(c[0] >= 0 && c[2] <= 595.4 && c[1] >= 0 && c[3] <= 841.92 && c[0] < c[2] && c[1] < c[3]);
    for (const k of ['Paciente', 'Mãe do paciente', 'Responsável', 'Médico solicitante', 'Outro', 'Branca', 'Preta', 'Parda', 'Amarela', 'Indígena', 'Sem informação', 'CPF', 'CNS']) assert.ok(MARCAS[k], k);
});

test('carimbo do médico no campo 17 só quando ligado', async () => {
    const { montarLme } = await import('../utils/lme.js');
    const base = { medico: { nome: 'Dra. Ana', cns: '123456789012345', data: '26/11/2026', conselho: 'CRM 1234 SP' } };
    const com = LmeView.getPrintHTML(montarLme({ ...base, medico: { ...base.medico, carimbo: true } }), { fundo: false });
    assert.ok(com.includes('Médico - CRM 1234 SP') && com.includes('CNS 123456789012345'));
    const sem = LmeView.getPrintHTML(montarLme(base), { fundo: false });
    assert.ok(!sem.includes('Médico - CRM'));
});
