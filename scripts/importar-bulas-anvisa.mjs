/**
 * scripts/importar-bulas-anvisa.mjs
 * Importa para o banco de bulas (coleção bula_texts) as bulas da Anvisa baixadas À MÃO (PDF) e enviadas
 * para a pasta bulas-anvisa/. Sem IA, sem Storage, sem acessar o site da Anvisa (que bloqueia robôs).
 * Acha o medicamento pelo número de registro (9 dígitos) e deixa o texto pronto para a barra lateral da receita.
 *
 * Uso:  node scripts/importar-bulas-anvisa.mjs [pasta=bulas-anvisa] [--gravar]
 *       (sem --gravar só SIMULA: mostra o que faria e não grava nada)
 * Precisa de: pdftotext (poppler) e, para ler/gravar, credenciais do Google (Application Default Credentials).
 */
import { createRequire } from 'module';
import { parseArgs } from 'util';
import { execFileSync } from 'node:child_process';
import { readdirSync, existsSync, appendFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { parseBulaAnvisa, aliasDeRegistro, docIdAnvisa, mapaDePerfis } from './lib/anvisaPdf.mjs';

const { values: a, positionals } = parseArgs({ options: { gravar: { type: 'boolean', default: false } }, allowPositionals: true, strict: false });
const PASTA = positionals[0] || 'bulas-anvisa';
const GRAVAR = !!a.gravar;

if (!existsSync(PASTA)) { console.error(`Pasta "${PASTA}" não existe.`); process.exit(1); }
const pdfs = readdirSync(PASTA).filter((f) => /\.pdf$/i.test(f)).sort();
if (!pdfs.length) { console.log(`Nenhum PDF em "${PASTA}". Envie os PDFs da Anvisa (veja ${PASTA}/README.md).`); process.exit(0); }

function pdfParaTexto(caminho) {
    // Sem -layout: mantém a ordem de leitura (com -layout as colunas se misturam).
    return execFileSync('pdftotext', [caminho, '-'], { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
}

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const admin = require('firebase-admin');
admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();

console.log(`Importar bulas da Anvisa — ${pdfs.length} PDF(s) em "${PASTA}" — ${GRAVAR ? 'GRAVANDO' : 'SIMULAÇÃO (nada é gravado)'}`);

// registro (9 dígitos) → perfis do catálogo que ele atende
const perfis = [];
let last = null;
for (;;) {
    let q = db.collection('medication_profiles').orderBy('__name__').limit(1000).select('cmed.registro_anvisa');
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    if (snap.empty) break;
    snap.docs.forEach((d) => perfis.push({ id: d.id, ...d.data() }));
    last = snap.docs[snap.docs.length - 1];
}
const porRegistro = mapaDePerfis(perfis);
console.log(`Catálogo: ${perfis.length} perfis, ${porRegistro.size} registros distintos.\n`);

const stats = { lidos: 0, gravados: 0, semRegistro: 0, semPerfil: 0, erros: 0 };
const linhas = [];
for (const arquivo of pdfs) {
    stats.lidos++;
    try {
        const texto = pdfParaTexto(join(PASTA, arquivo));
        const r = parseBulaAnvisa(texto, arquivo);
        if (!r.registros.length) {
            stats.semRegistro++;
            linhas.push(`| ${arquivo} | — | — | NÃO importado: sem registro legível (${r.avisos.join('; ') || 'confira o PDF'}) |`);
            console.log(`✗ ${arquivo}: sem número de registro legível — não importado`);
            continue;
        }
        const casados = [...new Set(r.registros.flatMap((reg) => porRegistro.get(reg) || []))];
        if (!casados.length) stats.semPerfil++;
        const id = docIdAnvisa(r.registros[0], r.bula_date);
        console.log(`${GRAVAR ? '✔' : '·'} ${arquivo} → bula_texts/${id} · ${r.name} · ${r.audience} · ${r.bula_date || 'sem data'} · registros ${r.registros.join(', ')} · ${r.sections.length} seções · ${r.chars} caracteres · atende ${casados.length} perfil(is)${r.avisos.length ? ' · avisos: ' + r.avisos.join('; ') : ''}`);
        linhas.push(`| ${arquivo} | ${r.name} | ${r.registros.join(', ')} | ${r.bula_date || '—'} · ${r.sections.length} seções · atende ${casados.length} perfil(is) |`);
        if (GRAVAR) {
            await db.collection('bula_texts').doc(id).set({
                source: 'anvisa', url: null, file: basename(arquivo), name: r.name || null, manufacturer: r.manufacturer || null,
                audience: r.audience, bula_date: r.bula_date, sections: r.sections, chars: r.chars,
                aliases: r.registros.map(aliasDeRegistro), perfis_casados: casados.length,
                collected_at: admin.firestore.FieldValue.serverTimestamp(), run: 'github-actions',
            });
            stats.gravados++;
        }
    } catch (e) {
        stats.erros++;
        linhas.push(`| ${arquivo} | — | — | ERRO: ${String(e.message).slice(0, 120)} |`);
        console.error(`✗ ${arquivo}: ${e.message}`);
    }
}

console.log(`\nResumo: ${JSON.stringify(stats)}${GRAVAR ? '' : '  (simulação: rode com gravar para valer)'}`);
if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
        `## Bulas da Anvisa — ${GRAVAR ? 'gravação' : 'simulação'}`, '', '| Arquivo | Nome | Registro | Resultado |', '|---|---|---|---|', ...linhas, '',
        '`' + JSON.stringify(stats) + '`', '',
    ].join('\n'));
}
if (stats.erros) process.exitCode = 1;
