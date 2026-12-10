// src/utils/clinicaAgenda.js
// Agenda e fila da clínica (etapa 4). Espelha functions/clinicaAgenda.js (teste de paridade); o servidor é quem decide.
// Horário = dia 'AAAA-MM-DD' + minutos desde 00:00 (hora local da clínica).

export const SITUACOES = ['agendado', 'confirmado', 'chegou', 'em_atendimento', 'atendido', 'faltou', 'cancelado', 'remarcado'];
export const ATIVAS = ['agendado', 'confirmado', 'chegou', 'em_atendimento'];
export const TIPOS = ['consulta', 'procedimento', 'exame', 'encaixe'];
export const ROTULO_TIPO = { consulta: 'Consulta', procedimento: 'Procedimento', exame: 'Exame', encaixe: 'Encaixe (sem marcação)' };
export const ROTULO_SITUACAO = { agendado: 'Agendado', confirmado: 'Confirmado', chegou: 'Na fila', em_atendimento: 'Em atendimento', atendido: 'Atendido', faltou: 'Faltou', cancelado: 'Cancelado', remarcado: 'Remarcado' };
export const COR_SITUACAO = { agendado: '#475569', confirmado: '#1d4ed8', chegou: '#b45309', em_atendimento: '#15803d', atendido: '#166534', faltou: '#b91c1c', cancelado: '#64748b', remarcado: '#64748b' };
export const PAPEIS_PROFISSIONAL = ['medico', 'odonto', 'enfermeiro', 'tecnico_enf'];
export const PAPEIS_RECEPCAO = ['admin', 'atendente'];
export const TRANSICOES = {
    agendado: { confirmado: 'recepcao', chegou: 'recepcao', faltou: 'recepcao', cancelado: 'recepcao' },
    confirmado: { chegou: 'recepcao', faltou: 'recepcao', cancelado: 'recepcao' },
    chegou: { em_atendimento: 'profissional', cancelado: 'recepcao' },
    em_atendimento: { atendido: 'profissional' },
};
// Ícone + texto: "Confirmar horário" é o contato antes do dia (agendado → confirmado); "Confirmar presença" é a chegada na clínica (entra na fila).
export const ROTULO_ACAO = { confirmado: '📞 Confirmar horário', chegou: '✅ Confirmar presença', faltou: '🚫 Faltou', cancelado: '✖ Cancelar', em_atendimento: '▶ Chamar', atendido: '✔ Finalizar' };

export const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
/** '09:30' → 570; vazio/inválido → NaN. */
export function minutosDeHora(h) { const m = /^(\d{1,2}):(\d{2})$/.exec(String(h || '').trim()); return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN; }

/** Ações que `papeis`/`uid` podem fazer agora neste agendamento (só para mostrar os botões; o servidor confere de novo). */
export function acoesPossiveis(a, papeis = [], uid = '', membro = null) {
    const recepcao = papeis.some((p) => PAPEIS_RECEPCAO.includes(p));
    const profissional = papeis.some((p) => PAPEIS_PROFISSIONAL.includes(p));
    const meu = papeis.includes('admin') || (a.profissionalUid === uid && profissional);
    const naSala = profissional && salaVinculada(membro || {}, a.salaId) && profissionalPodeAtender({ ...membro, papeis }, a.tipo);
    return Object.entries(TRANSICOES[a.situacao] || {}).filter(([para, quem]) => (quem === 'recepcao' ? recepcao : (meu || (para === 'em_atendimento' && naSala)))).map(([para]) => para);
}

const semAcentoEsp = (t) => String(t == null ? '' : t).trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ');
/** Especialidades da pessoa (lista; aceita o campo antigo `especialidade`). */
export function especialidadesDoMembro(m = {}) {
    if (Array.isArray(m.especialidades) && m.especialidades.length) return m.especialidades;
    return m.especialidade ? [m.especialidade] : [];
}
/** A pessoa atende esta especialidade? (ignora acento e maiúscula) */
export function temEspecialidade(m, esp) {
    const k = semAcentoEsp(esp);
    return !!k && especialidadesDoMembro(m).some((e) => semAcentoEsp(e) === k);
}

export const SEM_ESPECIALIDADE = '__sem';
/** Especialidades para escolher na marcação: as dos profissionais ativos habilitados para o tipo. `sem` = há profissional habilitado sem especialidade cadastrada. */
export function especialidadesDisponiveis(membros = [], tipo) {
    const habil = membros.filter((m) => m.ativo !== false && profissionalPodeAtender(m, tipo));
    const mapa = new Map();
    let sem = 0;
    for (const m of habil) {
        const lista = especialidadesDoMembro(m);
        if (!lista.length) { sem++; continue; }
        for (const e of lista) { const k = semAcentoEsp(e); const x = mapa.get(k) || { chave: k, nome: e, total: 0 }; x.total++; mapa.set(k, x); }
    }
    const lista = [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    if (sem) lista.push({ chave: SEM_ESPECIALIDADE, nome: 'Sem especialidade definida', total: sem });
    return lista;
}
/** Profissionais habilitados para o tipo e que atendem a especialidade escolhida (`chave` de `especialidadesDisponiveis`). */
export function profissionaisDaEspecialidade(membros = [], tipo, chave) {
    return membros.filter((m) => m.ativo !== false && profissionalPodeAtender(m, tipo)
        && (chave === SEM_ESPECIALIDADE ? !especialidadesDoMembro(m).length : especialidadesDoMembro(m).some((e) => semAcentoEsp(e) === chave)));
}

/** A pessoa atende nesta sala? (vínculo `salasIds` do membro; espelha o servidor) */
export function salaVinculada(membro = {}, salaId = '') {
    return !!salaId && Array.isArray(membro.salasIds) && membro.salasIds.includes(salaId);
}

/** Fila de espera: prioridade, marcados por hora, encaixes no fim por chegada. */
export function ordenarFila(ags = []) {
    const chave = (a) => [a.prioridade ? 0 : 1, a.semHorario ? 1 : 0, a.semHorario ? 0 : a.inicioMin, a.chegouMs || 0];
    return ags.filter((a) => a.situacao === 'chegou').sort((a, b) => { const x = chave(a), y = chave(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; });
}

/** Agenda do dia: os que têm horário, em ordem; encaixes ficam só na fila. */
export const doDiaComHorario = (ags = []) => ags.filter((a) => !a.semHorario).sort((a, b) => a.inicioMin - b.inicioMin);

export const ehHoje = (dia, hoje = new Date()) => dia === `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
export function somarDias(dia, n) { const d = new Date(dia + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export const diaBR = (dia) => (/^\d{4}-\d{2}-\d{2}$/.test(dia || '') ? dia.split('-').reverse().join('/') : '');

/** Espelha `profissionalPodeAtender` do servidor: só para filtrar a lista do formulário. */
export function profissionalPodeAtender(membro = {}, tipo) {
    const papeis = membro.papeis || [];
    if (!papeis.some((p) => PAPEIS_PROFISSIONAL.includes(p))) return false;
    if (tipo === 'consulta' || tipo === 'encaixe') return papeis.some((p) => p === 'medico' || p === 'odonto');
    if (papeis.some((p) => p === 'medico' || p === 'odonto')) return true;
    return (membro.procedimentosHabilitados || []).length > 0;
}
/** Médico/enfermeiro vê só a própria agenda; recepção e administrador veem tudo. */
export function visiveisPara(ags = [], papeis = [], uid = '') {
    return papeis.some((p) => PAPEIS_RECEPCAO.includes(p)) ? ags : ags.filter((a) => a.profissionalUid === uid);
}
