// src/ui/AtendimentoClinicaView.js
// Aba "Atendimento": perfil, salas vinculadas, fila do perfil e página do atendimento em curso (por tipo). Funções puras (string).
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { ROTULO_TIPO, hhmm } from '../utils/clinicaAgenda.js';
import { ROTULO_PERFIL, perfisDisponiveis, modeloAtendimento, ocupacaoSalas } from '../utils/clinicaAtendimento.js';
import { ROTULO_TIPO_SALA, ROTULO_MODALIDADE } from '../utils/clinicaSalas.js';
import { ROTULO_PROCEDIMENTO } from '../utils/clinicaEquipe.js';

const minutos = (ms, agora) => (ms ? Math.max(0, Math.round((agora - ms) / 60000)) : 0);

export function htmlPerfis({ papeis = [], perfil }) {
    const lista = perfisDisponiveis(papeis);
    if (lista.length < 2) return `<p class="at-perfil-unico">Perfil: <b>${esc(ROTULO_PERFIL[perfil] || '—')}</b></p>`;
    return `<div class="at-perfis" role="group" aria-label="Perfil de atendimento">${lista.map((p) => `<button type="button" class="at-chip" data-perfil="${p}" aria-pressed="${p === perfil}">${esc(ROTULO_PERFIL[p])}</button>`).join('')}</div>`;
}

function paginaAtendimento(a, { perfil, nomeSala, sala, membro, podeClinico, agora }) {
    const modelo = modeloAtendimento(a, perfil);
    const titulo = { consulta: 'Consulta', consulta_odonto: 'Consulta odontológica', procedimento: 'Procedimento', exame: 'Exame' }[modelo];
    const corpo = {
        consulta: `<p class="ajuda">Antes de começar, confira alergias e medidas do paciente.</p>`,
        consulta_odonto: `<p class="ajuda">Antes de começar, confira alergias e medidas do paciente. O odontograma ainda não existe neste sistema.</p>`,
        procedimento: `<p class="ajuda">Você está habilitado para: ${(membro.procedimentosHabilitados || []).map((p) => esc(ROTULO_PROCEDIMENTO[p] || p)).join(', ') || 'nenhum procedimento marcado'}. O registro do procedimento ainda não existe neste sistema.</p>`,
        exame: `<p class="ajuda">${sala?.modalidades?.length ? 'Exames desta sala: ' + sala.modalidades.map((m) => esc(ROTULO_MODALIDADE[m] || m)).join(', ') + '. ' : ''}O laudo ainda não existe neste sistema.</p>`,
    }[modelo];
    return `<div class="at-atual"><div class="at-atual-topo"><span class="at-tag">${esc(titulo)}</span><span class="at-tempo">há ${a.chamadoMs ? minutos(a.chamadoMs, agora) : '—'} min</span></div>
        <h3>${esc(a.pacienteNome || 'Paciente')}</h3>
        <div class="at-meta">${esc(ROTULO_TIPO[a.tipo] || a.tipo)}${nomeSala ? ' · ' + esc(nomeSala) : ''}</div>
        ${corpo}
        <div class="linhas"><button class="btn" data-abrir-paciente="${esc(a.pacienteId)}">Ver ficha</button>${podeClinico ? `<button class="btn" data-clinico-paciente="${esc(a.pacienteId)}">Alergias e medidas</button>` : ''}<button class="btn" data-trocar-sala="${esc(a.id)}">🚪 Trocar de sala</button><button class="btn prim" data-situacao="atendido" data-id="${esc(a.id)}">✔ Finalizar atendimento</button></div></div>`;
}

export function htmlAtendimento({ perfil, papeis, membro = {}, dados, todasSalas = [], agendamentos = [], salasPorId = {}, nomes = {}, uid = '', podeClinico = false, agora = Date.now(), dia = '' }) {
    const { salas, fila, emAtendimento, atendidosHoje } = dados;
    const chamar = fila[0];
    const ocup = ocupacaoSalas(agendamentos);
    const estado = (s) => (ocup[s.id] ? `<small class="at-ocupada">ocupada · ${esc(ocup[s.id].pacienteNome || '')}</small>` : '<small class="at-livre">livre</small>');
    const salasTxt = salas.length ? salas.map((s) => `<span class="at-sala">${esc(s.nome)} ${estado(s)}</span>`).join('') : '<span class="ajuda">Nenhuma sala vinculada a este perfil: aparecem só os pacientes marcados com você. Na hora de chamar você escolhe qualquer sala livre; o administrador pode vincular salas na aba Equipe.</span>';
    const atual = emAtendimento.map((a) => paginaAtendimento(a, { perfil, nomeSala: salasPorId[a.salaId]?.nome, sala: salasPorId[a.salaId], membro, podeClinico, agora })).join('');
    const itens = fila.map((a, i) => `<div class="ag-item ag-fila${a.prioridade ? ' ag-prio' : ''}"><b>${i + 1}º · ${esc(a.pacienteNome || 'Paciente')}</b>${a.prioridade ? ' <span style="color:#b45309">★ prioridade</span>' : ''}${a.semHorario ? ' <i style="font-size:12px;color:#475569">encaixe</i>' : ''}
        <div style="font-size:12px;color:#475569">${esc(ROTULO_TIPO[a.tipo] || a.tipo)}${a.salaId && salasPorId[a.salaId] ? ' · ' + esc(salasPorId[a.salaId].nome) : ''}${a.semHorario ? '' : ' · marcado ' + esc(hhmm(a.inicioMin))} · espera ${minutos(a.chegouMs, agora)} min${a.profissionalUid && a.profissionalUid !== uid && nomes[a.profissionalUid] ? ' · com ' + esc(nomes[a.profissionalUid]) : ''}</div>
        <div class="linhas" style="margin-top:6px"><button class="btn ${i === 0 && !emAtendimento.length ? 'prim' : ''}" data-situacao="em_atendimento" data-id="${esc(a.id)}">▶ Chamar</button></div></div>`).join('');
    return `<div class="card"><h2>Atendimento</h2>
        ${htmlPerfis({ papeis, perfil })}
        <div class="at-salas"><span class="at-rot">Salas:</span> ${salasTxt}</div>
        <div class="at-resumo"><span><b>${fila.length}</b> na fila</span><span><b>${emAtendimento.length}</b> em atendimento</span><span><b>${atendidosHoje}</b> atendidos${dia ? '' : ' hoje'}</span></div>
        ${chamar && !emAtendimento.length ? `<div class="linhas"><button class="btn prim" id="at-chamar-proximo" data-id="${esc(chamar.id)}">▶ Chamar próximo: ${esc(chamar.pacienteNome || 'Paciente')}</button></div>` : ''}
        ${atual ? `<h3 class="ag-sub">Em atendimento <span class="ag-cont">${emAtendimento.length}</span></h3>${atual}` : ''}
        <h3 class="ag-sub">Fila deste perfil <span class="ag-cont">${fila.length}</span></h3>
        ${itens || '<p class="ag-vazio">Ninguém na fila para este perfil agora.</p>'}</div>`;
}
