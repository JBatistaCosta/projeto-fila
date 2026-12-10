// src/ui/RelatorioClinicaView.js — aba "Relatórios" (só administrador). Funções puras (string).
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { paginar } from '../utils/paginacao.js';
import { diaBR } from '../utils/clinicaAgenda.js';
import { fmtMin, fmtPct } from '../utils/relatorioClinica.js';

export const PERIODOS = [{ dias: 7, rotulo: '7 dias' }, { dias: 30, rotulo: '30 dias' }, { dias: 90, rotulo: '90 dias' }];

const kpi = (valor, rotulo, dica = '', tom = '') => `<div class="rl-kpi ${tom}"><b>${valor}</b><span>${esc(rotulo)}</span>${dica ? `<small>${esc(dica)}</small>` : ''}</div>`;
const barra = (v, max) => `<span class="rl-barra"><i style="width:${max ? Math.round((v / max) * 100) : 0}%"></i></span>`;

function tabela(titulo, linhas, { vazio = 'Sem dados no período.', pagina = 1, idPag = '' } = {}) {
    const pg = paginar(linhas, pagina);
    const max = Math.max(0, ...linhas.map((l) => l.total));
    const corpo = pg.itens.map((l) => `<tr><td>${esc(l.chave)}</td><td class="rl-num">${l.total}${barra(l.total, max)}</td><td class="rl-num">${l.atendidos}</td><td class="rl-num">${l.faltas} <small>${fmtPct(l.taxaFalta)}</small></td><td class="rl-num">${fmtMin(l.esperaMedia)}</td></tr>`).join('');
    const nav = pg.paginas > 1 ? `<div class="linhas"><button class="btn" data-pag-rel="${idPag}:${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button><span class="ajuda">${pg.de}–${pg.ate} de ${pg.total}</span><button class="btn" data-pag-rel="${idPag}:${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button></div>` : '';
    return `<h3 class="ag-sub">${esc(titulo)}</h3>${linhas.length ? `<div class="rl-rolagem"><table class="rl-tab"><thead><tr><th>${esc(titulo.replace(/^Por /, ''))}</th><th class="rl-num">Total</th><th class="rl-num">Atendidos</th><th class="rl-num">Faltas</th><th class="rl-num">Espera média</th></tr></thead><tbody>${corpo}</tbody></table></div>${nav}` : `<p class="ag-vazio">${esc(vazio)}</p>`}`;
}

export function htmlRelatorio({ resumo, dias = 30, de = '', ate = '', paginas = {} }) {
    const r = resumo;
    const botoes = PERIODOS.map((p) => `<button type="button" class="at-chip" data-periodo="${p.dias}" aria-pressed="${p.dias === dias}">${esc(p.rotulo)}</button>`).join('');
    const maxDia = Math.max(0, ...r.porDia.map((d) => d.total));
    const serie = r.porDia.length ? `<div class="rl-serie" role="img" aria-label="Atendimentos por dia">${r.porDia.map((d) => `<span title="${esc(diaBR(d.dia))}: ${d.total} (${d.atendidos} atendidos, ${d.faltas} faltas)"><i style="height:${maxDia ? Math.max(4, Math.round((d.total / maxDia) * 100)) : 4}%"></i></span>`).join('')}</div><div class="rl-serie-leg"><span>${esc(diaBR(r.porDia[0].dia))}</span><span>${esc(diaBR(r.porDia[r.porDia.length - 1].dia))}</span></div>` : '';
    return `<div class="card"><h2>Relatórios</h2>
        <div class="at-perfis" role="group" aria-label="Período">${botoes}</div>
        <p class="ajuda" style="margin:0 0 10px">${esc(diaBR(de))} a ${esc(diaBR(ate))}. Só números: nenhum nome de paciente aparece aqui.</p>
        ${r.total ? '' : '<p class="ag-vazio">Nenhum atendimento neste período.</p>'}
        <div class="rl-kpis">
            ${kpi(r.total, 'atendimentos', 'sem os remarcados')}
            ${kpi(r.atendidos, 'atendidos')}
            ${kpi(fmtPct(r.taxaFalta), 'taxa de falta', `${r.faltas} falta${r.faltas === 1 ? '' : 's'}`, r.taxaFalta >= 20 ? 'rl-alerta' : '')}
            ${kpi(fmtPct(r.taxaCancelamento), 'cancelados', `${r.cancelados} no período`)}
            ${kpi(r.encaixes, 'encaixes', fmtPct(r.pctEncaixe) + ' do total')}
            ${kpi(fmtMin(r.espera.media), 'espera média', r.espera.amostra ? `mediana ${fmtMin(r.espera.mediana)} · ${fmtPct(r.espera.acima30)} acima de 30 min` : 'sem dados de espera ainda', r.espera.media > 30 ? 'rl-alerta' : '')}
        </div>
        ${serie ? `<h3 class="ag-sub">Atendimentos por dia</h3>${serie}` : ''}
        ${tabela('Por profissional', r.porProfissional, { pagina: paginas.prof, idPag: 'prof' })}
        ${tabela('Por especialidade', r.porEspecialidade, { pagina: paginas.esp, idPag: 'esp' })}
        ${tabela('Por tipo', r.porTipo, { pagina: paginas.tipo, idPag: 'tipo' })}
        <p class="ajuda" style="margin-top:12px">Taxa de falta = faltas ÷ (atendidos + faltas). Espera = da confirmação da presença até ser chamado; só conta atendimentos feitos depois desta função existir.</p></div>`;
}
