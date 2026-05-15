/**
 * dump_presentations.mjs
 *
 * Coleta corpus de `cmed.presentation` dos medication_profiles para calibrar
 * o parser regex (Fase 0 do plano de Apresentação estruturada).
 *
 * ─ USO ────────────────────────────────────────────────────────────────────────
 *   node scripts/dump_presentations.mjs
 *
 * ─ REQUISITOS ─────────────────────────────────────────────────────────────────
 *   1. Node.js 18+ (ESM nativo)
 *   2. Credenciais Admin SDK via GOOGLE_APPLICATION_CREDENTIALS ou
 *      `gcloud auth application-default login`
 *   3. firebase-admin (em functions/node_modules ou top-level)
 *
 * ─ SAÍDA ──────────────────────────────────────────────────────────────────────
 *   data/presentations_corpus.csv   — presentation, count, sample_med_id, sample_name
 *   data/presentations_tokens.csv   — token, count
 *   data/presentations_stats.json   — métricas gerais
 */

import admin from 'firebase-admin';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

// ── Init Admin SDK ────────────────────────────────────────────────────────────
try {
    admin.initializeApp({ projectId: 'fila-atendimento-472912' });
} catch (e) {
    console.error('❌ Falha ao inicializar Firebase Admin SDK:', e.message);
    console.error('   Verifique GOOGLE_APPLICATION_CREDENTIALS ou rode:');
    console.error('   gcloud auth application-default login');
    process.exit(1);
}
const db = admin.firestore();

// ── Garantir diretório data/ ──────────────────────────────────────────────────
const dataDir = path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

// ── Helpers CSV ───────────────────────────────────────────────────────────────
const csvCell = (s) => {
    const v = String(s ?? '');
    return /[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
};

// ── Helpers de tokenização ────────────────────────────────────────────────────
// Reproduz a lógica do CMED: tokens são separados por espaço, mas alguns são
// compostos (ex.: "Sol Or", "Lib Prol", "Cam Exp"). Para a coleta, tokenizamos
// pelo split simples — análise manual identifica compostos.
const tokenize = (str) => {
    if (!str || typeof str !== 'string') return [];
    return str
        .replace(/[()]/g, ' ')                    // remove parênteses
        .split(/\s+/)
        .map(t => t.trim())
        .filter(t => t.length > 0)
        // remove tokens puramente numéricos e unidades comuns para focar nos qualitativos
        .filter(t => !/^\d+([.,]\d+)?$/.test(t));
};

// ── Coleta ────────────────────────────────────────────────────────────────────
console.log('⏳ Lendo medication_profiles…');
const t0 = Date.now();

const presentations = new Map();   // presentation -> { count, sample_med_id, sample_name }
const tokens = new Map();          // token_lower -> count
let processed = 0;
let withPresentation = 0;
let lastCursor = null;
const PAGE = 1000;

while (true) {
    let q = db.collection('medication_profiles').orderBy('__name__').limit(PAGE);
    if (lastCursor) q = q.startAfter(lastCursor);
    const snap = await q.get();
    if (snap.empty) break;

    for (const doc of snap.docs) {
        processed++;
        const data = doc.data() || {};
        const cmed = data.cmed || {};
        const presentation = cmed.presentation;
        if (!presentation || typeof presentation !== 'string') continue;
        withPresentation++;

        // Agrega por string completa
        const entry = presentations.get(presentation);
        if (entry) {
            entry.count++;
        } else {
            presentations.set(presentation, {
                count: 1,
                sample_med_id: doc.id,
                sample_name: cmed.trade_name || cmed.name || '',
            });
        }

        // Agrega por token
        for (const t of tokenize(presentation)) {
            const k = t.toLowerCase();
            tokens.set(k, (tokens.get(k) || 0) + 1);
        }
    }

    lastCursor = snap.docs[snap.docs.length - 1];
    process.stdout.write(`\r   ${processed} profiles processados (${presentations.size} apresentações únicas)…`);
    if (snap.size < PAGE) break;
}
process.stdout.write('\n');

const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`✓ Leitura concluída em ${elapsed}s`);
console.log(`  ${processed} profiles total | ${withPresentation} com presentation | ${presentations.size} únicas | ${tokens.size} tokens únicos`);

// ── Export CSVs ───────────────────────────────────────────────────────────────
const corpusPath = path.join(dataDir, 'presentations_corpus.csv');
const tokensPath = path.join(dataDir, 'presentations_tokens.csv');
const statsPath  = path.join(dataDir, 'presentations_stats.json');

const sortedPresentations = [...presentations.entries()]
    .sort((a, b) => b[1].count - a[1].count);

const corpusCsv = [
    'count,presentation,sample_med_id,sample_name',
    ...sortedPresentations.map(([pres, info]) =>
        `${info.count},${csvCell(pres)},${csvCell(info.sample_med_id)},${csvCell(info.sample_name)}`
    ),
].join('\n');
fs.writeFileSync(corpusPath, corpusCsv, 'utf8');

const sortedTokens = [...tokens.entries()].sort((a, b) => b[1] - a[1]);
const tokensCsv = [
    'count,token',
    ...sortedTokens.map(([t, c]) => `${c},${csvCell(t)}`),
].join('\n');
fs.writeFileSync(tokensPath, tokensCsv, 'utf8');

// ── Coverage estimation: quanto dos profiles é coberto pelas top-N apresentações
const totalCount = sortedPresentations.reduce((acc, [, info]) => acc + info.count, 0);
const cumulative = [];
let runningSum = 0;
for (const [, info] of sortedPresentations) {
    runningSum += info.count;
    cumulative.push(runningSum / totalCount);
}

const stats = {
    total_profiles: processed,
    profiles_with_presentation: withPresentation,
    unique_presentations: presentations.size,
    unique_tokens: tokens.size,
    coverage: {
        top_10:   cumulative[9]   ?? null,
        top_50:   cumulative[49]  ?? null,
        top_100:  cumulative[99]  ?? null,
        top_500:  cumulative[499] ?? null,
        top_1000: cumulative[999] ?? null,
    },
    top_20_tokens:        sortedTokens.slice(0, 20).map(([t, c]) => ({ token: t, count: c })),
    top_20_presentations: sortedPresentations.slice(0, 20).map(([p, i]) => ({ presentation: p, count: i.count })),
    elapsed_seconds: Number(elapsed),
    generated_at: new Date().toISOString(),
};
fs.writeFileSync(statsPath, JSON.stringify(stats, null, 2), 'utf8');

console.log(`\n📄 Arquivos gerados:`);
console.log(`   ${corpusPath}`);
console.log(`   ${tokensPath}`);
console.log(`   ${statsPath}`);
console.log(`\n📊 Cobertura por top-N apresentações:`);
console.log(`   top 10:   ${((stats.coverage.top_10   ?? 0) * 100).toFixed(1)}%`);
console.log(`   top 50:   ${((stats.coverage.top_50   ?? 0) * 100).toFixed(1)}%`);
console.log(`   top 100:  ${((stats.coverage.top_100  ?? 0) * 100).toFixed(1)}%`);
console.log(`   top 500:  ${((stats.coverage.top_500  ?? 0) * 100).toFixed(1)}%`);
console.log(`   top 1000: ${((stats.coverage.top_1000 ?? 0) * 100).toFixed(1)}%`);

console.log(`\n🔝 Top 20 tokens (case-insensitive):`);
for (const { token, count } of stats.top_20_tokens) {
    console.log(`   ${String(count).padStart(7)}  ${token}`);
}

process.exit(0);
