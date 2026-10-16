// Rodar com: node --test public/src/utils/medicalName.test.mjs
// Capitalização de nomes de medicamentos: preposições em minúsculas e siglas (XR, MR...) em maiúsculas.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { formatMedicalName as f } from './medicalName.js';
import { buildMedDisplay, medDisplayLines } from './medDisplay.js';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../../../', import.meta.url));
const back = require(root + 'functions/cmedTransform.js');
const backSpelling = require(root + 'functions/brandSpelling.js');

test('preposições e conectivos em minúsculas (exceto na 1ª palavra)', () => {
    assert.equal(f('Cloridrato De Trazodona'), 'Cloridrato de Trazodona');
    assert.equal(f('CLORIDRATO DE CICLOBENZAPRINA'), 'Cloridrato de Ciclobenzaprina');
    assert.equal(f('Hemifumarato De Quetiapina'), 'Hemifumarato de Quetiapina');
    assert.equal(f('Sulfato De Salbutamol Com Brometo Do Ipratrópio'), 'Sulfato de Salbutamol com Brometo do Ipratrópio');
    assert.equal(f('Pó Para Suspensão Oral'), 'Pó para Suspensão oral');
    assert.equal(f('Dipirona Ou Paracetamol'), 'Dipirona ou Paracetamol');
    assert.equal(f('De Marca'), 'De Marca');                      // 1ª palavra mantém a maiúscula
    assert.equal(f('Colágeno Sem Sabor'), 'Colágeno sem Sabor');
});

test('siglas de liberação modificada e afins em MAIÚSCULAS (XR, MR, SR, ER, XL, CR, LA, LP, AP, CD, HCT, ODT)', () => {
    assert.equal(f('Cloridrato De Trazodona Xr'), 'Cloridrato de Trazodona XR');
    assert.equal(f('Succinato De Metoprolol Mr'), 'Succinato de Metoprolol MR');
    assert.equal(f('Cloridrato De Bupropiona Sr'), 'Cloridrato de Bupropiona SR');
    assert.equal(f('Quetiapina Er'), 'Quetiapina ER');
    assert.equal(f('Paliperidona Xl'), 'Paliperidona XL');
    assert.equal(f('Carbamazepina Cr'), 'Carbamazepina CR');
    assert.equal(f('Metilfenidato La'), 'Metilfenidato LA');
    assert.equal(f('Diclofenaco Lp'), 'Diclofenaco LP');
    assert.equal(f('Losartana Potássica Hct'), 'Losartana Potássica HCT');
    assert.equal(f('Ondansetrona Odt'), 'Ondansetrona ODT');
    assert.equal(f('LOSARTANA XR'), 'Losartana XR');
    assert.equal(f('Donaren (Xr)'), 'Donaren (XR)');              // com pontuação
});

test('"A" e "O" no fim do nome são letras, não artigos ("Vitamina A"); no meio continuam artigos', () => {
    assert.equal(f('VITAMINA A'), 'Vitamina A');
    assert.equal(f('Hepatite A'), 'Hepatite A');
    assert.equal(f('Complexo B'), 'Complexo B');
    assert.equal(f('Soro Fisiológico A 0,9%'), 'Soro Fisiológico a 0,9%');
    assert.equal(f('Água Para Injeção'), 'Água para Injeção');
});

test('unidades, vias e demais regras continuam iguais', () => {
    assert.equal(f('INSULINA NPH'), 'Insulina NPH');
    assert.equal(f('SOLUÇÃO 5 ML'), 'Solução 5 mL');
    assert.equal(f('CLORIDRATO DE TRAMADOL 50 MG'), 'Cloridrato de Tramadol 50 mg');
    assert.equal(f('Solução Injetável IV'), 'Solução injetável IV');
    assert.equal(f('Comprimido Revestido'), 'Comprimido revestido');
    assert.equal(f('HCG'), 'hCG');
    assert.equal(f(''), '');
    assert.equal(f(null), '');
});

test('idempotente: aplicar de novo não muda o resultado', () => {
    for (const n of ['CLORIDRATO DE TRAZODONA XR', 'Vitamina A', 'Cloridrato De Quetiapina Hct', 'Insulina NPH', 'Pó Para Suspensão Oral']) {
        assert.equal(f(f(n)), f(n), n);
    }
});

test('paridade: o formatador do backend (ETL) dá o mesmo resultado que o do frontend', () => {
    const casos = ['CLORIDRATO DE TRAZODONA XR', 'Cloridrato De Trazodona Xr', 'VITAMINA A', 'Hepatite A', 'Pó Para Suspensão Oral',
        'Losartana Potássica Hct', 'INSULINA NPH', 'Dipirona Ou Paracetamol', 'Soro Fisiológico A 0,9%', 'Metilfenidato La', 'Donaren (Xr)'];
    for (const c of casos) assert.equal(back.formatMedicalName(c), f(c), c);
});

test('corpus real (4.497 nomes): nenhuma preposição com inicial maiúscula no meio e siglas conhecidas em maiúsculas', () => {
    const parse = (line) => { const out = []; let cur = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
    const nomes = new Set(fs.readFileSync(root + 'data/presentations_corpus.csv', 'utf8').split('\n').slice(1).filter(Boolean).map(parse).map(r => r[3]).filter(Boolean));
    assert.ok(nomes.size > 4000);
    let comDe = 0;
    for (const n of nomes) {
        const out = f(n);
        assert.ok(!/\s(De|Do|Da|Dos|Das|Com|Sem|Para|Por|Em|Ou)\s/.test(out), `preposição maiúscula: ${out}`);
        assert.ok(!/\b(Xr|Mr|Sr|Xl|Hct|Odt|Lp)\b/.test(out), `sigla minúscula: ${out}`);
        assert.equal(back.formatMedicalName(n), out, `front × backend: ${n}`);
        if (/\sde\s/.test(out)) comDe++;
    }
    assert.ok(comDe > 300);   // sanidade: havia centenas de "De" para corrigir
});

test('receita e tela: nomes gravados no catálogo ("De", "Xr") saem corretos; concentrações não são mexidas', () => {
    const d = buildMedDisplay({ name: 'Cloridrato De Trazodona Xr', trade_name: 'Donaren Xr', concentration: '150 mg', presentation: '150 mg Com Rev CT BL AL X 30',
        substances_detailed: [{ name: 'Cloridrato De Trazodona', dosage: '150 mg' }] });
    const l = medDisplayLines(d, 'x', { packaging: false, concentrationInTitle: true });
    assert.equal(l.title, 'Donaren XR 150 mg');
    assert.equal(l.substances, 'Cloridrato de Trazodona');
    const tela = medDisplayLines(d, 'x');
    assert.equal(tela.substances, 'Cloridrato de Trazodona 150 mg');
    // genérico composto e sem marca
    const g = buildMedDisplay({ name: 'Losartana Potássica E Hidroclorotiazida Hct', concentration: '50 mg + 12,5 mg', presentation: 'Com' });
    assert.equal(medDisplayLines(g, 'x').title, 'Losartana Potássica e Hidroclorotiazida HCT 50 mg + 12,5 mg');
    // dose em mg/mL não é capitalizada
    const x = buildMedDisplay({ name: 'Amoxicilina', trade_name: 'Amoxil', concentration: '250 mg/5 mL', presentation: 'Po SUS Or X 150 mL' });
    assert.equal(medDisplayLines(x, 'x', { packaging: false, concentrationInTitle: true }).title, 'Amoxil 250 mg/5 mL');
    // item digitado à mão (sem display) não é alterado
    assert.equal(medDisplayLines(null, 'Texto Livre De Médico').title, 'Texto Livre De Médico');
});

// ── Nome comercial (marca): conservador, não destrói grafia própria ──
import { formatBrandName as b } from './medicalName.js';

test('marca: texto cru da CMED em CAIXA ALTA vira Title Case, com siglas e preposições certas', () => {
    assert.equal(b('DONAREN XR'), 'Donaren XR');
    assert.equal(b('METOPROLOL MR'), 'Metoprolol MR');
    assert.equal(b('BD ULTRA-FINE'), 'BD Ultra-fine');
    assert.equal(b('BD'), 'BD');
    assert.equal(b('LOSARTANA HCT'), 'Losartana HCT');
    assert.equal(b('ÁGUA DE ROSAS'), 'Água de Rosas');
});

test('marca: "Bd" e "Xr" já gravados (Title Case) viram BD e XR; preposição maiúscula vira minúscula', () => {
    assert.equal(b('Bd Ultra-Fine'), 'BD Ultra-Fine');
    assert.equal(b('Donaren Xr'), 'Donaren XR');
    assert.equal(b('Marca De Teste'), 'Marca de Teste');
});

test('marca: grafia com minúscula/mistura intencional é respeitada (só siglas e preposições são corrigidas)', () => {
    assert.equal(b('iFood De Marca'), 'iFood de Marca');
    assert.equal(b('dexaMETASONA Xr'), 'dexaMETASONA XR');
    assert.equal(b('Neo Química'), 'Neo Química');
    assert.equal(b('Vick Vaporub'), 'Vick Vaporub');
    assert.equal(b('minhaMarca'), 'minhaMarca');
});

test('marca: siglas ambíguas em nome comercial (LA, AP, CD, CR) não são forçadas para maiúsculas', () => {
    assert.equal(b('La Roche'), 'La Roche');
    assert.equal(b('Marca Ap'), 'Marca Ap');
    assert.equal(b('LA ROCHE'), 'La Roche');
    // já a substância (DCB) usa a lista completa
    assert.equal(f('Metilfenidato La'), 'Metilfenidato LA');
});

test('marca: idempotente e paridade com o backend (formatTradeName)', () => {
    for (const n of ['DONAREN XR', 'Bd Ultra-Fine', 'iFood De Marca', 'Marca De Teste', 'La Roche', 'Vitamina A', 'VITAMINA A', '']) {
        assert.equal(b(b(n)), b(n), n);
        assert.equal(back.formatTradeName(n), b(n), n);
    }
});

test('marca, corpus real: só muda caixa, nunca letras; sem preposição maiúscula; cru em caixa alta vira Title Case', () => {
    const parse = (line) => { const out = []; let cur = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
    const nomes = [...new Set(fs.readFileSync(root + 'data/presentations_corpus.csv', 'utf8').split('\n').slice(1).filter(Boolean).map(parse).map(r => r[3]).filter(Boolean))];
    for (const n of nomes) {
        const out = b(n);
        assert.equal(out.toLowerCase(), n.trim().replace(/\s+/g, ' ').toLowerCase(), `mudou mais que a caixa: ${n}`);
        assert.ok(!/\s(De|Do|Da|Dos|Das|Com|Sem|Para|Por|Em|Ou)\s/.test(out), out);
        assert.ok(!/\b(Xr|Mr|Sr|Xl|Hct|Odt|Lp|Bd)\b/.test(out), out);
        assert.equal(back.formatTradeName(n), out, `front × backend: ${n}`);
        assert.equal(b(out), out);
    }
});

test('receita e tela: marca com "Xr"/"Bd" corrigida; marca com grafia própria preservada', () => {
    const d = buildMedDisplay({ name: 'Cloridrato De Trazodona', trade_name: 'Donaren Xr', concentration: '150 mg', substances_detailed: [{ name: 'Cloridrato De Trazodona', dosage: '150 mg' }] });
    assert.equal(medDisplayLines(d, 'x', { concentrationInTitle: true }).title, 'Donaren XR 150 mg');
    const bd = buildMedDisplay({ name: 'Soro Fisiológico', trade_name: 'Bd Emerald', concentration: '0,9%' });
    assert.equal(medDisplayLines(bd, 'x', { concentrationInTitle: true }).title, 'BD Emerald 0,9%');
    const m = buildMedDisplay({ name: 'Dexametasona', trade_name: 'dexaMETA', concentration: '4 mg' });
    assert.equal(medDisplayLines(m, 'x', { concentrationInTitle: true }).title, 'dexaMETA 4 mg');
});

test('marca: siglas confirmadas pelo BulasMed ficam em maiúsculas (e as ambíguas não)', () => {
    assert.equal(b('Duomo Hp'), 'Duomo HP');
    assert.equal(b('PIETRA ED'), 'Pietra ED');
    assert.equal(b('Deocil Sl'), 'Deocil SL');
    assert.equal(b('Cetrolac Md'), 'Cetrolac MD');
    assert.equal(b('Esogastro Ibp'), 'Esogastro IBP');
    assert.equal(b('Marca Nova Cr'), 'Marca Nova Cr');   // CR segue ambígua: só as marcas da lista de grafias são ajustadas
    assert.equal(b('Marca Nova'), 'Marca Nova');         // maiúscula no meio só vale para marcas da lista de grafias
});

import { BRAND_SPELLING } from '../data/brandSpelling.js';

test('marca: grafia aprovada do BulasMed vale para o nome inteiro, em qualquer caixa, e bate com o backend', () => {
    assert.equal(b('NOVORAPID'), 'NovoRapid');
    assert.equal(b('Novorapid'), 'NovoRapid');
    assert.equal(b('smofkabiven'), 'SmofKabiven');
    assert.equal(b('Paxil Cr'), 'Paxil CR');
    assert.equal(b('Coristina D Pro'), 'Coristina d PRO');
    assert.equal(b('Novorapid Flexpen'), 'Novorapid Flexpen');   // só o nome inteiro; o resto segue a regra normal
    assert.equal(b(b('Foritus')), 'ForITUs');
    for (const [k, v] of Object.entries(BRAND_SPELLING)) {
        assert.equal(b(k), v, k);
        assert.equal(back.formatTradeName(k.toUpperCase()), v, `backend: ${k}`);
        assert.equal(back.formatTradeName(v), v, `backend idempotente: ${v}`);
    }
    assert.deepEqual(Object.keys(BRAND_SPELLING), Object.keys(backSpelling.BRAND_SPELLING));
    assert.deepEqual(BRAND_SPELLING, backSpelling.BRAND_SPELLING);
});
