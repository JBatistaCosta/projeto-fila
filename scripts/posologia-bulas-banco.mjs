/**
 * scripts/posologia-bulas-banco.mjs
 * Lê as bulas JÁ COLETADAS (coleção bula_texts, preenchida pela rotina diária do BulasMed e pelas bulas da Anvisa importadas)
 * e gera um relatório Markdown de posologias candidatas para a barra de comando. SOMENTE LEITURA: não grava nada no banco.
 *
 * Uso:  node scripts/posologia-bulas-banco.mjs [--limit 50] [--nome dipirona] [--saida posologias-bulas.md]
 * Credenciais: Application Default Credentials (conta de serviço do deploy), como o lote do BulasMed.
 */
import { createRequire } from 'module';
import { parseArgs } from 'util';
import { writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { values: a } = parseArgs({ options: { limit: { type: 'string', default: '50' }, nome: { type: 'string', default: '' }, saida: { type: 'string', default: 'posologias-bulas.md' } }, strict: false });
const limite = Math.max(1, Math.min(500, Number(a.limit) || 50));
const filtro = String(a.nome || '').trim().toLowerCase();

const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();
const { extrairPosologiasDeSecoes, relatorioMarkdown, frasesDe, SECAO_POSOLOGIA, TEM_DOSE, TEM_FREQ } = await import('../public/src/utils/posologiaBula.js');
const { analisarApresentacao, resumoDaAnalise } = await import('../public/src/utils/apresentacaoBula.js');

const saida = ['# Posologias lidas das bulas do banco (candidatos a conferir)', '', `Fonte: coleção bula_texts. Só leitura. Tudo "a conferir" contra a bula oficial da Anvisa.`, ''];
let lidas = 0, comAchado = 0, frases = 0, ok = 0;
// Diagnóstico das bulas sem posologia reconhecida: por que o leitor não achou nada?
const motivos = { sem_secoes: 0, sem_secao_posologia: 0, secao_vazia: 0, sem_dose: 0, dose_sem_frequencia: 0, outro: 0 };
const diag = ['# Diagnóstico: bulas sem posologia reconhecida', ''];
let ultimo = null;
const apStats = {}; const apRel = []; const apSem = [];
while (lidas < limite) {
    let q = db.collection('bula_texts').orderBy('__name__').limit(100);
    if (ultimo) q = q.startAfter(ultimo);
    const snap = await q.get();
    if (snap.empty) break;
    for (const d of snap.docs) {
        ultimo = d;
        const b = d.data();
        const nome = b.name || d.id;
        if (filtro && !String(nome).toLowerCase().includes(filtro)) continue;
        if (lidas >= limite) break;
        lidas++;
        const ach = extrairPosologiasDeSecoes(b.sections, { nome });
        {
            const secs0 = Array.isArray(b.sections) ? b.sections : [];
            const an = analisarApresentacao(nome, secs0);
            const tem = an.entradas.length;
            const un = [...new Set(an.entradas.map((e) => e.unidade_dose).filter(Boolean))].join('+') || 'sem_unidade';
            apStats[un] = (apStats[un] || 0) + 1;
            if (an.conversaoLiquida) apStats.conv_liquida = (apStats.conv_liquida || 0) + 1;
            if (tem && /gotas|gotejador|seringa|dosador|conta-gotas|\bmg\/mL/i.test(an.texto_completo + ' ' + nome)) apRel.push(`## ${nome}`, `Resumo: ${resumoDaAnalise(an) || '(vazio)'}`, `Conversão líquida: ${an.conversaoLiquida ? JSON.stringify(an.conversaoLiquida) : 'não'}`, `Texto: ${an.texto_completo.slice(0, 600)}`, '');
            else if (!tem) { const todo0 = secs0.map((x) => String(x?.text || '')).join('\n'); const oc = [...todo0.matchAll(/apresenta[çc][õo]es?|forma\s+farmac[êe]utica|cada\s+(?:comprimido|mL|c[aá]psula|gota)|embalagens?\s+(?:contendo|com)/gi)].slice(0, 3).map((o) => `  - @${o.index}/${todo0.length}: …${todo0.slice(Math.max(0, o.index - 60), o.index + 260).replace(/\n/g, '⏎')}…`); apSem.push(`- ${nome}: seções ${secs0.map((x) => String(x?.title || '').slice(0, 30)).slice(0, 8).join(' | ')}`, ...oc); }
        }
        if (!ach.length) {
            const secs = Array.isArray(b.sections) ? b.sections : [];
            const pos = secs.filter((x) => SECAO_POSOLOGIA.test(String(x?.title || '')));
            const frs = pos.flatMap((x) => frasesDe(x.text));
            const m = !secs.length ? 'sem_secoes' : !pos.length ? 'sem_secao_posologia' : !frs.length ? 'secao_vazia' : !frs.some((f) => TEM_DOSE.test(f)) ? 'sem_dose' : !frs.some((f) => TEM_DOSE.test(f) && TEM_FREQ.test(f)) ? 'dose_sem_frequencia' : 'outro';
            motivos[m]++;
            diag.push(`## ${nome} (${b.source || '?'} · ${b.audience || '?'}) — ${m}`, `Títulos das seções: ${secs.map((x) => String(x?.title || '').slice(0, 60)).slice(0, 25).join(' | ') || '(nenhuma)'}`);
            for (const x of pos.slice(0, 2)) diag.push(`Seção "${String(x.title).slice(0, 60)}" (${String(x.text || '').length} caracteres): ${String(x.text || '').replace(/\s+/g, ' ').slice(0, 700)}`);
            if (m === 'sem_secao_posologia') {
                const todo = secs.map((x) => String(x?.text || '')).join('\n');
                const ach = [...todo.matchAll(/como\s+devo\s+usar|posologia|modo\s+de\s+usar|dose\s+recomendada|quanto\s+tempo/gi)].slice(0, 4);
                diag.push(`Texto total: ${todo.length} caracteres. Ocorrências:`);
                for (const o of ach) diag.push(`- @${o.index}: …${todo.slice(Math.max(0, o.index - 80), o.index + 220).replace(/\n/g, '⏎')}…`);
                if (!ach.length) diag.push('- (nenhuma ocorrência de posologia / como devo usar)');
            }
            diag.push('');
            continue;
        }
        comAchado++; frases += ach.length; ok += ach.filter((x) => x.completo).length;
        saida.push(relatorioMarkdown(`${nome} (${b.source || '?'} · ${b.audience || '?'} · ${b.bula_date || 's/ data'})`, ach));
    }
    if (snap.size < 100) break;
}
saida.splice(3, 0, `Bulas lidas: ${lidas} · com posologia reconhecida: ${comAchado} · frases: ${frases} (OK: ${ok}, revisar: ${frases - ok}).`, '');
writeFileSync(a.saida, saida.join('\n'));
diag.splice(2, 0, `Motivos: ${JSON.stringify(motivos)}`, '');
writeFileSync('diagnostico-posologias.md', diag.join('\n'));
writeFileSync('apresentacoes.md', ['# Apresentações lidas', '', `Unidade de dose por bula: ${JSON.stringify(apStats)}`, '', ...apRel, '## Bulas sem apresentação reconhecida (amostra)', ...apSem.slice(0, 80)].join('\n'));
console.log(`Motivos: ${JSON.stringify(motivos)}`);
console.log(`Bulas lidas: ${lidas}; com posologia: ${comAchado}; frases: ${frases}; OK: ${ok}. Relatório: ${a.saida}`);
