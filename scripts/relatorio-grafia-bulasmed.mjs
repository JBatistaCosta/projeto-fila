// DIAGNÓSTICO (SOMENTE LEITURA): princípios ativos e associações distintos a partir de regexmed.ativos. Não grava nada.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();
const chave = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
let last = null, total = 0, ativos = 0, semAtivos = 0, inativos = 0;
const unicos = {}, assoc = {}, porTipo = {}, tamanhos = {};
for (;;) {
    let q = db.collection('medication_profiles').orderBy('__name__').limit(1000).select('regexmed.ativos', 'regexmed.status', 'regexmed.ativos_origem');
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    if (snap.empty) break;
    for (const d of snap.docs) {
        total += 1;
        if (d.get('regexmed.status') === 'inactive') { inativos += 1; continue; }
        const at = (d.get('regexmed.ativos') || []).filter((a) => a.tipo !== 'veiculo');
        if (!at.length) { semAtivos += 1; continue; }
        ativos += 1;
        tamanhos[at.length] = (tamanhos[at.length] || 0) + 1;
        const nomes = at.map((a) => a.nome);
        for (const a of at) {
            const k = chave(a.nome);
            const u = unicos[k] || (unicos[k] = { nome: a.nome, n: 0, sais: new Set(), tipo: a.tipo });
            u.n += 1; if (a.sal) u.sais.add(a.sal);
            porTipo[a.tipo] = (porTipo[a.tipo] || 0) + 1;
        }
        if (nomes.length > 1) { const k = nomes.map(chave).sort().join(' + '); const x = assoc[k] || (assoc[k] = { nome: nomes.join(' + '), n: 0 }); x.n += 1; }
    }
    last = snap.docs[snap.docs.length - 1];
    if (snap.size < 1000) break;
}
const lista = Object.values(unicos).sort((a, b) => b.n - a.n);
const assocLista = Object.values(assoc).sort((a, b) => b.n - a.n);
console.log(JSON.stringify({ total, inativos, perfis_com_ativos: ativos, perfis_sem_ativos: semAtivos, ativos_distintos: lista.length, associacoes_distintas: assocLista.length, porTipo, tamanhos }));
console.log('Top30 ativos:', JSON.stringify(lista.slice(0, 30).map((x) => [x.nome, x.n, x.sais.size])));
console.log('Top20 associacoes:', JSON.stringify(assocLista.slice(0, 20).map((x) => [x.nome, x.n])));
console.log('Ativos em 1 so perfil:', lista.filter((x) => x.n === 1).length, '| em 2-5:', lista.filter((x) => x.n >= 2 && x.n <= 5).length, '| >5:', lista.filter((x) => x.n > 5).length);
fs.writeFileSync('relatorio-grafia-bulasmed.csv', 'ok\n');
