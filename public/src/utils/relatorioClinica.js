// src/utils/relatorioClinica.js
// Relatório de gestão da clínica (faltas, espera, encaixes, produção). Só números agregados: nenhum nome de paciente.

const media = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const mediana = (l) => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
const minEspera = (a) => (typeof a.chegouMs === 'number' && typeof a.chamadoMs === 'number' && a.chamadoMs >= a.chegouMs ? (a.chamadoMs - a.chegouMs) / 60000 : null);

/** Primeiro dia do período de `dias` dias terminando em `hoje` (inclusive). */
export function inicioPeriodo(hoje, dias) {
    const d = new Date(hoje + 'T12:00:00'); d.setDate(d.getDate() - (dias - 1));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Resume um período. `agendamentos` = todos do período. Taxa de falta = faltas ÷ (atendidos + faltas).
 * Espera = da chegada (confirmar presença) até ser chamado; só entra quem tem os dois horários.
 */
export function resumoPeriodo(agendamentos = [], { nomes = {} } = {}) {
    const por = (s) => agendamentos.filter((a) => a.situacao === s).length;
    const atendidos = por('atendido'), faltas = por('faltou'), cancelados = por('cancelado');
    const validos = agendamentos.filter((a) => !['remarcado'].includes(a.situacao));
    const encaixes = validos.filter((a) => a.semHorario).length;
    const esperas = agendamentos.map(minEspera).filter((x) => x != null);
    const grupo = (chave) => {
        const m = new Map();
        for (const a of validos) {
            const k = chave(a), x = m.get(k) || { chave: k, total: 0, atendidos: 0, faltas: 0, esperas: [] };
            x.total++; if (a.situacao === 'atendido') x.atendidos++; if (a.situacao === 'faltou') x.faltas++;
            const e = minEspera(a); if (e != null) x.esperas.push(e);
            m.set(k, x);
        }
        return [...m.values()].map((x) => ({ chave: x.chave, total: x.total, atendidos: x.atendidos, faltas: x.faltas, taxaFalta: pct(x.faltas, x.atendidos + x.faltas), esperaMedia: media(x.esperas) }))
            .sort((a, b) => b.total - a.total || String(a.chave).localeCompare(String(b.chave), 'pt-BR'));
    };
    const dias = new Map();
    for (const a of validos) { const x = dias.get(a.dia) || { dia: a.dia, total: 0, atendidos: 0, faltas: 0 }; x.total++; if (a.situacao === 'atendido') x.atendidos++; if (a.situacao === 'faltou') x.faltas++; dias.set(a.dia, x); }
    return {
        total: validos.length, atendidos, faltas, cancelados, encaixes,
        taxaFalta: pct(faltas, atendidos + faltas), taxaCancelamento: pct(cancelados, validos.length), pctEncaixe: pct(encaixes, validos.length),
        espera: { amostra: esperas.length, media: media(esperas), mediana: mediana(esperas), acima30: pct(esperas.filter((e) => e > 30).length, esperas.length) },
        porProfissional: grupo((a) => nomes[a.profissionalUid] || 'Profissional removido'),
        porEspecialidade: grupo((a) => a.especialidade || 'Sem especialidade'),
        porTipo: grupo((a) => ({ consulta: 'Consulta', procedimento: 'Procedimento', exame: 'Exame', encaixe: 'Encaixe' }[a.tipo] || a.tipo)),
        porDia: [...dias.values()].sort((a, b) => a.dia.localeCompare(b.dia)),
    };
}

export const fmtMin = (m) => (m == null ? '—' : m < 1 ? '<1 min' : `${Math.round(m)} min`);
export const fmtPct = (p) => (p == null ? '—' : `${String(p).replace('.', ',')}%`);
