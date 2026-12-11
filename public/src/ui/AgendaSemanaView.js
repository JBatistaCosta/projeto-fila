// src/ui/AgendaSemanaView.js — agenda semanal em grade (Segunda a Domingo). Função pura (string).
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { ROTULO_TIPO, ROTULO_SITUACAO, COR_SITUACAO, hhmm, ehHoje } from '../utils/clinicaAgenda.js';
import { diasDaSemana, faixaDeHoras, distribuirFaixas } from '../utils/clinicaSemana.js';

const NOMES_DIA = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
export const ALTURA_HORA = 52;   // px por hora
const curto = (n) => { const p = String(n || 'Paciente').trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0]; };

export function htmlAgendaSemana({ dia, agendamentos = [], nomes = {}, expediente = {}, profissionais = [], filtroProf = '', rec = false, hoje = new Date() }) {
    const dias = diasDaSemana(dia);
    const visiveis = agendamentos.filter((a) => (!filtroProf || a.profissionalUid === filtroProf) && !['cancelado', 'remarcado'].includes(a.situacao));
    const { de, ate } = faixaDeHoras(visiveis, expediente);
    const altura = (ate - de) * ALTURA_HORA;
    const horas = Array.from({ length: ate - de }, (_, i) => `<div class="sm-hora" style="height:${ALTURA_HORA}px">${String(de + i).padStart(2, '0')}h</div>`).join('');
    const colunas = dias.map((d, i) => {
        const doDia = visiveis.filter((a) => a.dia === d);
        const marcados = doDia.filter((a) => !a.semHorario && Number.isFinite(a.inicioMin));
        const encaixes = doDia.length - marcados.length;
        const blocos = distribuirFaixas(marcados).map(({ a, faixa, faixas }) => {
            const topo = ((a.inicioMin - de * 60) / 60) * ALTURA_HORA, alt = Math.max(24, ((a.duracaoMin || 20) / 60) * ALTURA_HORA - 2);
            return `<div class="sm-bloco" style="top:${topo}px;height:${alt}px;left:${(faixa / faixas) * 100}%;width:${100 / faixas}%;border-left-color:${COR_SITUACAO[a.situacao] || '#475569'}" title="${esc(hhmm(a.inicioMin))} · ${esc(a.pacienteNome || 'Paciente')} · ${esc(ROTULO_TIPO[a.tipo] || a.tipo)} · ${esc(nomes[a.profissionalUid] || '')} · ${esc(ROTULO_SITUACAO[a.situacao] || a.situacao)}"><b>${esc(hhmm(a.inicioMin))}</b> ${esc(curto(a.pacienteNome))}<small>${esc(curto(nomes[a.profissionalUid] || ''))}</small></div>`;
        }).join('');
        const ehH = ehHoje(d, hoje);
        return `<div class="sm-col${ehH ? ' sm-hoje' : ''}"><button type="button" class="sm-cab" data-ir-dia="${d}" aria-label="Abrir ${esc(NOMES_DIA[i])} ${d.slice(8)}/${d.slice(5, 7)}"><span>${NOMES_DIA[i]}</span><b>${d.slice(8)}</b>${encaixes ? `<small>${encaixes} encaixe${encaixes === 1 ? '' : 's'}</small>` : ''}</button><div class="sm-corpo" style="height:${altura}px">${blocos}</div></div>`;
    }).join('');
    const ini = dias[0], fim = dias[6];
    return `<div class="card"><h2>Agenda</h2>
        <div class="linhas" style="align-items:center">
            ${htmlAlternarVisao('semana')}
            <button class="btn" id="ag-ontem" aria-label="Semana anterior">‹</button>
            <b class="sm-titulo">${ini.slice(8)}/${ini.slice(5, 7)} a ${fim.slice(8)}/${fim.slice(5, 7)}/${fim.slice(0, 4)}</b>
            <button class="btn" id="ag-amanha" aria-label="Próxima semana">›</button>
            ${dias.some((d) => ehHoje(d, hoje)) ? '<b style="font-size:12px;color:#15803d">Esta semana</b>' : '<button class="btn" id="ag-hoje">Ir para esta semana</button>'}
        </div>
        ${profissionais.length > 1 ? `<label class="eq-campo" style="max-width:280px">Profissional<select id="sm-prof"><option value="">Todos</option>${profissionais.map((m) => `<option value="${esc(m.uid)}" ${m.uid === filtroProf ? 'selected' : ''}>${esc(m.nome || m.email || m.uid)}</option>`).join('')}</select></label>` : ''}
        ${rec ? '<div class="linhas"><button class="btn prim" id="ag-marcar">+ Marcar horário</button><button class="btn" id="ag-encaixe">+ Colocar na fila (sem marcação)</button></div>' : ''}
        ${visiveis.length ? '' : '<p class="ag-vazio">Nenhum atendimento nesta semana.</p>'}
        <div class="sm-rolagem"><div class="sm-grade"><div class="sm-col sm-eixo"><div class="sm-cab"></div><div class="sm-corpo" style="height:${altura}px">${horas}</div></div>${colunas}</div></div>
        <p class="ajuda" style="margin:8px 0 0">Clique no dia para ver a lista completa e as ações. Cancelados e remarcados não aparecem na grade.</p></div>`;
}

/** Botões Dia | Semana (aparecem nas duas visões). */
export const htmlAlternarVisao = (visao) => `<div class="at-perfis" role="group" aria-label="Visão da agenda" style="margin:0"><button type="button" class="at-chip" data-visao="dia" aria-pressed="${visao === 'dia'}">Dia</button><button type="button" class="at-chip" data-visao="semana" aria-pressed="${visao === 'semana'}">Semana</button></div>`;
