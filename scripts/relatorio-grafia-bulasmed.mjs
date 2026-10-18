// DIAGNÓSTICO (SOMENTE LEITURA): trechos de "dose máxima" nas bulas de injetáveis (bula_texts). Não grava nada.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();
const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ATIVOS = ['ceftriaxona', 'cefazolina', 'ampicilina', 'piperacilina', 'vancomicina', 'gentamicina', 'amicacina', 'meropenem', 'dipirona', 'paracetamol', 'cetoprofeno', 'tramadol', 'morfina', 'fentanil', 'ondansetrona', 'metoclopramida', 'furosemida', 'omeprazol', 'pantoprazol', 'dexametasona', 'hidrocortisona', 'haloperidol', 'midazolam', 'diazepam', 'fenitoina', 'ceftazidima', 'cefepima', 'ciprofloxacino', 'metronidazol', 'clindamicina'];
const snap = await db.collection('bula_texts').get();
console.log('bulas no banco:', snap.size);
const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
for (const a of ATIVOS) {
    const cand = docs.filter((d) => norm(d.name).includes(a) || (d.aliases || []).some((x) => norm(x).includes(a)));
    cand.sort((x, y) => (y.audience === 'profissional') - (x.audience === 'profissional'));
    console.log(`\n### ${a}: ${cand.length} bula(s)`);
    let shown = 0;
    for (const d of cand.slice(0, 2)) {
        for (const s of d.sections || []) {
            const t = s.text || '';
            const re = /m[aá]xim[ao]/gi; let m; let n = 0;
            while ((m = re.exec(t)) && n < 2 && shown < 3) {
                const ctx = t.slice(Math.max(0, m.index - 130), m.index + 150).replace(/\s+/g, ' ');
                if (!/(dose|mg|g\b|ml|dia)/i.test(ctx)) continue;
                console.log(`- [${d.name} | ${d.audience} | ${s.title || s.heading || ''}] ...${ctx}...`);
                n++; shown++;
            }
        }
    }
}
