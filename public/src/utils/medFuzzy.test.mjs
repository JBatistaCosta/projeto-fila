// Rodar com: node --test public/src/utils/medFuzzy.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeText, tokenize, phoneticKey, editDistance, maxEdits, tokenScore, scoreFields, medFields, rankByQuery, suggestWords, prefixKeys, queryWordVariants } from './medFuzzy.js';
import { MED_VOCABULARY } from '../data/medVocabulary.js';

const CATALOGO = [
    { id: 'sibus', trade_name: 'Sibus', name: 'Cloridrato De Sibutramina Monoidratado', concentration: '10 mg', form: 'Cápsula Dura' },
    { id: 'donaren', trade_name: 'Donaren', name: 'Cloridrato De Trazodona', concentration: '50 mg', form: 'Comprimido' },
    { id: 'dorflex', trade_name: 'Dorflex', name: 'Dipirona Sódica + Citrato De Orfenadrina + Cafeína', concentration: '300 mg + 35 mg + 50 mg' },
    { id: 'tylenol', trade_name: 'Tylenol', name: 'Paracetamol', concentration: '750 mg' },
    { id: 'amox', trade_name: 'Amoxil', name: 'Amoxicilina Tri-Hidratada', concentration: '500 mg', form: 'Cápsula' },
    { id: 'losar', trade_name: 'Cozaar', name: 'Losartana Potássica', concentration: '50 mg' },
    { id: 'clona', trade_name: 'Rivotril', name: 'Clonazepam', concentration: '2 mg' },
];
const ids = (q, opts) => rankByQuery(CATALOGO, q, medFields, opts).map(r => r.item.id);

test('normalizeText / tokenize: sem acento, minúsculas, pontuação vira espaço', () => {
    assert.equal(normalizeText('  Ácido  Acetilsalicílico, 100mg/mL '), 'acido acetilsalicilico 100mg ml');
    assert.deepEqual(tokenize('Cafeína + Dipirona'), ['cafeina', 'dipirona']);
    assert.equal(normalizeText(null), '');
});

test('phoneticKey: grafias que soam iguais', () => {
    assert.equal(phoneticKey('sibutramina'), phoneticKey('cibutramina'));
    assert.equal(phoneticKey('fenobarbital'), phoneticKey('phenobarbital'));
    assert.equal(phoneticKey('trazodona'), phoneticKey('trasodona'));
    assert.equal(phoneticKey('hidroclorotiazida'), phoneticKey('idroclorotiazida'));
    assert.notEqual(phoneticKey('dipirona'), phoneticKey('dipiridamol'));
});

test('editDistance: troca de vizinhas conta 1; para cedo acima do máximo', () => {
    assert.equal(editDistance('sibutramina', 'sibutramina'), 0);
    assert.equal(editDistance('sibutamina', 'sibutramina'), 1);
    assert.equal(editDistance('sibutraimna', 'sibutramina'), 1);
    assert.equal(editDistance('abc', 'xyzabcxyz', 2), 3);
    assert.equal(maxEdits(3), 0);
    assert.equal(maxEdits(5), 1);
    assert.equal(maxEdits(11), 3);
});

test('tokenScore: exato > prefixo > som/erro; palavras curtas não aceitam erro', () => {
    assert.equal(tokenScore('sibus', 'sibus'), 100);
    assert.ok(tokenScore('sib', 'sibus') >= 85);
    assert.ok(tokenScore('sibus', 'sibus') > tokenScore('sibas', 'sibus'));
    assert.ok(tokenScore('donarem', 'donaren') > 0);
    assert.equal(tokenScore('sol', 'sal'), 0);
    assert.equal(tokenScore('abc', 'xyz'), 0);
});

test('busca: erro de digitação no princípio ativo e na marca', () => {
    assert.equal(ids('sibutamina')[0], 'sibus');          // faltou o "r"
    assert.equal(ids('cibutramina')[0], 'sibus');         // c no lugar de s
    assert.equal(ids('sibutraimna')[0], 'sibus');         // letras trocadas
    assert.equal(ids('trasodona')[0], 'donaren');         // s no lugar de z
    assert.equal(ids('trazodona')[0], 'donaren');
    assert.equal(ids('donarem')[0], 'donaren');           // marca com erro
    assert.equal(ids('tilenol')[0], 'tylenol');
    assert.equal(ids('amoxilina')[0], 'amox');
    assert.equal(ids('clonazepan')[0], 'clona');
});

test('busca: acento, maiúsculas, prefixo e palavras em outra ordem', () => {
    assert.equal(ids('SIBUTRAMINA')[0], 'sibus');
    assert.equal(ids('sibu')[0], 'sibus');
    assert.equal(ids('cafeína')[0], 'dorflex');
    assert.equal(ids('orfenadrina dipirona')[0], 'dorflex');
    assert.equal(ids('losartana potassica 50')[0], 'losar');
});

test('busca: nome comercial e princípio ativo (sibus × sibutramina) encontram o mesmo item', () => {
    assert.deepEqual(ids('sibus'), ['sibus']);
    assert.equal(ids('sibutramina')[0], 'sibus');
});

test('busca: ranking põe o nome comercial exato antes de acertos aproximados', () => {
    const lista = [{ id: 'a', trade_name: 'Sibutral', name: 'Outra Coisa' }, { id: 'b', trade_name: 'Sibus', name: 'Sibutramina' }];
    assert.equal(rankByQuery(lista, 'sibus')[0].item.id, 'b');
});

test('busca: negativos — nada parecido não devolve resultado e todas as palavras são exigidas', () => {
    assert.deepEqual(ids('xyzwq'), []);
    assert.deepEqual(ids('paracetamol sibutramina'), []);
    assert.deepEqual(ids('   '), []);
    assert.equal(tokenScore('di', 'da'), 0);              // 2 letras: sem tolerância a erro
});

test('scoreFields: 0 se alguma palavra não casar', () => {
    assert.equal(scoreFields(['paracetamol', 'xyzw'], [{ text: 'Paracetamol 750 mg' }]), 0);
    assert.ok(scoreFields(['paracetamol', '750'], [{ text: 'Paracetamol 750 mg' }]) > 90);
});

test('suggestWords: corrige com o vocabulário de princípios ativos', () => {
    assert.equal(suggestWords('sibutamina', MED_VOCABULARY)[0], 'sibutramina');
    assert.equal(suggestWords('cibutramina', MED_VOCABULARY)[0], 'sibutramina');
    assert.equal(suggestWords('trasodona', MED_VOCABULARY)[0], 'trazodona');
    assert.equal(suggestWords('omeprasol', MED_VOCABULARY)[0], 'omeprazol');
    assert.equal(suggestWords('phenobarbital', MED_VOCABULARY)[0], 'fenobarbital');
    assert.deepEqual(suggestWords('abc', MED_VOCABULARY), []);
    assert.ok(!suggestWords('sibutramina', MED_VOCABULARY).includes('sibutramina'));
});

test('queryWordVariants: a própria palavra primeiro e no máximo 10 (limite do array-contains-any do Firestore é 30)', () => {
    const v = queryWordVariants('Sibutamina', MED_VOCABULARY);
    assert.equal(v[0], 'sibutamina');
    assert.ok(v.includes('sibutramina'));
    assert.ok(v.length <= 10);
});

test('prefixKeys: prefixo e trocas de som na 1ª letra (marca digitada de ouvido)', () => {
    assert.ok(prefixKeys('cibus').includes('cib'));
    assert.ok(prefixKeys('cibus').includes('sib'));
    assert.ok(prefixKeys('phenobarbital').includes('fen'));
    assert.deepEqual(prefixKeys('ab'), ['ab']);
});

test('desempenho: 20 mil itens (pior caso: todos os textos inéditos) em menos de 2 s; 2ª digitação, com cache, bem mais rápida', () => {
    const grande = Array.from({ length: 20000 }, (_, i) => ({ trade_name: `Marca${i}`, name: `Substancia${i} Cloridrato`, concentration: `${i} mg` }));
    grande.push({ trade_name: 'Sibus', name: 'Sibutramina' });
    const t0 = performance.now();
    const r = rankByQuery(grande, 'sibutamina');
    assert.equal(r[0].item.trade_name, 'Sibus');
    const primeira = performance.now() - t0;
    assert.ok(primeira < 2000, `demorou ${Math.round(primeira)} ms`);
    const t1 = performance.now();
    rankByQuery(grande, 'sibutamin');
    assert.ok(performance.now() - t1 < primeira, 'a 2ª busca deveria usar o cache');
});
