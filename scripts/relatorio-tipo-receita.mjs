// Gera docs/receita-tipo-por-substancia.md: tipo de receita de cada substância das listas A1..C5 (Portaria 344/98)
// ANTES (só a tarja da CMED: "Tarja Vermelha" = receituário simples) e DEPOIS (lista pelo princípio ativo).
// Uso: node scripts/relatorio-tipo-receita.mjs
import fs from 'node:fs';
import { PORTARIA_344 } from '../public/src/data/portaria344.js';
import { resolveControlType, getTipoReceita, getListaCode } from '../public/src/utils/controlType.js';

const antes = getTipoReceita('Tarja Vermelha').label;
const linhas = [];
const porTipo = {};
for (const [lista, nomes] of Object.entries(PORTARIA_344.listas)) {
    for (const nome of nomes) {
        const ct = resolveControlType({ name: nome, control_type: 'Tarja Vermelha', form: 'Comprimido' });
        const depois = getTipoReceita(ct).label;
        const efetiva = getListaCode(ct) || '(sem fallback)';
        linhas.push({ nome, lista, efetiva, depois });
        porTipo[depois] = (porTipo[depois] || 0) + 1;
    }
}
const mudou = linhas.filter(l => l.depois !== antes);
let md = `# Tipo de receita por substância (Portaria 344/98)\n\n`;
md += `Fonte: Anexo I da Portaria SVS/MS nº 344/98, atualizado pela **${PORTARIA_344.norma}** (${PORTARIA_344.data}). `;
md += `As listas mudam por RDC da Anvisa: conferir a versão vigente e regenerar (\`scripts/gerar-listas-portaria344.py\`).\n\n`;
md += `**Antes:** a tabela CMED só traz a tarja; uma substância marcada "Tarja Vermelha" saía como **${antes}**.\n`;
md += `**Depois:** o princípio ativo completa a lista (A1, B2, C1...) e o tipo de receita segue a lista.\n\n`;
md += `Resumo (substâncias das listas A1–C5 que, com "Tarja Vermelha" na CMED, mudam de tipo): ${mudou.length} de ${linhas.length}.\n\n`;
md += Object.entries(porTipo).map(([k, v]) => `- ${k}: ${v}`).join('\n') + '\n\n';
md += `Observação: tramadol, codeína e afins (lista A2) ficam como C1 — o Adendo da A2 manda Receita de Controle Especial para doses até 100 mg por unidade (nalbufina até 10 mg); acima disso valeria a Notificação A.\n\n`;
md += `| Substância (Portaria 344) | Lista oficial | Antes | Depois |\n|---|---|---|---|\n`;
for (const l of linhas) md += `| ${l.nome} | ${l.lista} | ${antes} | **${l.depois}** (${l.efetiva}) |\n`;
fs.writeFileSync('docs/receita-tipo-por-substancia.md', md);
console.log(`${mudou.length}/${linhas.length} mudam`, porTipo);
