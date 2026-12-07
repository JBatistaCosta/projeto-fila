/**
 * scripts/bulasmed-lote.mjs
 * Lote devagar do BulasMed rodando no GitHub Actions (sem navegador aberto).
 * Para cada princípio ativo ainda sem extração: lê UMA bula, a IA extrai e grava em
 * medication_profiles/{id}.bula_extraction (status ready_review) para revisão humana.
 *
 * Uso:  node scripts/bulasmed-lote.mjs --limit 10 --cap 1 [--dry]
 * Credenciais: Application Default Credentials (conta de serviço do deploy).
 * Chaves de IA: variáveis GEMINI_API_KEY / ANTHROPIC_API_KEY (o workflow tenta o Secret Manager).
 */
import { createRequire } from 'module';
import { parseArgs } from 'util';

const require = createRequire(import.meta.url);
// As funções são carregadas fora do Firebase: este valor só evita o erro de "bucket" no require.
process.env.FIREBASE_CONFIG ??= JSON.stringify({ projectId: 'fila-atendimento-472912', storageBucket: 'fila-atendimento-472912.firebasestorage.app' });
process.env.GCLOUD_PROJECT ??= 'fila-atendimento-472912';

const { values: a } = parseArgs({ options: { limit: { type: 'string', default: '10' }, cap: { type: 'string', default: '1' }, dry: { type: 'boolean', default: false } }, strict: false });
const limit = Math.max(1, Math.min(['coletar', 'recoletar', 'coletar-indice'].includes(process.env.BULA_PROVIDER) ? 1000 : 200, Number(a.limit) || 10));
const cap = Math.max(0.1, Number(a.cap) || 1);
// BULA_PROVIDER=gemini|anthropic força a IA do lote; vazio = roteamento da configuração
// BULA_PROVIDER=sem-ia: só baixa e recorta as bulas e mostra o relatório (nada de IA, nada gravado)
const SEM_IA = process.env.BULA_PROVIDER === 'sem-ia';
// BULA_PROVIDER=coletar: baixa a bula inteira (sem IA) e guarda em bula_texts, o banco que a barra lateral da receita mostra
// BULA_PROVIDER=recoletar: baixa de novo as bulas já guardadas em bula_texts com limpeza antiga (text_version menor)
// e regrava por cima (mantém os apelidos). Mesmo ritmo lento; não lê os medicamentos.
const RECOLETAR = process.env.BULA_PROVIDER === 'recoletar';
// BULA_PROVIDER=coletar-indice: como "coletar", mas a fila vem direto do ÍNDICE do BulasMed (nomes que contêm algum termo de
// BULA_TERMOS, separados por vírgula; ex.: "gotas,tylenol"), sem depender dos perfis. Pula o que já está em bula_texts.
const POR_INDICE = process.env.BULA_PROVIDER === 'coletar-indice';
const TERMOS = String(process.env.BULA_TERMOS || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(',').map((x) => x.trim()).filter(Boolean);
const COLETAR = process.env.BULA_PROVIDER === 'coletar' || RECOLETAR || POR_INDICE;
const FORCE_PROVIDER = ['gemini', 'anthropic'].includes(process.env.BULA_PROVIDER) ? process.env.BULA_PROVIDER : undefined;

const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();

const { BULASMED_INDEX, BULASMED_PREFIXO } = await import('../public/src/data/bulasmedIndex.js');
const { BULASMED_VARIANTES } = await import('../public/src/data/bulasmedVariantes.js');
const { pickCandidates, runBatch } = await import('../public/src/utils/bulasmedBatch.js');
const { fetchBulasmed, selectSensitiveSections, buildBulaDocument, bulaIdFromUrl, TEXT_VERSION } = require('../functions/bulasmedFetch.js');
const { runExtraction } = require('../functions/bulaPipeline.js');

// ── fila ──
const perfis = [];
let last = null;
const LIMITE_PERFIS = COLETAR ? 40000 : 1500; // o catálogo CMED passa de 26 mil perfis
while (!RECOLETAR && !POR_INDICE && perfis.length < LIMITE_PERFIS) {
    let q = db.collection('medication_profiles').orderBy('__name__').limit(300)
        .select('substance_group_id', 'cmed.name', 'cmed.trade_name', 'cmed.product_type', 'cmed.presentation', 'cmed.concentration', 'cmed.form', 'bula_extraction.status', 'bula_extraction.source.type'); // presentation/concentration/form: a bula variante por apresentação (ex.: Singulair 4 mg x 10 mg) depende deles
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    if (snap.empty) break;
    snap.docs.forEach((d) => perfis.push({ id: d.id, ...d.data() }));
    last = snap.docs[snap.docs.length - 1];
    if (snap.size < 300) break;
}
// Na coleta, o que já passou pela IA não conta: o banco de bulas é outro. Pula só as bulas já coletadas.
const jaColetadas = new Set();
const antigas = [];
if (RECOLETAR) {
    const snap = await db.collection('bula_texts').select('url', 'name', 'text_version', 'recollect_status').get();
    // bulas que o site novo não tem mais (404) ficam marcadas e saem da fila: sem isso as mesmas voltavam sempre ao começo e travavam o lote
    snap.docs.forEach((d) => { if ((d.get('text_version') || 1) < TEXT_VERSION && d.get('url') && !d.get('recollect_status')) antigas.push({ medId: d.id, url: d.get('url'), nome: d.get('name') || d.id }); });
} else if (COLETAR) {
    const snap = await db.collection('bula_texts').select('aliases').get();
    snap.docs.forEach((d) => { jaColetadas.add(d.id); (d.get('aliases') || []).forEach((x) => jaColetadas.add(x)); });
}
if (POR_INDICE && !TERMOS.length) { console.error('coletar-indice exige BULA_TERMOS (ex.: gotas,tylenol).'); process.exit(2); }
// páginas do índice + variantes por apresentação (ex.: "alivium gotas" 50 mg/mL e 100 mg/mL são páginas diferentes)
const todasPaginas = new Map();
if (POR_INDICE) {
    for (const [nome, resto] of Object.entries(BULASMED_INDEX)) if (TERMOS.some((t) => nome.includes(t))) todasPaginas.set(BULASMED_PREFIXO + resto, nome);
    for (const [nome, lista] of Object.entries(BULASMED_VARIANTES)) if (TERMOS.some((t) => nome.includes(t))) for (const [resto, rotulo] of lista) todasPaginas.set(BULASMED_PREFIXO + resto, `${nome} (${rotulo})`);
}
const doIndice = [...todasPaginas].map(([url, nome]) => ({ medId: nome, url, nome })).filter((c) => !jaColetadas.has(bulaIdFromUrl(c.url)));
const fila = POR_INDICE ? doIndice : RECOLETAR ? antigas : pickCandidates(COLETAR ? perfis.map(({ bula_extraction, ...p }) => p) : perfis, BULASMED_INDEX, BULASMED_PREFIXO, BULASMED_VARIANTES, { soPorUrl: COLETAR })
    .filter((c) => !COLETAR || !jaColetadas.has(bulaIdFromUrl(c.url)));
console.log(`Perfis lidos: ${perfis.length} · na fila: ${fila.length} · lote: ${Math.min(limit, fila.length)} · teto R$ ${cap}`);
if (a.dry) {
    fila.slice(0, limit).forEach((c, i) => console.log(`${i + 1}. ${c.nome} -> ${c.url}`));
    console.log('Simulação: nada foi lido nem gravado.');
    process.exit(0);
}

// ── extração de uma bula (mesma lógica da função do app) ──
const relatorio = [];
async function extract(medId, url) {
    if (RECOLETAR) {
        try { return await extrairColeta(medId, url); } catch (err) {
            if (!/HTTP 404/.test(String(err?.message))) throw err;
            await db.collection('bula_texts').doc(medId).set({ recollect_status: 'sumiu_do_site_404', recollect_checked_at: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
            console.log(`   ${medId}: bula não existe mais no site (404); documento antigo mantido e marcado`);
            return { cost_brl: 0, bula_date: null };
        }
    }
    return extrairColeta(medId, url);
}
async function extrairColeta(medId, url) {
    if (COLETAR) {
        const page = await fetchBulasmed(url);
        if (page.text.length < 200) throw new Error(`Texto muito curto (${page.text.length}).`);
        const { id, data } = buildBulaDocument(page, url);
        const FV = admin.firestore.FieldValue;
        // recoletar: grava por cima mas soma os apelidos que o documento já tinha
        // (arrayUnion exige ao menos 1 item: sem apelido novo, o campo `aliases` nem entra no merge e o antigo fica)
        // recoletar com "profissional primeiro": a bula do profissional tem outro número; o documento continua no id de antes
        // (as posologias lidas e os apelidos dependem dele) e o número novo vira apelido
        const destino = RECOLETAR ? medId : id;
        const { aliases: aliasesPagina, ...resto } = data;
        const aliases = RECOLETAR ? [...new Set([...aliasesPagina, ...(id && id !== medId ? [id] : [])])].filter((x) => x !== medId) : aliasesPagina;
        const doc = RECOLETAR
            ? { ...resto, ...(aliases.length ? { aliases: FV.arrayUnion(...aliases) } : {}), recollected_at: FV.serverTimestamp() }
            : { ...data, collected_at: FV.serverTimestamp() };
        await db.collection('bula_texts').doc(destino).set({ ...doc, run: 'github-actions' }, { merge: RECOLETAR });
        console.log(`   ${page.name || destino} · ${page.audience} · ${data.sections.length} seções · ${data.chars} caracteres`);
        return { cost_brl: 0, bula_date: page.bulaDate };
    }
    if (SEM_IA) {
        const page = await fetchBulasmed(url);
        const t = selectSensitiveSections(page.text);
        relatorio.push({ url: page.url, chars_full: t.fullChars, chars_sent: t.keptChars });
        console.log(`   ${page.name || url} · ${page.audience} · atualizada ${page.bulaDate || '?'} · seções ${t.sections.length} · ${t.fullChars} → ${t.keptChars} caracteres`);
        return { cost_brl: 0, bula_date: page.bulaDate };
    }
    const profileRef = db.collection('medication_profiles').doc(medId);
    const profileSnap = await profileRef.get();
    if (!profileSnap.exists) throw new Error('Medicamento não encontrado.');
    const page = await fetchBulasmed(url);
    if (page.text.length < 200) throw new Error(`Texto muito curto (${page.text.length}).`);
    const triage = selectSensitiveSections(page.text);
    await profileRef.set({ bula_extraction: { status: 'processing', started_at: admin.firestore.FieldValue.serverTimestamp(), source_path: page.url } }, { merge: true });
    try {
        const source = { type: 'bulasmed', url: page.url, bula_date: page.bulaDate, audience: page.audience, name: page.name, manufacturer: page.manufacturer,
            sections_sent: triage.sections, chars_full: triage.fullChars, chars_sent: triage.keptChars, run: 'github-actions' };
        const out = await runExtraction({ db, profileRef, profileSnap, medId, text: triage.text, taskType: 'bula_bulasmed', source, forceProvider: FORCE_PROVIDER });
        return { ...out, bula_date: page.bulaDate };
    } catch (err) {
        await profileRef.set({ bula_extraction: { status: 'error', error_message: String(err.message).slice(0, 500), failed_at: admin.firestore.FieldValue.serverTimestamp() } }, { merge: true }).catch(() => {});
        throw err;
    }
}

const sum = await runBatch({
    candidates: fila, limit, maxCostBrl: cap, pauseMs: 5000, extract,
    onProgress: (s, c) => console.log(`[${s.done} ok / ${s.errors} erro] R$ ${s.costBrl.toFixed(4)} · ${c.nome}`),
});
if (SEM_IA && relatorio.length) {
    const medio = relatorio.reduce((n, r) => n + r.chars_sent, 0) / relatorio.length;
    console.log(`\nSem IA: ${relatorio.length} bulas lidas, em média ${Math.round(medio)} caracteres enviados à IA (≈ ${Math.round(medio / 3.5)} tokens).`);
}
console.log(`\nTerminou (${sum.stoppedBecause}): ${sum.done} extraídas, ${sum.errors} com erro, R$ ${sum.costBrl.toFixed(4)}.`);
sum.items.filter((i) => !i.ok).forEach((i) => console.log(`ERRO ${i.nome}: ${i.error}`));
// Bula com página quase vazia no BulasMed ("Texto muito curto") não é falha do lote: fica na fila e é avisada no log,
// mas não deixa a rodada vermelha. O mesmo vale para página que o BulasMed não tem mais (HTTP 404, ex.: Atropina):
// é "sem bula no site", não falha do lote. Só os outros erros contam.
const SEM_BULA = /^(Texto muito curto|BulasMed respondeu HTTP 404)/;
const errosReais = sum.items.filter((i) => !i.ok && !SEM_BULA.test(i.error || '')).length;
process.exit(sum.done === 0 && errosReais > 0 ? 1 : 0);
