/**
 * scripts/posologia-por-publico.mjs
 * MEDIÇÃO (só leitura, nada é gravado): quantas posologias o leitor reconhece em cada GRUPO de bulas (fonte × público:
 * BulasMed ou Anvisa, profissional ou paciente). Mostra bulas lidas, bulas com posologia, frases, frases "OK" (completas),
 * médias por bula e os motivos de não ter achado nada.
 * Uso: node scripts/posologia-por-publico.mjs [--limit 5000] [--saida posologia-por-publico.md]
 */
import { createRequire } from 'module';
import { parseArgs } from 'util';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { values: a } = parseArgs({ options: { limit: { type: 'string', default: '5000' }, saida: { type: 'string', default: 'posologia-por-publico.md' } }, strict: false });
const limite = Math.max(1, Number(a.limit) || 5000);
const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();
const { extrairPosologiasDeSecoes, recortePosologia, frasesDe, SECAO_POSOLOGIA, TEM_DOSE, TEM_FREQ } = await import('../public/src/utils/posologiaBula.js');

const pos0 = (secs) => recortePosologia(secs.map((x) => ({ title: String(x?.title || ''), text: String(x?.text || '') })));
const grupos = new Map();
const g = (k) => grupos.get(k) || grupos.set(k, { bulas: 0, comAchado: 0, frases: 0, ok: 0, comFaixaIdade: 0, motivos: {}, amostra: [], titulos: {}, comoUsar: 0, semOcorrencia: 0, nSem: 0, exemplos: [], exemplosRec: [] }).get(k);
let lidas = 0, ultimo = null;
while (lidas < limite) {
    let q = db.collection('bula_texts').orderBy('__name__').limit(200);
    if (ultimo) q = q.startAfter(ultimo);
    const snap = await q.get(); if (snap.empty) break;
    for (const d of snap.docs) {
        ultimo = d; if (lidas >= limite) break; lidas++;
        const b = d.data();
        const st = g(`${b.source === 'anvisa' ? 'Anvisa' : 'BulasMed'} · ${b.audience === 'paciente' ? 'paciente' : b.audience === 'profissional' ? 'profissional' : (b.audience || 'sem público')}`);
        st.bulas++;
        const secs = Array.isArray(b.sections) ? b.sections : [];
        const ach = extrairPosologiasDeSecoes(secs, { nome: b.name || d.id });
        if (ach.length) {
            st.comAchado++; st.frases += ach.length; st.ok += ach.filter((x) => x.completo).length;
            if (ach.some((x) => x.faixa)) st.comFaixaIdade++;
            if (st.amostra.length < 3) st.amostra.push(`${b.name || d.id}: ${ach.length} frase(s), ${ach.filter((x) => x.completo).length} OK`);
        } else {
            const pos = secs.filter((x) => SECAO_POSOLOGIA.test(String(x?.title || '')));
            const frs = pos.flatMap((x) => frasesDe(x.text));
            const rec = pos0(secs);
            let m = !secs.length ? 'sem_secoes' : !pos.length ? 'sem_secao_posologia' : !frs.length ? 'secao_vazia' : !frs.some((f) => TEM_DOSE.test(f)) ? 'sem_dose' : !frs.some((f) => TEM_DOSE.test(f) && TEM_FREQ.test(f)) ? 'dose_sem_frequencia' : 'outro';
            if (m === 'sem_secao_posologia' && rec.length) {
                m = 'recorte_sem_frase_reconhecida';
                if (st.exemplosRec.length < 8) st.exemplosRec.push(`${b.name || d.id}: «${rec[0].title}» ${rec[0].text.replace(/\s+/g, ' ').slice(0, 320)}`);
            }
            st.motivos[m] = (st.motivos[m] || 0) + 1;
            if (m === 'sem_secao_posologia') {
                st.nSem++;
                for (const x of secs) { const t = String(x?.title || '').replace(/^\s*\d+[.)\-\s]*/, '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 70); if (t) st.titulos[t] = (st.titulos[t] || 0) + 1; }
                const todo = secs.map((x) => String(x?.text || '')).join('\n');
                const o = todo.search(/como\s+devo\s+(?:usar|tomar)|posologia|modo\s+de\s+(?:usar|administra)|dose\s+recomendada/i);
                if (o >= 0) { st.comoUsar++; if (st.exemplos.length < 6) st.exemplos.push(`${b.name || d.id} (${secs.length} seções): …${todo.slice(Math.max(0, o - 60), o + 260).replace(/\s+/g, ' ')}…`); }
                else st.semOcorrencia++;
            }
        }
    }
    if (snap.size < 200) break;
}
const pc = (n, t) => (t ? `${((n / t) * 100).toFixed(1).replace('.', ',')}%` : '—');
const med = (n, t) => (t ? (n / t).toFixed(2).replace('.', ',') : '—');
const linhas = ['# Posologias reconhecidas por tipo de bula (só leitura)', '', `Bulas lidas: ${lidas}. "OK" = frase completa (dose + frequência) sem pendência; o resto é "revisar".`, '',
    '| Grupo | Bulas | Com posologia | Frases | Frases OK | Frases por bula (das que têm) | Com faixa de idade/peso |', '|---|---|---|---|---|---|---|'];
for (const [k, s] of [...grupos].sort((x, y) => y[1].bulas - x[1].bulas)) {
    linhas.push(`| ${k} | ${s.bulas} | ${s.comAchado} (${pc(s.comAchado, s.bulas)}) | ${s.frases} | ${s.ok} (${pc(s.ok, s.frases)}) | ${med(s.frases, s.comAchado)} | ${s.comFaixaIdade} (${pc(s.comFaixaIdade, s.comAchado)}) |`);
}
linhas.push('', '## Por que não achou (bulas sem posologia)', '');
for (const [k, s] of grupos) linhas.push(`- **${k}**: ${Object.entries(s.motivos).map(([m, n]) => `${m}=${n}`).join(', ') || 'nenhuma'}`);
linhas.push('', '## Bulas sem seção de posologia: o que há dentro', '');
for (const [k, s] of grupos) {
    if (!s.nSem) continue;
    linhas.push(`### ${k}: ${s.nSem} bulas`, `- Com a expressão "como devo usar/posologia/modo de usar" em algum ponto do texto: ${s.comoUsar}; sem nenhuma ocorrência: ${s.semOcorrencia}.`, '- Títulos de seção mais comuns:');
    for (const [t, n] of Object.entries(s.titulos).sort((x, y) => y[1] - x[1]).slice(0, 25)) linhas.push(`  - ${t}: ${n}`);
    linhas.push('- Recorte achado mas sem frase reconhecida (exemplos):'); for (const e of s.exemplosRec) linhas.push(`  - ${e}`);
    linhas.push('- Exemplos de trechos:'); for (const e of s.exemplos) linhas.push(`  - ${e}`);
}
linhas.push('', '## Exemplos', '');
for (const [k, s] of grupos) linhas.push(`- **${k}**: ${s.amostra.join(' · ') || '—'}`);
writeFileSync(a.saida, linhas.join('\n') + '\n');
console.log(linhas.join('\n'));
