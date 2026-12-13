// Gera docs/resultados-referencias-cobertura.md: para CADA exame do catálogo, o que existe na tabela de referências internas e por que não há.
// Uso: node scripts/gerar-cobertura-referencias.mjs  (rode de novo ao mudar data/referenciasLab.js ou esta lista de motivos)
import { writeFileSync } from 'node:fs';
import { EXAMES_RESULTADO } from '../public/src/data/examesResultado.js';
import { REFERENCIAS_INTERNAS } from '../public/src/data/referenciasLab.js';
import { TUSS_POR_EXAME } from '../public/src/data/examesResultadoTuss.js';

const DECISAO = {
    'col-total': 'Meta/limite vem da diretriz SBC; 2017 (SciELO) traz o valor só em imagem; 2025 só em fonte secundária. Faixa populacional PNS lida, não usada (população não é meta).',
    hdl: 'Diretriz SBC 2017 (texto): baixo se <40 mg/dL em homens e <50 em mulheres. Não ligado: a diretriz 2025 pode ter mudado; falta o texto de 2025.',
    ldl: 'Meta depende do risco (SBC): já nas calculadoras de risco cardiovascular. Não é faixa única.',
    'nao-hdl': 'Meta por risco (SBC 2017: <80/<100/<130/<160): vem das calculadoras; não é faixa única.',
    tg: 'SBC 2017 (texto): ≥150 mg/dL em jejum ou ≥175 sem jejum. A tela não registra jejum: não ligado.',
    glicemia: 'Limites de decisão da Diretriz SBD (jejum, TOTG): estão nas calculadoras de diabetes, não como faixa normal.',
    hba1c: 'Limites de decisão da SBD nas calculadoras. Faixa populacional PNS lida (Szwarcwald 2019), não usada.',
    tfg: 'Categorias G1 a G5 do KDIGO 2024 (Tabela 2, p. S137) lidas, mas G1/G2 não são "doença" sem marcador de lesão: não ligado como alerta.',
};
const QUALITATIVO = 'Qualitativo (reagente, cruzes, aspecto…): sem faixa numérica; respostas em lista.';
const SEM_FONTE = 'Sem fonte aberta lida ainda.';
const PEDIATRIA = ' Pediatria: nenhuma tabela aberta lida (CALIPER é por analisador e o banco é interativo; nenhum estudo brasileiro aberto encontrado). Falta também o campo de idade em meses/dias.';

const linhas = EXAMES_RESULTADO.map((e) => {
    const rs = REFERENCIAS_INTERNAS.filter((r) => r.exameId === e.id);
    let sit;
    if (rs.length) sit = `**Na tabela**: ${rs.length} linha(s), fonte(s) ${[...new Set(rs.map((r) => r.fonteId))].join(', ')}, status ${[...new Set(rs.map((r) => r.status))].join('/')}. Só adultos (18+).${PEDIATRIA}`;
    else if (DECISAO[e.id]) sit = DECISAO[e.id];
    else if (e.tipo !== 'num') sit = QUALITATIVO;
    else sit = SEM_FONTE + (e.grupo === 'Hemograma' && ['bast', 'seg', 'reti', 'vhs'].includes(e.id) ? ' A fonte PNS não traz este item (bastões, segmentados e neutrófilos totais, reticulócitos, VHS).' : '');
    const t = TUSS_POR_EXAME[e.id];
    const tuss = t ? `${t.c.join(' / ')}${t.t === 'pacote' ? ' (pedido)' : ''}` : 'sem item equivalente';
    return `| ${e.grupo} | ${e.nome} (${e.unidades[0] || '-'}) | ${tuss} | ${sit} |`;
});
const n = (f) => EXAMES_RESULTADO.filter(f).length;
const comTabela = new Set(REFERENCIAS_INTERNAS.map((r) => r.exameId)).size;
const texto = `# Cobertura das referências internas por exame

Gerado por \`scripts/gerar-cobertura-referencias.mjs\` (não editar à mão). Método e fontes: docs/resultados-referencias-internas.md.

- Exames no catálogo: **${EXAMES_RESULTADO.length}** (numéricos: ${n((e) => e.tipo === 'num')}; qualitativos/texto: ${n((e) => e.tipo !== 'num')}).
- Com linha na tabela interna: **${comTabela}** (${REFERENCIAS_INTERNAS.length} linhas, todas "a conferir").
- Ligados ao TUSS: **${EXAMES_RESULTADO.filter((e) => TUSS_POR_EXAME[e.id]).length}** (os demais não têm item equivalente). A busca da aba Resultados acha qualquer um dos 1.558 itens de laboratório do TUSS.
- Pediátricos: **nenhum** (ver motivo abaixo).

| Grupo | Exame (unidade) | TUSS | Situação |
|---|---|---|---|
${linhas.join('\n')}
`;
writeFileSync(new URL('../docs/resultados-referencias-cobertura.md', import.meta.url), texto);
console.log('ok', EXAMES_RESULTADO.length, comTabela, REFERENCIAS_INTERNAS.length);
