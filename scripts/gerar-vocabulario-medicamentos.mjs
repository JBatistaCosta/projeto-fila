// Gera public/src/data/medVocabulary.js: palavras de princípios ativos (DCB da Anvisa + listas da Portaria 344 + nomes do corpus)
// usadas na busca tolerante a erro de digitação (utils/medFuzzy.js -> suggestWords).
// Uso: node scripts/gerar-vocabulario-medicamentos.mjs
import fs from 'node:fs';
import { PORTARIA_344 } from '../public/src/data/portaria344.js';
import { normalizeText } from '../public/src/utils/medFuzzy.js';

const dcb = JSON.parse(fs.readFileSync('functions/data/dcb.json', 'utf8')).codes.map(c => c.name);
const portaria = Object.values(PORTARIA_344.listas).flat();
const corpus = fs.readFileSync('data/presentations_corpus.csv', 'utf8').split('\n').slice(1)
    .map(l => l.split(',').slice(3).join(',')).filter(Boolean);

// palavras de sal/forma não ajudam a achar o medicamento
const RUIDO = new Set(['de', 'da', 'do', 'e', 'ou', 'cloridrato', 'sulfato', 'maleato', 'fumarato', 'succinato', 'tartarato', 'mesilato',
    'besilato', 'citrato', 'acetato', 'fosfato', 'nitrato', 'sodico', 'sodio', 'potassico', 'calcico', 'monoidratado', 'hidratado', 'anidro', 'acido']);
const words = new Set();
for (const n of [...dcb, ...portaria, ...corpus]) {
    for (const w of normalizeText(n).split(' ')) if (w.length >= 4 && !RUIDO.has(w) && !/^\d/.test(w)) words.add(w);
}
const sorted = [...words].sort();
fs.writeFileSync('public/src/data/medVocabulary.js',
    `// GERADO por scripts/gerar-vocabulario-medicamentos.mjs — não editar à mão.\n` +
    `// Palavras de princípios ativos (DCB, Portaria 344, corpus de apresentações) para corrigir erros de digitação na busca.\n` +
    `export const MED_VOCABULARY = ${JSON.stringify(sorted.join(' '))}.split(' ');\n`);
console.log(sorted.length, 'palavras');
