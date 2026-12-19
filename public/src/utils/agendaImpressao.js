// src/utils/agendaImpressao.js
// Agenda do dia para imprimir (A4): documento HTML completo, sem dado clínico (só horário, paciente, tipo, profissional, sala, situação).
import { escapeHtml as esc } from './escapeHtml.js';
import { logoValido } from './logoVetor.js';
import { ROTULO_TIPO, ROTULO_SITUACAO, hhmm, diaBR, doDiaComHorario, ordenarFila } from './clinicaAgenda.js';

const CSS = `@page{size:A4;margin:14mm}*{box-sizing:border-box}body{font:12px/1.35 system-ui,Arial,sans-serif;color:#0f172a;margin:0}
h1{font-size:18px;margin:0}h2{font-size:13px;margin:16px 0 6px;text-transform:uppercase;letter-spacing:.04em}.sub{color:#475569;margin:2px 0 10px}
table{width:100%;border-collapse:collapse;table-layout:fixed}th:nth-child(1){width:16%}th:nth-child(2){width:22%}th:nth-child(3){width:19%}th:nth-child(4){width:17%}th:nth-child(5){width:13%}th:nth-child(6){width:13%}th,td{border-bottom:1px solid #cbd5e1;padding:5px 6px;text-align:left;vertical-align:top}th{font-size:11px;text-transform:uppercase;color:#475569;border-bottom:2px solid #0f172a}
tr{break-inside:avoid}.inativo td{color:#64748b;text-decoration:line-through}.rodape{margin-top:12px;color:#64748b;font-size:10px}.vazio{color:#64748b;padding:8px 0}.logo{display:block;max-height:18mm;max-width:55mm;margin-bottom:6px}`;

/** `agendamentos` = só do dia. `emitidoEm` = texto já formatado (ex.: '10/12/2026 13:11'). */
export function htmlAgendaImpressao({ clinicaNome = 'Clínica', logo = '', dia, agendamentos = [], nomes = {}, salas = {}, emitidoPor = '', emitidoEm = '' }) {
    const marcados = doDiaComHorario(agendamentos);
    const fila = ordenarFila(agendamentos);
    const linha = (a) => `<tr class="${['cancelado', 'remarcado', 'faltou'].includes(a.situacao) ? 'inativo' : ''}"><td>${a.semHorario ? '—' : esc(hhmm(a.inicioMin)) + '–' + esc(hhmm(a.inicioMin + a.duracaoMin))}</td><td>${esc(a.pacienteNome || 'Paciente')}</td><td>${esc(ROTULO_TIPO[a.tipo] || a.tipo)}${a.especialidade ? '<br><small>' + esc(a.especialidade) + '</small>' : ''}</td><td>${esc(nomes[a.profissionalUid] || '—')}</td><td>${esc(salas[a.salaId] || '—')}</td><td>${esc(ROTULO_SITUACAO[a.situacao] || a.situacao)}</td></tr>`;
    const tabela = (lista) => lista.length ? `<table><thead><tr><th>Horário</th><th>Paciente</th><th>Atendimento</th><th>Profissional</th><th>Sala</th><th>Situação</th></tr></thead><tbody>${lista.map(linha).join('')}</tbody></table>` : '<p class="vazio">Nenhum.</p>';
    const encaixes = agendamentos.filter((a) => a.semHorario);
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Agenda ${esc(diaBR(dia))}</title><style>${CSS}</style></head><body>
        ${logoValido(logo) ? `<img class="logo" src="${esc(logoValido(logo))}" alt="Logo">` : ''}<h1>${esc(clinicaNome)}</h1><p class="sub">Agenda de ${esc(diaBR(dia))} · ${marcados.length} horário${marcados.length === 1 ? '' : 's'} marcado${marcados.length === 1 ? '' : 's'}${fila.length ? ` · ${fila.length} na fila` : ''}</p>
        <h2>Horários marcados</h2>${tabela(marcados)}
        ${encaixes.length ? `<h2>Encaixes (sem horário)</h2>${tabela(encaixes)}` : ''}
        <p class="rodape">Emitido${emitidoPor ? ' por ' + esc(emitidoPor) : ''}${emitidoEm ? ' em ' + esc(emitidoEm) : ''}. Documento de uso interno: contém nomes de pacientes, guarde com cuidado.</p></body></html>`;
}

/** Imprime sem abrir janela nova (evita bloqueio de pop-up): iframe escondido que se remove depois. */
export function imprimirHtml(html, doc = document) {
    const f = doc.createElement('iframe');
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    f.srcdoc = html;
    f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } finally { setTimeout(() => f.remove(), 2000); } };
    doc.body.appendChild(f);
}
