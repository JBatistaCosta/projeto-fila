// src/utils/clinicaExpediente.js
// Expediente semanal e bloqueios de horário da clínica (etapa 4b). Espelha functions/clinicaAgenda.js (teste de paridade).
// Expediente: { '0'..'6': [{ ini, fim }] } em minutos desde 00:00 (0 = domingo). Vazio = sem restrição.
import { hhmm, minutosDeHora } from './clinicaAgenda.js';

export const DIAS_SEMANA = ['0', '1', '2', '3', '4', '5', '6'];
export const NOME_DIA = { 0: 'Domingo', 1: 'Segunda-feira', 2: 'Terça-feira', 3: 'Quarta-feira', 4: 'Quinta-feira', 5: 'Sexta-feira', 6: 'Sábado' };
export const ORDEM_DIAS = ['1', '2', '3', '4', '5', '6', '0'];   // semana começa na segunda
export const ALVOS_BLOQUEIO = ['clinica', 'sala', 'profissional'];
export const ROTULO_ALVO = { clinica: 'Clínica toda', sala: 'Sala', profissional: 'Profissional' };
export const DURACAO_PADRAO_MIN = 20;

export function normalizarExpediente(e) {
    const saida = {};
    for (const d of DIAS_SEMANA) {
        const lista = (e && Array.isArray(e[d]) ? e[d] : [])
            .map((x) => (x && typeof x === 'object' ? { ini: Number(x.ini), fim: Number(x.fim) } : null))
            .filter((x) => x && Number.isInteger(x.ini) && Number.isInteger(x.fim) && x.ini >= 0 && x.fim <= 1440 && x.ini < x.fim)
            .sort((a, b) => a.ini - b.ini);
        const sem = [];
        for (const x of lista) if (!sem.length || x.ini >= sem[sem.length - 1].fim) sem.push(x);
        if (sem.length) saida[d] = sem.slice(0, 3);
    }
    return saida;
}
export const temExpediente = (e) => Object.keys(normalizarExpediente(e)).length > 0;

/** Texto de um dia: "08:00–12:00 e 14:00–18:00" ou "Fechado". */
export const textoDia = (e, d) => { const l = normalizarExpediente(e)[d]; return l ? l.map((x) => `${hhmm(x.ini)}–${hhmm(x.fim)}`).join(' e ') : 'Fechado'; };

/**
 * Lê o formulário do expediente (2 períodos por dia). `dados[d] = [[iniTexto, fimTexto], [iniTexto, fimTexto]]`.
 * Devolve { expediente, erros }. Período com só um dos lados preenchido é erro; ambos vazios é ignorado.
 */
export function montarExpediente(dados = {}) {
    const erros = [], saida = {};
    for (const d of DIAS_SEMANA) {
        const lista = [];
        for (const [a, b] of dados[d] || []) {
            const t1 = String(a || '').trim(), t2 = String(b || '').trim();
            if (!t1 && !t2) continue;
            const ini = minutosDeHora(t1), fim = minutosDeHora(t2);
            if (Number.isNaN(ini) || Number.isNaN(fim)) { erros.push(`${NOME_DIA[d]}: preencha início e fim do período.`); continue; }
            if (ini >= fim) { erros.push(`${NOME_DIA[d]}: o fim deve ser depois do início.`); continue; }
            lista.push({ ini, fim });
        }
        lista.sort((x, y) => x.ini - y.ini);
        if (lista.some((x, i) => i && x.ini < lista[i - 1].fim)) erros.push(`${NOME_DIA[d]}: os períodos não podem se sobrepor.`);
        if (lista.length) saida[d] = lista;
    }
    return { expediente: saida, erros };
}

/** Erros de um bloqueio (espelha o servidor), em português. */
export function validarBloqueio(b = {}) {
    const erros = [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.dia || ''))) erros.push('Informe um dia válido.');
    if (!ALVOS_BLOQUEIO.includes(b.alvo)) erros.push('Escolha o que será bloqueado.');
    if (b.alvo !== 'clinica' && !b.alvoId) erros.push(b.alvo === 'sala' ? 'Escolha a sala.' : 'Escolha o profissional.');
    if (!(Number.isInteger(b.inicioMin) && Number.isInteger(b.fimMin) && b.inicioMin >= 0 && b.fimMin <= 1440 && b.inicioMin < b.fimMin)) erros.push('O horário final deve ser depois do inicial.');
    if (String(b.motivo || '').length > 120) erros.push('Motivo: no máximo 120 caracteres.');
    return erros;
}

/** Bloqueios ativos de um dia, em ordem de hora. */
export const bloqueiosDoDia = (lista = [], dia) => lista.filter((b) => b.ativo !== false && b.dia === dia).sort((a, b) => a.inicioMin - b.inicioMin);
