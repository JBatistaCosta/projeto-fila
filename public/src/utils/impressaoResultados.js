// Impressão do histórico de exames do paciente (aba Resultados): tabela exame × data, com filtro de exames e de intervalo de datas.
// Funções puras (devolvem dados/HTML); nada é gravado. Alertas ↑/↓ só informam "fora da referência" (nunca conduta).
// Docs: docs/resultados-laboratoriais-plano.md ("Imprimir histórico").
import { acharExame, dataBR, textoIdadeCompleta, ESTADOS } from './resultadosLab.js';
import { escapeHtml as esc } from './escapeHtml.js';

export const grupoDaLinha = (l) => acharExame(l.exameId)?.grupo || 'Outros exames';
export const COLUNAS_POR_FOLHA = 9;

/** Linhas da tabela como opções do filtro (uma por exame+unidade), na ordem da tabela, com quantas coletas têm resultado. */
export const opcoesDeExames = (tabela) => tabela.linhas.map((l) => ({ chave: l.chave, nome: l.nome, unidade: l.unidade, grupo: grupoDaLinha(l), n: l.celulas.filter(Boolean).length }));

/** Datas ISO dentro do intervalo (`de`/`ate` vazios = sem limite; `de` > `ate` é trocado). */
export function dentroDoIntervalo(data, de = '', ate = '') {
    let a = /^\d{4}-\d{2}-\d{2}$/.test(de) ? de : '', b = /^\d{4}-\d{2}-\d{2}$/.test(ate) ? ate : '';
    if (a && b && a > b) [a, b] = [b, a];
    return !!data && (!a || data >= a) && (!b || data <= b);
}

/**
 * Tabela só com as coletas do intervalo e os exames escolhidos (`chaves` = conjunto de chaves de linha; null = todos).
 * Exame sem nenhum resultado no intervalo sai da tabela.
 */
export function filtrarParaImpressao(tabela, { chaves = null, de = '', ate = '' } = {}) {
    const idx = tabela.datas.map((d, i) => i).filter((i) => dentroDoIntervalo(tabela.datas[i], de, ate));
    const linhas = tabela.linhas
        .filter((l) => !chaves || chaves.has(l.chave))
        .map((l) => ({ ...l, celulas: idx.map((i) => l.celulas[i]) }))
        .filter((l) => l.celulas.some(Boolean));
    return { datas: idx.map((i) => tabela.datas[i]), coletas: idx.map((i) => tabela.coletas[i]), linhas };
}

const MARCA = { acima: ['↑', 'acima da referência'], abaixo: ['↓', 'abaixo da referência'] };
const ultimaRef = (l) => { for (let i = l.celulas.length - 1; i >= 0; i--) { const c = l.celulas[i]; if (c?.refTexto) return c; } return null; };

/** Texto do filtro aplicado ("Período: 01/11/2026 a 10/12/2026 · 12 exames · 5 coletas"). */
export function resumoDoFiltro(tabela, { de = '', ate = '', todosExames = true } = {}) {
    const periodo = de || ate ? `Período: ${de ? dataBR(de) : 'início'} a ${ate ? dataBR(ate) : 'hoje'}` : 'Todo o período';
    return `${periodo} · ${tabela.linhas.length} exame(s)${todosExames ? '' : ' escolhido(s)'} · ${tabela.datas.length} coleta(s)`;
}

/** Página para imprimir (A4 paisagem). `tabela` já filtrada. */
export function htmlImpressaoHistorico({ paciente = {}, tabela, referencia = true, refInterna = false, emitidoEm = '', filtro = '' } = {}) {
    const blocos = [];
    for (let i = 0; i < Math.max(tabela.datas.length, 1); i += COLUNAS_POR_FOLHA) blocos.push(tabela.datas.map((_, k) => k).slice(i, i + COLUNAS_POR_FOLHA));
    const grupos = [...new Set(tabela.linhas.map(grupoDaLinha))];
    const cabCelula = (i) => {
        const c = tabela.coletas[i] || {};
        const extra = [c.identificacao ? `ID ${c.identificacao}` : '', c.laboratorio || ''].filter(Boolean).join(' · ');
        const idade = paciente.nascimento ? textoIdadeCompleta(paciente.nascimento, tabela.datas[i]) : '';
        return `<th class="d">${esc(dataBR(tabela.datas[i]))}${idade ? `<div class="m">${esc(idade)}</div>` : ''}${extra ? `<div class="m">${esc(extra)}</div>` : ''}</th>`;
    };
    const corpo = (cols) => grupos.map((g) => {
        const ls = tabela.linhas.filter((l) => grupoDaLinha(l) === g);
        return `<tr class="g"><td colspan="${cols.length + 3}">${esc(g)}</td></tr>` + ls.map((l) => {
            const ref = ultimaRef(l);
            return `<tr><td class="n">${esc(l.nome)}</td><td class="u">${esc(l.unidade)}</td>${cols.map((i) => {
                const c = l.celulas[i];
                if (!c) return '<td class="v vazio">—</td>';
                const m = MARCA[c.estado];
                return `<td class="v${m ? ' fora' : ''}">${esc(c.texto)}${c.complemento ? '<sup>+</sup>' : ''}${m ? ` <span title="${esc(ESTADOS[c.estado] || m[1])}">${m[0]}</span>` : ''}</td>`;
            }).join('')}<td class="r">${ref && (referencia || (refInterna && ref.refFonte === 'interna')) ? `${esc(ref.refTexto)}${ref.refFonte === 'interna' ? ' <i>(interna)</i>' : ''}` : ''}</td></tr>`;
        }).join('');
    }).join('');
    const compl = [...new Set(tabela.linhas.flatMap((l) => l.celulas.filter((c) => c?.complemento).map((c) => `${l.nome}: ${c.complemento}`)))];
    const tabelas = blocos.map((cols, b) => `<table${b ? ' class="nova"' : ''}><thead><tr><th class="n">Exame</th><th class="u">Unid.</th>${cols.map(cabCelula).join('')}<th class="r">${referencia || refInterna ? `Referência (${refInterna ? 'laboratório ou interna' : 'laboratório'}, mais recente)` : ''}</th></tr></thead><tbody>${corpo(cols)}</tbody></table>`).join('');
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Histórico de exames</title>
<style>
@page { size: A4 landscape; margin: 9mm; }
* { box-sizing: border-box; }
body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; font-size: 9pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1 { font-size: 14pt; margin: 0 0 1mm; } .sub { color: #333; margin-bottom: 3mm; font-size: 8.5pt; }
table { width: 100%; border-collapse: collapse; margin-bottom: 4mm; }
table.nova { break-before: page; }
thead { display: table-header-group; }
th, td { border: 1px solid #bbb; padding: 1.2mm 1.6mm; vertical-align: top; }
th { background: #e5e7eb; font-size: 8.5pt; text-align: left; } th.d, td.v { text-align: right; white-space: nowrap; } .m { font-weight: 400; font-size: 7pt; color: #444; }
td.n { font-weight: 600; } td.u { color: #444; white-space: nowrap; } td.r { font-size: 8pt; color: #333; }
tr { break-inside: avoid; } tr.g td { background: #f1f5f9; font-weight: 700; font-size: 8.5pt; break-after: avoid; }
td.vazio { color: #999; text-align: center; } td.fora { font-weight: 700; }
.nota { font-size: 7.5pt; color: #333; margin-top: 2mm; }
</style></head><body>
<h1>Histórico de exames laboratoriais</h1>
<div class="sub"><b>${esc(paciente.nome || '')}</b>${paciente.nascimento ? ` · nascimento ${esc(dataBR(paciente.nascimento))}` : ''}${paciente.sexo ? ` · sexo ${esc(paciente.sexo)}` : ''}<br>${esc(filtro)}${refInterna ? ' · inclui referências internas do sistema (a conferir)' : ''}${emitidoEm ? ` · emitido em ${esc(emitidoEm)}` : ''}</div>
${tabela.linhas.length ? tabelas : '<p>Nenhum resultado no filtro escolhido.</p>'}
<div class="nota">↑ e ↓ apenas informam que o valor está fora da referência registrada (do laboratório${refInterna ? '; "interna" = referência do sistema por sexo e idade, <b>a conferir</b>, usada quando o resultado não traz a do laboratório' : ''}). Não são conduta nem diagnóstico. “—” = exame não feito nessa coleta.${compl.length ? `<br>+ Complementos: ${esc(compl.join(' | '))}` : ''}</div>
</body></html>`;
}
