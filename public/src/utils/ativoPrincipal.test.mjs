// Rodar com: node --test public/src/utils/ativoPrincipal.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ativoPrincipal as a } from './ativoPrincipal.js';

const ativos = (n) => a(n).ativos;

test('o nome já é o ativo', () => {
    assert.deepEqual(ativos('Estradiol'), ['Estradiol']);
    assert.equal(a('Losartana').confianca, 'alta');
    assert.deepEqual(ativos('Ácido Acetilsalicílico'), ['Ácido Acetilsalicílico']);
});

test('sal na frente: "Sal de Base"', () => {
    assert.deepEqual(ativos('Cloridrato de Fluoxetina'), ['Fluoxetina']);
    assert.deepEqual(ativos('Besilato de Anlodipino'), ['Anlodipino']);
    assert.deepEqual(ativos('Sulfato de Vimblastina'), ['Vimblastina']);
    assert.deepEqual(ativos('Valerato de Estradiol'), ['Estradiol']);
    assert.deepEqual(ativos('Benzoato de Rizatriptana'), ['Rizatriptana']);
    assert.deepEqual(ativos('Cloridrato de Ciprofloxacino Monoidratado'), ['Ciprofloxacino']);
});

test('base de contra-íon: o contra-íon sai', () => {
    assert.deepEqual(ativos('Alendronato de Sódio'), ['Alendronato']);
    assert.deepEqual(ativos('Montelucaste de Sódio'), ['Montelucaste']);
});

test('adjetivo de sal no fim e hidratação', () => {
    assert.deepEqual(ativos('Losartana Potássica'), ['Losartana']);
    assert.deepEqual(ativos('Cefazolina Sódica'), ['Cefazolina']);
    assert.deepEqual(ativos('Clorpromazina Cloridrato'), ['Clorpromazina']);
    assert.deepEqual(ativos('Amoxicilina Tri-hidratada'), ['Amoxicilina']);
});

test('eletrólitos: o composto inteiro é o ativo', () => {
    assert.deepEqual(ativos('Cloreto de Sódio'), ['Cloreto de Sódio']);
    assert.deepEqual(ativos('Bicarbonato de Sódio'), ['Bicarbonato de Sódio']);
    assert.deepEqual(ativos('Sulfato de Magnésio'), ['Sulfato de Magnésio']);
});

test('associações: um ativo por parte', () => {
    assert.deepEqual(ativos('Cloridrato de Metformina – Glibenclamida'), ['Metformina', 'Glibenclamida']);
    assert.deepEqual(ativos('Levonorgestrel – Etinilestradiol'), ['Levonorgestrel', 'Etinilestradiol']);
});

test('biológicos e extratos ficam sem ativo simples', () => {
    assert.equal(a('Vacina Influenza').confianca, 'sem_ativo');
    assert.equal(a('Extrato de Cassia').confianca, 'sem_ativo');
    assert.deepEqual(ativos('Polissacarídeo de Pneumococo'), []);
});

test('sem "de" ou nomes longos vão para revisão', () => {
    assert.equal(a('Sulfato Ferroso').confianca, 'revisar');
    assert.equal(a('Heparina de Baixo Peso Molecular').confianca, 'revisar');
});

test('conhecidos (DCB) elevam a confiança', () => {
    const c = new Set(['fluoxetina']);
    assert.equal(a('Cloridrato de Fluoxetina', { conhecidos: c }).confianca, 'alta');
    assert.equal(a('Cloridrato de Zzzzina', { conhecidos: c }).confianca, 'media');
});
