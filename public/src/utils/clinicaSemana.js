// src/utils/clinicaSemana.js
// Agenda semanal em grade: dias da semana, faixa de horas e posição de cada atendimento. Funções puras.
import { somarDias } from './clinicaAgenda.js';

/** Segunda a domingo da semana que contém `dia` ('AAAA-MM-DD'). */
export function diasDaSemana(dia) {
    const d = new Date(dia + 'T12:00:00'); const dow = (d.getDay() + 6) % 7;   // segunda = 0
    const segunda = somarDias(dia, -dow);
    return Array.from({ length: 7 }, (_, i) => somarDias(segunda, i));
}

/** Faixa de horas (em horas cheias) a mostrar: cobre o expediente e os atendimentos da semana; padrão 7h–19h. */
export function faixaDeHoras(agendamentos = [], expediente = {}) {
    let ini = 7 * 60, fim = 19 * 60;
    for (const per of Object.values(expediente || {})) for (const p of per || []) {
        const i = Number(p.ini), f = Number(p.fim); if (Number.isFinite(i)) ini = Math.min(ini, i); if (Number.isFinite(f)) fim = Math.max(fim, f);
    }
    for (const a of agendamentos) if (!a.semHorario && Number.isFinite(a.inicioMin)) { ini = Math.min(ini, a.inicioMin); fim = Math.max(fim, a.inicioMin + (a.duracaoMin || 20)); }
    return { de: Math.max(0, Math.floor(ini / 60)), ate: Math.min(24, Math.ceil(fim / 60)) };
}

/**
 * Coloca atendimentos que se sobrepõem lado a lado. Devolve [{ a, faixa, faixas }] onde `faixa` é a coluna (0..)
 * e `faixas` quantas colunas o grupo de sobreposição precisa.
 */
export function distribuirFaixas(lista = []) {
    const itens = [...lista].sort((x, y) => x.inicioMin - y.inicioMin || y.duracaoMin - x.duracaoMin);
    const saida = [];
    let grupo = [], fimGrupo = -1;
    const fechar = () => { const n = Math.max(1, ...grupo.map((g) => g.faixa + 1)); grupo.forEach((g) => { g.faixas = n; saida.push(g); }); grupo = []; };
    for (const a of itens) {
        const ini = a.inicioMin, fim = a.inicioMin + (a.duracaoMin || 20);
        if (grupo.length && ini >= fimGrupo) { fechar(); fimGrupo = -1; }
        const ocupadas = new Set(grupo.filter((g) => g.fim > ini).map((g) => g.faixa));
        let faixa = 0; while (ocupadas.has(faixa)) faixa++;
        grupo.push({ a, faixa, faixas: 1, fim }); fimGrupo = Math.max(fimGrupo, fim);
    }
    if (grupo.length) fechar();
    return saida.map(({ a, faixa, faixas }) => ({ a, faixa, faixas }));
}
