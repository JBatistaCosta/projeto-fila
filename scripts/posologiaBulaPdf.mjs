// Lê a posologia de bulas em PDF (baixadas à mão) e gera um relatório Markdown de candidatos, sem IA.
// Uso: node scripts/posologiaBulaPdf.mjs bula1.pdf [bula2.pdf ...] > relatorio.md   (precisa do pdftotext)
import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';
import { extrairPosologias, relatorioMarkdown } from '../public/src/utils/posologiaBula.js';

const arquivos = process.argv.slice(2);
if (!arquivos.length) { console.error('Uso: node scripts/posologiaBulaPdf.mjs bula.pdf [...]'); process.exit(1); }
console.log('# Posologias lidas de bulas (candidatos a conferir)\n');
for (const a of arquivos) {
    const texto = execFileSync('pdftotext', ['-layout', a, '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    console.log(relatorioMarkdown(basename(a), extrairPosologias(texto)));
}
