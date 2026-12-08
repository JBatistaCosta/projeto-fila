/**
 * scripts/ligar-bulas-ativos.mjs
 * Liga cada bula da Anvisa importada (bula_texts, source = "anvisa") ao PRINCÍPIO ATIVO que o cabeçalho cita
 * (catálogo `active_catalog`), acrescentando o apelido "anvisa_ativo_<a_slug | x_slug__slug>" em `aliases`.
 * É a 2ª tentativa da barra lateral da receita (quando o registro do item não tem bula própria); sempre "a conferir".
 * Uso: node scripts/ligar-bulas-ativos.mjs [--gravar]   (sem --gravar só SIMULA e lista o que ligaria)
 */
import { createRequire } from 'module';
import { parseArgs } from 'util';
import { appendFileSync } from 'node:fs';
import { cabecalhoDaBula, ativosDoCabecalho, chaveAtivoDaBula, aliasDeAtivo } from '../public/src/utils/bulaAtivo.js';

const { values: a } = parseArgs({ options: { gravar: { type: 'boolean', default: false } }, strict: false });
const GRAVAR = !!a.gravar;
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const admin = require('firebase-admin');
admin.initializeApp({ projectId: 'fila-atendimento-472912', credential: admin.credential.applicationDefault() });
const db = admin.firestore();

const cat = (await db.collection('active_catalog').get()).docs.map((d) => d.data()).filter((e) => e.kind === 'ativo' && e.nome);
console.log(`Catálogo de ativos: ${cat.length}. ${GRAVAR ? 'GRAVANDO' : 'SIMULAÇÃO (nada é gravado)'}\n`);

const snap = await db.collection('bula_texts').where('source', '==', 'anvisa').get();
const linhas = []; let ligadas = 0, semAtivo = 0;
for (const d of snap.docs) {
    const b = d.data();
    const texto = (b.sections || []).map((s) => s.text || '').join('\n');
    const nomes = ativosDoCabecalho(cabecalhoDaBula(texto), cat);
    const chave = chaveAtivoDaBula(nomes);
    if (!chave) { semAtivo++; linhas.push(`| ${b.name || d.id} | — | nenhum ativo do catálogo no cabeçalho |`); console.log(`✗ ${b.name || d.id}: nenhum ativo do catálogo no cabeçalho`); continue; }
    const alias = aliasDeAtivo(chave);
    console.log(`${GRAVAR ? '✔' : '·'} ${b.name || d.id} → ${alias} (${nomes.join(' + ')})`);
    linhas.push(`| ${b.name || d.id} | ${nomes.join(' + ')} | ${alias} |`);
    if (GRAVAR) await d.ref.update({ aliases: admin.firestore.FieldValue.arrayUnion(alias), ativo_chave: chave, ativo_ligado_em: admin.firestore.FieldValue.serverTimestamp() });
    ligadas++;
}
console.log(`\nResumo: ${snap.size} bulas da Anvisa · ${ligadas} ligadas · ${semAtivo} sem ativo achado${GRAVAR ? '' : ' (simulação)'}`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, ['## Bulas da Anvisa × ativos', '', '| Bula | Ativo | Apelido |', '|---|---|---|', ...linhas, ''].join('\n'));
