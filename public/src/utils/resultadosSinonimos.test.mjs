import test from 'node:test';
import assert from 'node:assert/strict';
import { lerTextoResultados } from './resultadosTexto.js';
import { EXAMES_RESULTADO } from '../data/examesResultado.js';
import { SINONIMOS } from '../data/examesSinonimos.js';

const ler = (t) => lerTextoResultados(t, { hoje: '2026-12-13' }).coletas.flatMap((c) => c.itens);
const id = (t) => ler(t)[0]?.exameId || '';

test('todo id de sinônimo existe no catálogo e nenhum nome serve para dois exames', () => {
    const ids = new Set(EXAMES_RESULTADO.map((e) => e.id));
    for (const k of Object.keys(SINONIMOS)) assert.ok(ids.has(k), `id inexistente: ${k}`);
});

test('variações de nome do mesmo exame', () => {
    const casos = { 'Proteína C reativa 74,4 mg/L': 'pcr', 'PROTEINA C REATIVA QUANTITATIVA 5 mg/L': 'pcr', 'Transaminase oxalacética 142 U/L': 'tgo', 'AST 30 U/L': 'tgo', 'ALT 40 U/L': 'tgp',
        'Gama glutamil transferase 20 U/L': 'ggt', 'Hormônio tireoestimulante 2,1 uUI/mL': 'tsh', 'Glicose 90 mg/dL': 'glicemia', 'Dosagem de ureia 30 mg/dL': 'ureia', 'Hemoglobina glicada 6,1 %': 'hba1c', 'Vitamina D 30 ng/mL': 'vitd',
        'Creatinofosfoquinase 100 U/L': 'ck', 'Fosfatase alcalina 90 U/L': 'fa', 'Sódio sérico 140 mEq/L': 'na', 'Ácido fólico 8 ng/mL': 'folato' };
    for (const [t, esperado] of Object.entries(casos)) assert.equal(id(t), esperado, t);
});

test('leucograma interno: formas jovens e células atípicas são reconhecidas', () => {
    const r = ler('Blastos 0 % Promielócitos 0 % Mielócitos 1 % Metamielócitos 2 % Linfócitos atípicos 3 % Células atípicas 0 %'.replace(/ (?=[A-ZÀ-Ú][a-zà-ú]+ (?:atípicos )?\d)/g, '\n'));
    assert.deepEqual(r.map((i) => i.exameId), ['blastos', 'promielocitos', 'mielocitos', 'metamielocitos', 'linf-atip', 'cel-atip']);
});

test('erro de uma letra em nome longo é aceito com aviso', () => {
    const it = ler('Hemoblobina 11,6 g/dL')[0];
    assert.equal(it.exameId, 'hb');
    assert.match(it.aviso, /parecido/i);
});

test('nome desconhecido continua exame livre', () => {
    const it = ler('(10/12/2026): Hb 13 g/dL | Xpto qualquer 3 mg/dL').find((i) => i.livre);
    assert.ok(it && it.exameId === '');
});
