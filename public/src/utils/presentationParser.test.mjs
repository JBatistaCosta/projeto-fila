// Rodar com: node --test public/src/utils/presentationParser.test.mjs
// Reconhecimento das formas farmacêuticas da CMED (frases reais do corpus) e paridade frontend × backend.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parsePresentation } from './presentationParser.js';
import * as dictFront from './cmedDictionaries.js';
import { humanizePresentation as h } from './presentationText.js';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../../../', import.meta.url));
const back = require(root + 'functions/cmedParser.js');
const dictBack = require(root + 'functions/cmedDictionaries.js');

const form = (raw) => parsePresentation(raw).form_base;
const receita = (raw) => h(raw, { packaging: false });

test('formas que antes não eram reconhecidas (abreviações reais da CMED)', () => {
    const casos = {
        '20 Mg/ml Shamp CT FR Plas Opc X 100 mL': 'Xampu',
        '20 Mg/ml Xamp CT FR Plas Opc X 100 mL': 'Xampu',
        '0,2 Mg/ml Shampoo CT FR Plas X 100 mL': 'Xampu',
        '80 Mg/g Esm Derm CT FR Vd Amb X 3 g': 'Esmalte',
        '68 mg Implante CT BL X 1 Aplic': 'Implante',
        '1,5 Mg/ml Colut CT FR Vd Trans Neb X 30 mL': 'Colutório',
        '300 mg Sup Ret CT Str X 5': 'Supositório',
        '(11 + 3,474) mg Anel Vag CT ENV AL': 'Anel',
        '600 mg Ovl Vag CT BL AL Plas Pvc/pvdc Trans X 1 + Aplic + 2 Dedeiras': 'Óvulo',
        '50 Mg/g Sab CT Saco Plas X 65 g': 'Sabonete',
        '3,0 mg Pas Dura CT Strip Pap/alx 12 (sabor Cereja)': 'Pastilha',
        '7000 UI Comp Rev CT BL AL Plas Trans X 30': 'Comprimido',
        '4 mg Fil Or CT ENV AL Plas Pet/pebd/eaa Opc X 4': 'Filme',
        '2 mg Goma CT BL AL Plas Trans X 30': 'Goma',
        '5% Empl CT ENV Pe/al X 10': 'Emplastro',
        '52 mg Diu CT Est Aplic Plas Petg Trans': 'Dispositivo intrauterino',
        '50 mcg + 140 mcg Stt CT 8 ENV X 1': 'Sistema transdérmico',
        '0,5 Mg/g Emul Ocu CT Cama Plas 30 Flac Plas Trans X 0,4 mL': 'Emulsão',
        '0.8mg/ml + 1 Mg/ml Elixir CT FR Vid Amb X 100 mL': 'Elixir',
        '1,0 Ml/ml Tint CT FR Plas Amb X 120 mL + Cop': 'Tintura',
        '0,1 G/g Loção Derm CT FR Plas Opc X 120 mL': 'Loção',
        '0,2 Mg/ml Loç CT FR Plas Opc X 100 mL': 'Loção',
        '0,5mg/g Creme Derm CT Bg AL X 25 g': 'Creme',
        '(20,0 + 0,64+ 2,5) Mg/g Cr Derm CT Bg AL X 10g': 'Creme',
        '100 Mg/g Geleia CT Bg AL X 50 g': 'Geleia',
        '10 Mg/g Gel Top CT Bg AL X 60 g': 'Gel',
    };
    for (const [raw, esperado] of Object.entries(casos)) assert.equal(form(raw), esperado, raw);
});

test('"Sol. Inj." com ponto de abreviação é reconhecido; decimais não são afetados', () => {
    assert.equal(form('100 Mg/ml Sol. Inj. Cx 1 Ser Vd Trans X 0,2 mL'), 'Solução');
    assert.equal(parsePresentation('100 Mg/ml Sol. Inj. Cx 1 Ser Vd Trans X 0,2 mL').implicit_route, 'injetável');
    assert.deepEqual(parsePresentation('0.8mg/ml Elixir CT FR Vd Amb X 100 mL').unit_volume, { value: 100, unit: 'mL' });
});

test('pó para suspensão: antes saía só "Pó"', () => {
    assert.equal(receita('20mg/ml Po SUS Or CT FR Vd Amb X 45 mL + Ser Dos'), 'Pó para suspensão oral, 45 mL');
    assert.equal(receita('250 Mg/5 Ml Po P/ Sus Or Ct Fr Vd Amb X 150 Ml'), 'Pó para suspensão oral, 150 mL');
    assert.equal(receita('1 g Po SUS Inj CT FA Vd Trans'), 'Pó para suspensão injetável');
});

test('receita: nome curto e informativo, via só quando acrescenta e concordando em gênero', () => {
    assert.equal(receita('20 Mg/ml Shamp CT FR Plas Opc X 100 mL'), 'Xampu, 100 mL');
    assert.equal(receita('80 Mg/g Esm Derm CT FR Vd Amb X 3 g'), 'Esmalte, 3 g');
    assert.equal(receita('68 mg Implante CT BL X 1 Aplic'), 'Implante');
    assert.equal(receita('300 mg Sup Ret CT Str X 5'), 'Supositório');                 // retal é implícito
    assert.equal(receita('0,5mg/g Creme Derm CT Bg AL X 25 g'), 'Creme, 25 g');          // cutâneo é o natural do creme
    assert.equal(receita('(11 + 3,474) mg Anel Vag CT ENV AL'), 'Anel vaginal');
    assert.equal(receita('0,5 Mg/g Emul Ocu CT Cama Plas 30 Flac Plas Trans X 0,4 mL'), 'Emulsão oftálmica, 0,4 mL');
    assert.equal(receita('3 Mg/g + 1 Mg/g Pom Oft CT Bg Al X 3,5 g'), 'Pomada oftálmica, 3,5 g');
    assert.equal(receita('10 Mg/g Gel Top CT Bg AL X 60 g'), 'Gel tópico, 60 g');         // masculino
    assert.equal(receita('1,5 Mg/ml Colut Spr CT FR Vd Inc Neb X 30 mL'), 'Colutório, 30 mL');   // "inalatória" não se aplica
    assert.equal(receita('1ml/ml Liq Inal Nas CT FR Vd Amb X 250ml'), 'Líquido nasal, 250 mL');
    assert.equal(receita('1,5 Mg/ml Spr Inal CT FR Vd Neb X 30 mL').includes('inalatório'), true);   // spray é masculino
});

test('receita: sem forma reconhecida não mostra abreviação crua; texto legível é mantido', () => {
    assert.equal(receita('1,25 mcg Cx FR Vd Amb X 5 mL (1a. Série SC)'), '');
    assert.equal(receita('0,75 mg CT BL AL Plas Trans X 2'), '');
    assert.equal(receita('400000 U Inj Cx 100 FA + 100 Dil'), 'Injetável');
    assert.equal(receita('Pomada Oftálmica, Bisnaga 3,5 g'), 'Pomada Oftálmica, Bisnaga 3,5 g');   // catálogo local, já legível
    assert.equal(h('1,25 mcg Cx FR Vd Amb X 5 mL'), '1,25 mcg Cx FR Vd Amb X 5 mL');                // modo completo: como veio
});

test('formas já reconhecidas continuam iguais (sem regressão)', () => {
    assert.equal(receita('10 mg Com Rev CT BL AL AL X 30'), 'Comprimido revestido');
    assert.equal(receita('20 mg Cap Dura CT BL AL Plas Trans X 30'), 'Cápsula dura');
    assert.equal(receita('0,5 Mg/ml Xpe CT FR Plas Amb X 60 mL + Ser Dos'), 'Xarope, 60 mL');
    assert.equal(receita('100 Mg/ml Sol Inj/dil Infus IV CT 10 FA Vd Trans X 2 mL'), 'Solução injetável, 2 mL');
});

test('corpus real: menos de 0,5% das apresentações ficam sem forma (eram 0,7%; 17% das formas distintas)', () => {
    const csv = fs.readFileSync(root + 'data/presentations_corpus.csv', 'utf8').split('\n').slice(1).filter(Boolean);
    const parse = (line) => { const out = []; let cur = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
    let total = 0, sem = 0;
    for (const line of csv) { const [n, t] = parse(line); const w = Number(n) || 1; total += w; if (!form(t)) sem += w; }
    assert.ok(total > 20000);
    assert.ok(sem / total < 0.005, `${sem}/${total} sem forma`);
});

test('paridade: dicionários e analisador do backend (functions/) iguais aos do frontend', () => {
    const nomes = ['FORM_BASE', 'FORM_MODIFIER', 'FORM_MODIFIER_COMPOUND', 'FORM_ROUTE_COMPOUND', 'FORM_MOD_COMPOUND', 'ROUTE_COARSE', 'ROUTE_SPECIFIC',
        'PACKAGING_OUTER', 'PACKAGING_PRIMARY', 'MATERIAL', 'MATERIAL_COMPOUND', 'CONTAINER_COLOR', 'ACCESSORIES', 'ACCESSORIES_COMPOUND', 'ROUTE_DEFAULTS_BY_FORM'];
    for (const n of nomes) assert.deepEqual(dictFront[n], dictBack[n], `dicionário ${n} diverge entre front e backend`);
    assert.deepEqual([...dictFront.IGNORE_TOKENS].sort(), [...dictBack.IGNORE_TOKENS].sort());
    assert.equal(dictFront.DICT_VERSION, dictBack.DICT_VERSION);
});

test('paridade: mesmo resultado nos dois analisadores para todo o corpus', () => {
    const csv = fs.readFileSync(root + 'data/presentations_corpus.csv', 'utf8').split('\n').slice(1).filter(Boolean);
    const parse = (line) => { const out = []; let cur = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
    const pick = (p) => JSON.stringify([p.form_base, p.form_modifiers, p.implicit_route, p.route_source, p.unit_volume, p.unit_quantity, p.accessories, p.packaging.primary, p.packaging.outer]);
    let n = 0;
    for (const line of csv) {
        const t = parse(line)[1];
        if (!t) continue;
        assert.equal(pick(parsePresentation(t)), pick(back.parsePresentation(t)), t);
        n++;
    }
    assert.ok(n > 10000);
});
