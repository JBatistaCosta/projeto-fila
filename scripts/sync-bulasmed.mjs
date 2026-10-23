/**
 * scripts/sync-bulasmed.mjs
 * Baixa do BulasMed (bulas.med.br) a bula dos medicamentos que ainda não têm bula e grava no Storage
 * (bulas_externas/{medId}/…, FORA de bulas/ para NÃO disparar a extração por IA) + link no perfil.
 *
 * Uso:  node scripts/sync-bulasmed.mjs [--limite 200] [--dry-run] [--pausa 2000]
 * Credenciais: Application Default Credentials (google-github-actions/auth no workflow).
 */
import { createRequire } from 'module';
import { parseArgs } from 'util';
import crypto from 'node:crypto';
import * as b from './lib/bulasmed.mjs';

const require = createRequire(new URL('../functions/package.json', import.meta.url)); // resolve firebase-admin de functions/node_modules
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');

const { values: args } = parseArgs({
    options: { limite: { type: 'string', default: '200' }, 'dry-run': { type: 'boolean', default: false }, pausa: { type: 'string', default: '2000' } },
    strict: false,
});
const LIMITE = Math.max(1, Number(args.limite) || 200);
const PAUSA = Math.max(500, Number(args.pausa) || 2000);
const DRY = !!args['dry-run'];
const MAX_MARCAS_SEM_REDE = 1000; // perfis sem candidato marcados por execução (escritas baratas)
const UA = 'Mozilla/5.0 (compatible; RegexMedBulaSync/1.0; +https://sistema.regexmed.com.br)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class SiteBloqueou extends Error {}

async function baixar(url) {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xml' }, redirect: 'follow', signal: AbortSignal.timeout(60000) });
    if (r.status === 403 || r.status === 429 || r.status >= 500) throw new SiteBloqueou(`HTTP ${r.status} em ${url}`);
    if (!r.ok) return null;
    return b.decodeLatin1(Buffer.from(await r.arrayBuffer()));
}

admin.initializeApp({ projectId: 'fila-atendimento-472912', storageBucket: 'fila-atendimento-472912.firebasestorage.app', credential: admin.credential.applicationDefault() });
const db = admin.firestore();
const bucket = admin.storage().bucket();

const stats = { varridos: 0, semBula: 0, ignoradosRecentes: 0, semCandidato: 0, paginasLidas: 0, baixadas: 0, naoConfere: 0, erros: 0 };
const resumo = [];

console.log(`BulasMed sync — limite=${LIMITE} pausa=${PAUSA}ms ${DRY ? '(DRY-RUN: nada é gravado)' : ''}`);

console.log('Baixando sitemap…');
const xml = await baixar(`${b.BASE}/sitemap.xml`);
if (!xml) throw new Error('Sitemap indisponível.');
const indice = b.parseSitemap(xml);
console.log(`Sitemap: ${indice.total} produtos`);

console.log('Varrendo medication_profiles…');
const snap = await db.collection('medication_profiles')
    .select('cmed.trade_name', 'cmed.name', 'cmed.registro_anvisa', 'product_specific.bula_url', 'product_specific.bula_anvisa_url', 'product_specific.bulasmed_url', 'product_specific.bulasmed_tentativa_em')
    .get();

const fila = [];
const agora = new Date();
for (const doc of snap.docs) {
    stats.varridos++;
    const p = doc.data();
    if (b.temBula(p)) continue;
    stats.semBula++;
    if (b.tentativaRecente(p, agora)) { stats.ignoradosRecentes++; continue; }
    fila.push({ id: doc.id, perfil: p });
}
fila.sort((x, y) => x.id.localeCompare(y.id));
console.log(`${stats.varridos} perfis; ${stats.semBula} sem bula; ${fila.length} elegíveis hoje.`);

const marcarSemBula = async (id, status, extra = {}) => {
    if (DRY) return;
    await db.collection('medication_profiles').doc(id).update({
        'product_specific.bulasmed_status': status,
        'product_specific.bulasmed_tentativa_em': FieldValue.serverTimestamp(),
        ...extra,
    });
};

let marcasSemRede = 0;
try {
    for (const { id, perfil } of fila) {
        if (stats.paginasLidas >= LIMITE) break;
        const nome = perfil?.cmed?.trade_name || perfil?.cmed?.name || id;
        const plano = b.planoCasamento(perfil, indice);
        if (!plano.aCheckar.length) {
            stats.semCandidato++;
            if (marcasSemRede < MAX_MARCAS_SEM_REDE) { marcasSemRede++; await marcarSemBula(id, 'sem_candidato'); }
            continue;
        }
        let achou = false, completou = true;
        for (const cand of plano.aCheckar) {
            if (stats.paginasLidas >= LIMITE) { completou = false; break; }
            await sleep(PAUSA);
            stats.paginasLidas++;
            let html;
            try { html = await baixar(cand.url); } catch (e) { if (e instanceof SiteBloqueou) throw e; stats.erros++; continue; }
            if (!html) continue;
            const miolo = b.extractBulaHtml(html, cand.id);
            if (!miolo) continue;
            const regBula = b.extractRegMs(miolo);
            const regCmed = perfil?.cmed?.registro_anvisa;
            if (plano.exigeRegistro && !b.regMatches(regCmed, regBula)) continue; // registro não confere ⇒ outro produto
            if (!plano.exigeRegistro && regBula && regCmed && !b.regMatches(regCmed, regBula)) continue;
            const match = plano.exigeRegistro ? 'registro' : 'nome';
            achou = true;
            if (DRY) { console.log(`[dry] ${id} "${nome}" → ${cand.url} (match ${match}, ${miolo.length} bytes)`); stats.baixadas++; resumo.push({ id, nome, url: cand.url, match }); break; }
            const path = `bulas_externas/${id}/bulasmed_${cand.id}.html`;
            const token = crypto.randomUUID();
            const arquivo = `<!doctype html><meta charset="utf-8"><title>${nome} — BulasMed</title><p><small>Fonte: <a href="${cand.url}">${cand.url}</a>. Registro histórico/referência secundária; não substitui a bula oficial (ANVISA).</small></p>${miolo}`;
            await bucket.file(path).save(Buffer.from(arquivo, 'utf8'), {
                contentType: 'text/html; charset=utf-8',
                metadata: { metadata: { firebaseStorageDownloadTokens: token, medId: id, source: 'bulasmed', bulasmedId: cand.id } },
            });
            const downloadUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
            await db.collection('medication_profiles').doc(id).update({
                'product_specific.bulasmed_url': cand.url,
                'product_specific.bulasmed_download_url': downloadUrl,
                'product_specific.bulasmed_id': cand.id,
                'product_specific.bulasmed_match': match,
                'product_specific.bulasmed_status': 'baixada',
                'product_specific.bulasmed_fetched_at': FieldValue.serverTimestamp(),
            });
            stats.baixadas++;
            resumo.push({ id, nome, url: cand.url, match });
            break;
        }
        if (!achou && completou) { stats.naoConfere++; await marcarSemBula(id, 'nao_encontrada'); }
    }
} catch (e) {
    if (e instanceof SiteBloqueou) console.warn(`::warning::Site recusou/instável (${e.message}); parando por hoje.`);
    else throw e;
}

console.log('\nResumo:', JSON.stringify(stats));
if (process.env.GITHUB_STEP_SUMMARY) {
    const fs = await import('node:fs');
    const linhas = [`## BulasMed — ${DRY ? 'DRY-RUN' : 'execução'}`, '', '| Item | Qtde |', '|---|---|', ...Object.entries(stats).map(([k, v]) => `| ${k} | ${v} |`), ''];
    if (resumo.length) linhas.push('### Baixadas', ...resumo.slice(0, 50).map((r) => `- ${r.nome} (${r.match}) → ${r.url}`));
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, linhas.join('\n') + '\n');
}
process.exit(0);
