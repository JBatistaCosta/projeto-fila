// src/utils/painelClinica.js
// Painel de TV da sala de espera: só primeiro nome + inicial do sobrenome, sala e posição na fila (nada clínico, sem contato).
import { ordenarFila } from './clinicaAgenda.js';

/** 'paulo souza lima' → 'Paulo L.' ; um nome só → 'Paulo'. */
export function nomeNoPainel(nome) {
    const p = String(nome || '').trim().split(/\s+/).filter(Boolean);
    if (!p.length) return 'Paciente';
    const cap = (t) => t.charAt(0).toLocaleUpperCase('pt-BR') + t.slice(1).toLocaleLowerCase('pt-BR');
    const ligacao = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
    const ultimo = [...p].reverse().find((t, i) => i === p.length - 1 ? true : !ligacao.has(t.toLowerCase()));
    return p.length === 1 ? cap(p[0]) : `${cap(p[0])} ${ultimo.charAt(0).toLocaleUpperCase('pt-BR')}.`;
}

/**
 * Dados do painel. `chamando` = quem foi chamado e está em atendimento, os mais recentes primeiro (até 4);
 * `recente` = chamado há menos de `janelaMs` (destaque piscando). `fila` = próximos (até `max`).
 */
export function dadosPainel({ agendamentos = [], salas = {}, agoraMs = Date.now(), max = 8, janelaMs = 60000 }) {
    const chamando = agendamentos.filter((a) => a.situacao === 'em_atendimento')
        .sort((a, b) => (b.chamadoMs || 0) - (a.chamadoMs || 0)).slice(0, 4)
        .map((a) => ({ id: a.id, nome: nomeNoPainel(a.pacienteNome), sala: salas[a.salaId] || '', recente: !!a.chamadoMs && agoraMs - a.chamadoMs < janelaMs }));
    const fila = ordenarFila(agendamentos);
    return { chamando, fila: fila.slice(0, max).map((a, i) => ({ id: a.id, pos: i + 1, nome: nomeNoPainel(a.pacienteNome), prioridade: !!a.prioridade })), totalFila: fila.length, restantes: Math.max(0, fila.length - max) };
}
