// Gera docs/calculadoras-links.md: tabela com o endereço público de cada calculadora (calculadoras.html#codigo).
// Uso: node scripts/gerar-links-calculadoras.mjs [https://endereco-do-site]   (sem argumento, usa só o caminho relativo)
import fs from 'node:fs';
import { CALCULADORAS, ESPECIALIDADES } from '../public/src/data/calculadoras/index.js';

const base = (process.argv[2] || '').replace(/\/$/, '');
const esp = (c) => (c.especialidades || []).map((e) => ESPECIALIDADES[e] || e).join(', ');
const linhas = [...CALCULADORAS].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((c) => `| ${c.nome} | ${esp(c)} | \`${c.id}\` | ${base}/c/${c.id} |`);
const md = `# Endereços das calculadoras (página pública)

GERADO por \`scripts/gerar-links-calculadoras.mjs\` (não editar à mão). ${CALCULADORAS.length} calculadoras. Cada uma abre direto no **link curto /c/código** (regra \`/c/**\` do firebase.json; o formato antigo calculadoras.html#código também continua valendo); a página é aberta ao público (sem login, sem Firebase), mas não tem busca de paciente. O código (\`id\`) nunca muda; se uma calculadora for renomeada, o link continua valendo.

| Calculadora | Especialidade | Código | Link |
|---|---|---|---|
${linhas.join('\n')}
`;
fs.writeFileSync(new URL('../docs/calculadoras-links.md', import.meta.url), md);
console.log('gravado docs/calculadoras-links.md');
