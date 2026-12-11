// src/ui/AgendaClinicaView.js
// HTML da agenda e da fila da clínica (etapa 4). Funções puras (string) para testar sem navegador.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { paginar } from '../utils/paginacao.js';
import { textoUltimoLembrete } from '../utils/clinicaLembrete.js';
import { htmlAlternarVisao } from './AgendaSemanaView.js';
import { ocupacaoSalas } from '../utils/clinicaAtendimento.js';
import { ROTULO_TIPO, ROTULO_SITUACAO, COR_SITUACAO, ROTULO_ACAO, TIPOS, hhmm, ordenarFila, doDiaComHorario, acoesPossiveis, diaBR, ehHoje, profissionalPodeAtender } from '../utils/clinicaAgenda.js';

const nav = (pg) => (pg.paginas > 1 ? `<div class="linhas">
    <button class="btn" data-pag-agenda="${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
    <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
    <button class="btn" data-pag-agenda="${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button></div>` : '');

const selo = (s) => `<span style="display:inline-block;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:700;color:#fff;background:${COR_SITUACAO[s] || '#475569'}">${esc(ROTULO_SITUACAO[s] || s)}</span>`;

function botoes(a, { papeis, uid }) {
    const acoes = acoesPossiveis(a, papeis, uid);
    const rec = papeis.some((p) => ['admin', 'atendente'].includes(p));
    const extras = [];
    if (rec && ['agendado', 'confirmado'].includes(a.situacao)) extras.push(`<button class="btn" data-lembrar="${esc(a.id)}" title="Enviar lembrete por e-mail ou WhatsApp">✉ Lembrar</button>`);
    if (rec && ['agendado', 'confirmado'].includes(a.situacao)) extras.push(`<button class="btn" data-remarcar="${esc(a.id)}">Remarcar</button>`);
    if (rec && a.situacao === 'chegou') extras.push(`<button class="btn" data-prioridade="${esc(a.id)}" data-valor="${a.prioridade ? '0' : '1'}">${a.prioridade ? 'Tirar prioridade' : '★ Prioridade'}</button>`);
    return `<div class="linhas" style="margin-top:6px">${acoes.map((para) => `<button class="btn ${para === 'cancelado' || para === 'faltou' ? 'perigo' : (para === 'em_atendimento' ? 'prim' : '')}" data-situacao="${para}" data-id="${esc(a.id)}" title="${esc(ROTULO_ACAO[para].replace(/^\S+\s/, ''))}">${esc(ROTULO_ACAO[para])}</button>`).join('')}${extras.join('')}</div>`;
}

/** Fila de espera (quem já chegou). `agoraMs` para o tempo de espera. */
export function htmlFila({ agendamentos, nomes, ctx, agoraMs = Date.now() }) {
    const fila = ordenarFila(agendamentos);
    const itens = fila.map((a, i) => {
        const espera = a.chegouMs ? Math.max(0, Math.round((agoraMs - a.chegouMs) / 60000)) : 0;
        return `<div class="ag-item ag-fila${a.prioridade ? ' ag-prio' : ''}">
            <b>${i + 1}º · ${esc(a.pacienteNome || 'Paciente')}</b>${a.prioridade ? ' <span style="color:#b45309">★ prioridade</span>' : ''}${a.semHorario ? ' <i style="font-size:12px;color:#475569">encaixe</i>' : ''}
            <div style="font-size:12px;color:#475569">com ${esc(nomes[a.profissionalUid] || '—')}${a.semHorario ? '' : ` · marcado ${esc(hhmm(a.inicioMin))}`} · espera ${espera} min</div>
            ${botoes(a, ctx)}</div>`;
    }).join('');
    return `<h3 class="ag-sub">Fila de espera <span class="ag-cont">${fila.length}</span></h3>${itens || '<p class="ag-vazio">Ninguém na fila agora. A pessoa entra na fila quando chega (botão "Confirmar presença") ou como encaixe.</p>'}`;
}

/** Painel "Salas agora" (só no dia de hoje): cada sala ativa livre ou ocupada, com paciente e profissional. */
export function htmlSalasAgora({ salas = [], agendamentos = [], nomes = {} }) {
    const ativas = salas.filter((s) => s.ativa !== false);
    if (!ativas.length) return '';
    const ocup = ocupacaoSalas(agendamentos);
    const livres = ativas.filter((s) => !ocup[s.id]).length;
    return `<h3 class="ag-sub">Salas agora <span class="ag-cont">${livres} livre${livres === 1 ? '' : 's'} de ${ativas.length}</span></h3>
        <div class="sa-grade">${ativas.map((s) => { const a = ocup[s.id]; return `<div class="sa-sala ${a ? 'sa-ocupada' : 'sa-livre'}"><b>${esc(s.nome)}</b>${a ? `<span>${esc(a.pacienteNome || 'Paciente')}</span><small>${esc(nomes[a.profissionalUid] || '')}</small>` : '<span>Livre</span>'}</div>`; }).join('')}</div>`;
}

/** Cartão da agenda: navegação por dia, fila e horários marcados (10 por página). */
export function htmlAgenda({ dia, agendamentos = [], nomes = {}, salas = {}, ctx, pagina = 1, agoraMs = Date.now(), hoje = new Date(), bloqueios = [], salasLista = [], todosAgendamentos = null }) {
    const rec = ctx.papeis.some((p) => ['admin', 'atendente'].includes(p));
    const marcados = doDiaComHorario(agendamentos);
    const pg = paginar(marcados, pagina);
    const linhas = pg.itens.map((a) => `<div class="ag-item${['cancelado', 'remarcado', 'faltou'].includes(a.situacao) ? ' ag-inativo' : ''}" style="border-left-color:${COR_SITUACAO[a.situacao] || '#475569'}">
        <b class="ag-hora">${esc(hhmm(a.inicioMin))}–${esc(hhmm(a.inicioMin + a.duracaoMin))}</b> · ${esc(a.pacienteNome || 'Paciente')} ${selo(a.situacao)}
        <div style="font-size:12px;color:#475569">${esc(ROTULO_TIPO[a.tipo] || a.tipo)}${a.especialidade ? ' · ' + esc(a.especialidade) : ''} · ${esc(nomes[a.profissionalUid] || '—')}${a.salaId && salas[a.salaId] ? ' · ' + esc(salas[a.salaId]) : ''}${a.observacao ? ' · ' + esc(a.observacao) : ''}</div>
        ${textoUltimoLembrete(a.lembretes) ? `<div style="font-size:12px;color:#15803d">✉ Lembrete: ${esc(textoUltimoLembrete(a.lembretes))}</div>` : ''}
        ${a.situacao === 'chegou' ? '<div style="font-size:12px;color:#b45309">Aguardando na fila: as ações estão na "Fila de espera" acima.</div>' : botoes(a, ctx)}</div>`).join('');
    return `<div class="card"><h2>Agenda</h2>
        <div class="linhas" style="align-items:center">
            ${htmlAlternarVisao('dia')}
            <button class="btn" id="ag-ontem" aria-label="Dia anterior">‹</button>
            <input id="ag-dia" type="date" value="${esc(dia)}">
            <button class="btn" id="ag-amanha" aria-label="Próximo dia">›</button>
            ${ehHoje(dia, hoje) ? '<b style="font-size:12px;color:#15803d">Hoje</b>' : '<button class="btn" id="ag-hoje">Ir para hoje</button>'}
            <button class="btn" id="ag-imprimir" style="margin-left:auto" title="Imprimir a agenda deste dia (A4)" ${agendamentos.length ? '' : 'disabled'}>🖨 Imprimir dia</button>
        </div>
        ${rec ? `<div class="linhas"><button class="btn prim" id="ag-marcar">+ Marcar horário</button><button class="btn" id="ag-encaixe">+ Colocar na fila (sem marcação)</button></div>` : ''}
        ${rec ? '<p class="ajuda" style="margin:6px 0 0"><a href="painel-clinica.html" target="_blank" rel="noopener">📺 Abrir painel de TV da sala de espera</a> (entre com uma conta da equipe na TV)</p>' : ''}
        ${bloqueios.length ? `<div style="margin:8px 0;padding:8px 10px;border:1px solid #fcd34d;background:#fffbeb;border-radius:8px;font-size:12px;color:#92400e"><b>Bloqueado neste dia:</b> ${bloqueios.map(esc).join(' · ')}</div>` : ''}
        ${ehHoje(dia, hoje) ? htmlSalasAgora({ salas: salasLista, agendamentos: todosAgendamentos || agendamentos, nomes }) : ''}
        ${htmlFila({ agendamentos, nomes, ctx, agoraMs })}
        <h3 class="ag-sub">Horários de ${esc(diaBR(dia))} <span class="ag-cont">${marcados.length}</span></h3>
        ${linhas || '<p class="ag-vazio">Nenhum horário marcado neste dia.</p>'}${nav(pg)}</div>`;
}

/** Formulário de marcação (dentro do SweetAlert2). `encaixe` esconde dia, hora, duração e sala. */
export function htmlFormMarcar({ encaixe = false, dia, profissionais = [], salas = [], duracaoPadrao = 20, remarcando = null } = {}) {
    const tipos = encaixe ? ['encaixe'] : TIPOS.filter((t) => t !== 'encaixe');
    return `<div class="eq-form">
        <section><h3>Paciente</h3>
            ${remarcando ? `<p style="margin:0"><b>${esc(remarcando.pacienteNome || '')}</b> <small>(remarcando)</small></p>` : `
            <div class="linhas" style="margin:0"><input id="ag-busca" placeholder="Nome, CPF ou CNS" autocomplete="off" style="flex:1"><button type="button" class="btn" id="ag-buscar">Buscar</button></div>
            <div class="linhas" style="margin:6px 0 0"><button type="button" class="btn" id="ag-novo-pac">+ Cadastrar paciente</button></div>
            <select id="ag-paciente" size="4" style="margin-top:6px" aria-label="Resultado da busca"></select>
            <small id="ag-busca-msg" class="ajuda">Digite pelo menos 3 letras e aperte Enter. Se não achar, use "+ Cadastrar paciente".</small>`}
        </section>
        <section><h3>Atendimento</h3>
            ${encaixe ? '<input type="hidden" id="ag-tipo" value="encaixe"><p class="ajuda" style="margin:0">A pessoa entra direto na fila de hoje, sem hora marcada, no fim da fila do profissional.</p>' :
            `<label class="eq-campo">Tipo<select id="ag-tipo">${tipos.map((t) => `<option value="${t}" ${remarcando?.tipo === t ? 'selected' : ''}>${esc(ROTULO_TIPO[t])}</option>`).join('')}</select></label>`}
            <label class="eq-campo">Especialidade<select id="ag-esp" aria-describedby="ag-esp-ajuda"></select><small id="ag-esp-ajuda"></small></label>
            <label class="eq-campo">Profissional habilitado<select id="ag-prof">${profissionais.map((m) => `<option value="${esc(m.uid)}" data-papeis="${esc((m.papeis || []).join(','))}" data-proc="${esc((m.procedimentosHabilitados || []).length)}" ${remarcando?.profissionalUid === m.uid ? 'selected' : ''}>${esc(m.nome || m.email || m.uid)}</option>`).join('')}</select></label>
        </section>
        ${encaixe ? '' : `<section><h3>Quando e onde</h3>
            <div class="eq-duo">
                <label class="eq-campo">Dia<input id="ag-form-dia" type="date" value="${esc(dia)}"></label>
                <label class="eq-campo">Hora<input id="ag-hora" type="time" value="${remarcando ? esc(hhmm(remarcando.inicioMin)) : ''}"></label>
                <label class="eq-campo">Duração em minutos<input id="ag-dur" data-num="int" inputmode="numeric" placeholder="Padrão: ${duracaoPadrao}" value="${remarcando ? esc(remarcando.duracaoMin) : ''}"></label>
                <label class="eq-campo">Sala (opcional)<select id="ag-sala"><option value="">Sem sala definida</option>${salas.map((s) => `<option value="${esc(s.id)}" ${remarcando?.salaId === s.id ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></label>
            </div>
        </section>`}
        <section><label class="eq-campo">Observação (opcional)<input id="ag-obs" maxlength="300" value="${esc(remarcando?.observacao || '')}"></label></section>
    </div>`;
}

/** Lista de profissionais que podem fazer o tipo escolhido (para refazer o <select> quando o tipo muda). */
export const profissionaisParaTipo = (membros = [], tipo) => membros.filter((m) => m.ativo !== false && profissionalPodeAtender(m, tipo));
