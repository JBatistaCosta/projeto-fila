// DIAGNÓSTICO (SOMENTE LEITURA): mede, no BulasMed, bulas de injetáveis hospitalares: profissional x paciente e dose máxima. Não grava nada.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.FIREBASE_CONFIG ??= JSON.stringify({ projectId: 'fila-atendimento-472912' });
const { fetchBulasmed, splitSections } = require('../functions/bulasmedFetch.js');
const { BULASMED_INDEX, BULASMED_PREFIXO } = await import('../public/src/data/bulasmedIndex.js');
const ATIVOS = ['ceftriaxona', 'cefazolina', 'cefepima', 'ceftazidima', 'meropenem', 'imipenem', 'ampicilina', 'piperacilina', 'vancomicina', 'gentamicina', 'amicacina', 'clindamicina', 'metronidazol', 'ciprofloxacino', 'levofloxacino', 'azitromicina', 'oxacilina', 'benzilpenicilina', 'dipirona', 'paracetamol', 'cetoprofeno', 'tramadol', 'morfina', 'fentanil', 'midazolam', 'diazepam', 'haloperidol', 'dexametasona', 'hidrocortisona', 'metilprednisolona', 'ondansetrona', 'metoclopramida', 'furosemida', 'omeprazol', 'pantoprazol', 'heparina', 'enoxaparina', 'noradrenalina', 'adrenalina', 'amiodarona', 'fenitoina', 'ketamina', 'propofol'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const resumo = [];
for (const a of ATIVOS) {
    const keys = Object.keys(BULASMED_INDEX).filter((k) => k.split(' ').some((w) => w.startsWith(a))).sort((x, y) => x.length - y.length);
    const vistos = new Set(); const urls = [];
    for (const k of keys) { const u = BULASMED_PREFIXO + BULASMED_INDEX[k]; if (!vistos.has(u)) { vistos.add(u); urls.push([k, u]); } if (urls.length >= 3) break; }
    let pro = 0, pac = 0, comMax = 0; const snip = [];
    for (const [k, u] of urls) {
        try {
            const p = await fetchBulasmed(u);
            const secs = splitSections(p.text);
            if (p.audience === 'profissional') pro++; else pac++;
            const t = p.text; const re = /m[aá]xim[ao]/gi; let m; let n = 0;
            while ((m = re.exec(t)) && n < 1) {
                const ctx = t.slice(Math.max(0, m.index - 90), m.index + 130).replace(/\s+/g, ' ');
                if (/(dose|mg|g\b|ml|dia)/i.test(ctx) && /(dose|dia|mg\/kg)/i.test(ctx)) { snip.push(`[${k}|${p.audience}] ...${ctx}...`); n++; }
            }
            if (n) comMax++;
            console.log(`${a} | ${k} | ${p.audience} | ${secs.length} seções | ${t.length} car | ${p.name || ''}`);
        } catch (e) { console.log(`${a} | ${k} | ERRO ${String(e.message).slice(0, 60)}`); }
        await sleep(3000);
    }
    resumo.push(`${a}: nomes no índice ${keys.length}, lidas ${urls.length}, profissional ${pro}, paciente ${pac}, com dose máxima ${comMax}`);
    snip.slice(0, 2).forEach((s) => console.log('  ' + s));
}
console.log('\n=== RESUMO ===');
resumo.forEach((r) => console.log(r));
