/**
 * scripts/cmed-apresentacao-bulas.mjs
 * MEDIÇÃO (só leitura): das bulas de bula_texts cuja apresentação o leitor (apresentacaoBula.js) NÃO reconheceu,
 * quantas o catálogo CMED (medication_profiles) resolveria? Liga cada bula aos perfis pelo mesmo pareamento do app
 * (índice BulasMed + variantes por apresentação) e, de reserva, pelo nome. Resolve = todos os perfis ligados concordam
 * em forma + concentração (candidato "a conferir"; nada é gravado).
 * Uso: node scripts/cmed-apresentacao-bulas.mjs [--limit 500] [--saida cmed-apresentacao.md]
 */
import { createRequire } from 'module';
import { parseArgs } from 'util';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { values: a } = parseArgs({ options: { limit: { type: 'string', default: '1000' }, saida: { type: 'string', default: 'cmed-apresentacao.md' } }, strict: false });
const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();
const { analisarApresentacao } = await import('../public/src/utils/apresentacaoBula.js');
const { bulasmedUrlPorApresentacao, bulasmedKey } = await import('../public/src/utils/bulasmed.js');
const { bulaIdFromUrl } = await import('../public/src/utils/bulaLookup.js');
const { BULASMED_INDEX, BULASMED_PREFIXO } = await import('../public/src/data/bulasmedIndex.js');
const { BULASMED_VARIANTES } = await import('../public/src/data/bulasmedVariantes.js');

// perfis → bula (mesmo pareamento do lote)
const porBula = new Map(); const porNome = new Map(); let nPerfis = 0, last = null;
for (;;) {
    let q = db.collection('medication_profiles').orderBy('__name__').limit(500).select('cmed.name', 'cmed.trade_name', 'cmed.product_type', 'cmed.presentation', 'cmed.concentration', 'cmed.form', 'cmed.parsed.form_base', 'cmed.parsed.form_modifiers', 'cmed.parsed.implicit_route', 'cmed.parsed.unit_volume');
    if (last) q = q.startAfter(last);
    const s = await q.get(); if (s.empty) break;
    for (const d of s.docs) {
        nPerfis++; const c = d.get('cmed') || {};
        const nomes = c.product_type === 'generico' ? [c.name, c.trade_name] : [c.trade_name, c.name];
        const dica = [c.presentation, c.concentration, c.form, c.name].filter(Boolean).join(' ');
        const url = bulasmedUrlPorApresentacao(BULASMED_INDEX, BULASMED_VARIANTES, BULASMED_PREFIXO, nomes, dica);
        const id = url && bulaIdFromUrl(url, BULASMED_PREFIXO);
        const cand = { forma: c.parsed?.form_base || c.form || '', mods: (c.parsed?.form_modifiers || []).join(' '), conc: String(c.concentration || '').trim(), via: c.parsed?.implicit_route || '', vol: c.parsed?.unit_volume ? `${c.parsed.unit_volume.value}${c.parsed.unit_volume.unit}` : '', bruto: String(c.presentation || '').slice(0, 90) };
        if (id) (porBula.get(id) || porBula.set(id, []).get(id)).push(cand);
        const k = bulasmedKey(c.name || ''); if (k) (porNome.get(k) || porNome.set(k, []).get(k)).push(cand);
    }
    last = s.docs[s.docs.length - 1]; if (s.size < 500) break;
}
const lim = Math.max(1, Number(a.limit) || 1000);
let lidas = 0, semAp = 0; const res = { unica: 0, varias_mesma_forma: 0, formas_diferentes: 0, sem_perfil: 0 }; const via = { por_url: 0, por_nome: 0 }; const amostra = [];
let ultimo = null;
while (lidas < lim) {
    let q = db.collection('bula_texts').orderBy('__name__').limit(100); if (ultimo) q = q.startAfter(ultimo);
    const s = await q.get(); if (s.empty) break;
    for (const d of s.docs) {
        ultimo = d; if (lidas >= lim) break; lidas++;
        const b = d.data(); const nome = b.name || d.id;
        const an = analisarApresentacao(nome, Array.isArray(b.sections) ? b.sections : []);
        if (an.entradas.length) continue;
        semAp++;
        const ids = [d.id, ...(b.aliases || [])];
        let cands = ids.flatMap((i) => porBula.get(i) || []); let origem = 'por_url';
        if (!cands.length) { cands = porNome.get(bulasmedKey(nome)) || []; origem = 'por_nome'; }
        if (!cands.length) { res.sem_perfil++; amostra.push(`- ${nome}: nenhum perfil CMED ligado`); continue; }
        via[origem]++;
        const formas = new Set(cands.map((c) => c.forma).filter(Boolean));
        const concs = new Set(cands.map((c) => c.conc).filter(Boolean));
        let r;
        if (formas.size > 1) r = 'formas_diferentes'; else if (formas.size === 1 && concs.size <= 1) r = 'unica'; else r = 'varias_mesma_forma';
        res[r]++;
        if (amostra.length < 80) amostra.push(`- ${nome} [${origem}, ${cands.length} perfis] → ${r}: formas ${[...formas].join(' / ') || '?'}; conc. ${[...concs].slice(0, 6).join(' | ') || '?'}; ex.: ${cands[0].bruto}`);
    }
    if (s.size < 100) break;
}
const resumo = `Perfis CMED: ${nPerfis} · bulas lidas: ${lidas} · sem apresentação pelo texto: ${semAp} · resolvidas pelo CMED (forma e conc. únicas): ${res.unica} · várias concentrações, mesma forma: ${res.varias_mesma_forma} · formas diferentes: ${res.formas_diferentes} · sem perfil: ${res.sem_perfil} · origem do pareamento: ${JSON.stringify(via)}`;
writeFileSync(a.saida, ['# Cruzamento bula × CMED (só leitura)', '', resumo, '', ...amostra].join('\n'));
console.log(resumo);
