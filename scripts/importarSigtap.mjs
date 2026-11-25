#!/usr/bin/env node
// Importa a Tabela SIGTAP (Tabela Unificada do SUS) baixada À MÃO do site do DATASUS e gera
// public/src/data/sigtapExames.js com a situação de cada procedimento SUS usado no catálogo de exames
// (se exige APAC, valores, se ainda existe). Sem rede: só lê a pasta do .zip extraído.
//
// Uso:  node scripts/importarSigtap.mjs <pasta-do-zip-extraido> [saida.js]
// Veja docs/sigtap-atualizacao-mensal.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Lê o arquivo de layout (Coluna,Tamanho,Inicio,Fim,Tipo) e devolve { COLUNA: [inicio0, fim] }. */
export function lerLayout(texto) {
  const cols = {};
  for (const linha of texto.split(/\r?\n/).slice(1)) {
    const p = linha.split(',').map((s) => s.trim());
    if (p.length < 4 || !/^\d+$/.test(p[2]) || !/^\d+$/.test(p[3])) continue;
    cols[p[0].toUpperCase()] = [Number(p[2]) - 1, Number(p[3])];
  }
  return cols;
}

/** Lê um arquivo de largura fixa (ISO-8859-1) usando o layout. */
export function lerTabela(dir, nome) {
  const lay = lerLayout(fs.readFileSync(path.join(dir, `${nome}_layout.txt`), 'latin1'));
  const linhas = fs.readFileSync(path.join(dir, `${nome}.txt`), 'latin1').split(/\r?\n/).filter(Boolean);
  return linhas.map((l) => Object.fromEntries(Object.entries(lay).map(([c, [a, b]]) => [c, l.slice(a, b).trim()])));
}

const dinheiro = (v) => (v === '' ? 0 : Number(v) / 100); // SIGTAP guarda valores em centavos, sem vírgula

/** APAC = forma de registro 02 (principal) ou 03 (secundário) em tb_registro. */
export function montarInfo({ procedimentos, registros, relacoes, codigos }) {
  const nomeReg = Object.fromEntries(registros.map((r) => [r.CO_REGISTRO, r.NO_REGISTRO]));
  const regPorProc = {};
  for (const r of relacoes) (regPorProc[r.CO_PROCEDIMENTO] ||= []).push(r.CO_REGISTRO);
  const porCod = Object.fromEntries(procedimentos.map((p) => [p.CO_PROCEDIMENTO, p]));
  const info = {}, sumiram = [];
  for (const cod of codigos) {
    const p = porCod[cod];
    if (!p) { sumiram.push(cod); continue; }
    const regs = (regPorProc[cod] || []).sort();
    info[cod] = {
      n: p.NO_PROCEDIMENTO,
      apac: regs.some((r) => /APAC/i.test(nomeReg[r] || '')),
      reg: regs.map((r) => nomeReg[r] || r),
      sa: dinheiro(p.VL_SA), sh: dinheiro(p.VL_SH), sp: dinheiro(p.VL_SP),
    };
  }
  return { info, sumiram };
}

export function codigosDoCatalogo() {
  const cods = new Set();
  for (const f of ['examesLabTuss.js', 'examesImagemTuss.js']) {
    const t = fs.readFileSync(path.join(RAIZ, 'public/src/data', f), 'utf8');
    for (const m of t.matchAll(/"(\d{10})"/g)) cods.add(m[1]);
  }
  return [...cods].sort();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) { console.error('Uso: node scripts/importarSigtap.mjs <pasta-do-zip-extraido> [saida.js]'); process.exit(1); }
  const saida = process.argv[3] || path.join(RAIZ, 'public/src/data/sigtapExames.js');
  const procedimentos = lerTabela(dir, 'tb_procedimento');
  const competencia = procedimentos[0]?.DT_COMPETENCIA || '';
  const { info, sumiram } = montarInfo({
    procedimentos, registros: lerTabela(dir, 'tb_registro'),
    relacoes: lerTabela(dir, 'rl_procedimento_registro'), codigos: codigosDoCatalogo(),
  });
  const js = `// GERADO por scripts/importarSigtap.mjs a partir da Tabela SIGTAP (DATASUS). Não editar à mão.\n`
    + `// n = nome no SIGTAP; apac = tem forma de registro APAC; reg = formas de registro; sa/sh/sp = valores (R$).\n`
    + `export const SIGTAP_COMPETENCIA = ${JSON.stringify(competencia)}; // AAAAMM\n`
    + `export const SIGTAP_INFO = ${JSON.stringify(info, null, 1)};\n`
    + `export const SIGTAP_SUMIRAM = ${JSON.stringify(sumiram)}; // códigos do catálogo que não existem mais nesta competência\n`;
  fs.writeFileSync(saida, js);
  console.log(`Competência ${competencia}: ${Object.keys(info).length} procedimentos, ${Object.values(info).filter((i) => i.apac).length} com APAC.`);
  if (sumiram.length) console.warn(`ATENÇÃO: ${sumiram.length} código(s) do catálogo não existem mais no SIGTAP (primeiros 20): ${sumiram.slice(0, 20).join(', ')}`);
}
