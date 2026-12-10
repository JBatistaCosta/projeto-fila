'use strict';
// Agenda e fila da clínica particular (etapa 4). Ver docs/clinica-particular-plano.md, seções 12 e 19.
// Lógica pura (sem Firebase) para testar; a cópia do cliente é public/src/utils/clinicaAgenda.js (teste de paridade).
// Horário = dia 'AAAA-MM-DD' + minutos desde 00:00 (hora local da clínica): evita conta de fuso.

const SITUACOES = ['agendado', 'confirmado', 'chegou', 'em_atendimento', 'atendido', 'faltou', 'cancelado', 'remarcado'];
const ATIVAS = ['agendado', 'confirmado', 'chegou', 'em_atendimento'];   // ocupam o horário
const TIPOS = ['consulta', 'procedimento', 'exame', 'encaixe'];
const PAPEIS_PROFISSIONAL = ['medico', 'odonto', 'enfermeiro', 'tecnico_enf'];
const PAPEIS_RECEPCAO = ['admin', 'atendente'];
const DURACAO_PADRAO_MIN = 20;

// Quem faz cada passo. 'recepcao' = administrador ou atendente; 'profissional' = o próprio profissional do horário (ou administrador).
const TRANSICOES = {
    agendado: { confirmado: 'recepcao', chegou: 'recepcao', faltou: 'recepcao', cancelado: 'recepcao' },
    confirmado: { chegou: 'recepcao', faltou: 'recepcao', cancelado: 'recepcao' },
    chegou: { em_atendimento: 'profissional', cancelado: 'recepcao' },
    em_atendimento: { atendido: 'profissional' },
};

const diaValido = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !Number.isNaN(Date.parse(d)) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;

/** Valida o pedido de marcação. Devolve lista de erros (vazia = ok). Encaixe não tem dia/hora marcados. */
function validarPedido(p = {}) {
    const erros = [];
    if (!TIPOS.includes(p.tipo)) erros.push('Escolha o tipo do atendimento.');
    if (!p.pacienteId) erros.push('Escolha o paciente.');
    if (!p.profissionalUid) erros.push('Escolha o profissional.');
    if (!diaValido(p.dia)) erros.push('Informe um dia válido.');
    if (p.tipo !== 'encaixe') {
        const ini = Number(p.inicioMin), dur = Number(p.duracaoMin);
        if (!Number.isInteger(ini) || ini < 0 || ini > 1439) erros.push('Informe um horário válido.');
        if (!Number.isInteger(dur) || dur < 5 || dur > 480) erros.push('A duração deve ficar entre 5 e 480 minutos.');
        else if (Number.isInteger(ini) && ini + dur > 1440) erros.push('O atendimento não pode passar da meia-noite.');
    }
    if (String(p.observacao || '').length > 300) erros.push('Observação: no máximo 300 caracteres.');
    return erros;
}

const termina = (a) => a.inicioMin + a.duracaoMin;
const sobrepoe = (a, b) => a.inicioMin < termina(b) && b.inicioMin < termina(a);

/** Primeiro conflito do novo horário com os já marcados do dia (mesmo profissional ou mesma sala). null = livre. */
function acharConflito(existentes = [], novo, ignorarId = '') {
    for (const e of existentes) {
        if (e.id === ignorarId || e.semHorario || !ATIVAS.includes(e.situacao)) continue;
        if (!sobrepoe(e, novo)) continue;
        if (e.profissionalUid === novo.profissionalUid) return { tipo: 'profissional', com: e };
        if (novo.salaId && e.salaId === novo.salaId) return { tipo: 'sala', com: e };
    }
    return null;
}

/** O profissional pode fazer esse tipo? Técnico/enfermeiro só procedimento/exame e só se habilitado; consulta é de médico/dentista. */
function profissionalPodeAtender(membro = {}, tipo) {
    const papeis = membro.papeis || [];
    if (!papeis.some((p) => PAPEIS_PROFISSIONAL.includes(p))) return false;
    if (tipo === 'consulta' || tipo === 'encaixe') return papeis.some((p) => p === 'medico' || p === 'odonto');
    if (papeis.some((p) => p === 'medico' || p === 'odonto')) return true;
    return (membro.procedimentosHabilitados || []).length > 0;
}

const semAcentoEsp = (t) => String(t == null ? '' : t).trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ');
/** Especialidades da pessoa (lista; aceita o campo antigo `especialidade`). */
function especialidadesDoMembro(m = {}) {
    if (Array.isArray(m.especialidades) && m.especialidades.length) return m.especialidades;
    return m.especialidade ? [m.especialidade] : [];
}
/** A pessoa atende esta especialidade? (ignora acento e maiúscula) */
function temEspecialidade(m, esp) {
    const k = semAcentoEsp(esp);
    return !!k && especialidadesDoMembro(m).some((e) => semAcentoEsp(e) === k);
}

/** A pessoa atende nesta sala? (vínculo `salasIds` do membro) */
function salaVinculada(membro = {}, salaId = '') {
    return !!salaId && Array.isArray(membro.salasIds) && membro.salasIds.includes(salaId);
}

/** Pode `papeis`/`uid` mudar a situação? Devolve '' se sim, ou o motivo. */
function motivoNegado({ de, para, papeis = [], uid = '', profissionalUid = '', salaVinculada = false, podeTipo = true }) {
    const quem = TRANSICOES[de]?.[para];
    if (!quem) return 'Essa mudança de situação não é permitida.';
    const recepcao = papeis.some((p) => PAPEIS_RECEPCAO.includes(p));
    if (quem === 'recepcao') return recepcao ? '' : 'Só a recepção ou o administrador faz isso.';
    if (papeis.includes('admin')) return '';
    const profissional = papeis.some((p) => PAPEIS_PROFISSIONAL.includes(p));
    if (profissional && profissionalUid === uid) return '';
    // Quem está vinculado à sala do atendimento pode chamá-lo (assume o paciente), se puder fazer esse tipo de atendimento.
    if (profissional && para === 'em_atendimento' && salaVinculada && podeTipo) return '';
    return 'Só o profissional deste atendimento (ou quem atende nesta sala) faz isso.';
}

/**
 * Fila de espera: quem já chegou. Prioridade manual primeiro; depois os marcados pela hora marcada;
 * os encaixes (sem horário) vão ao fim, por ordem de chegada. `chegouMs` = instante da chegada.
 */
function ordenarFila(agendamentos = []) {
    const fila = agendamentos.filter((a) => a.situacao === 'chegou');
    const chave = (a) => [a.prioridade ? 0 : 1, a.semHorario ? 1 : 0, a.semHorario ? 0 : a.inicioMin, a.chegouMs || 0];
    return fila.slice().sort((a, b) => { const x = chave(a), y = chave(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; });
}

const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

// ── Expediente semanal e bloqueios (etapa 4b). Expediente: { '0'..'6': [{ ini, fim }, ...] } em minutos (0 = domingo; o Firestore não aceita lista dentro de lista). Vazio = sem restrição. ──
const DIAS_SEMANA = ['0', '1', '2', '3', '4', '5', '6'];
const ALVOS_BLOQUEIO = ['clinica', 'sala', 'profissional'];

/** Limpa o expediente: só intervalos válidos (0 ≤ ini < fim ≤ 1440), até 3 por dia, ordenados e sem sobreposição. */
function normalizarExpediente(e) {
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
const temExpediente = (e) => Object.keys(normalizarExpediente(e)).length > 0;
const diaDaSemana = (dia) => String(new Date(dia + 'T12:00:00Z').getUTCDay());

/** O atendimento cabe inteiro dentro de um período do expediente? Sem expediente definido, sempre cabe. */
function dentroDoExpediente(expediente, dia, inicioMin, duracaoMin) {
    const e = normalizarExpediente(expediente);
    if (!Object.keys(e).length) return true;
    return (e[diaDaSemana(dia)] || []).some(({ ini, fim }) => inicioMin >= ini && inicioMin + duracaoMin <= fim);
}

/** Valida um bloqueio de horário (erros em lista). */
function validarBloqueio(b = {}) {
    const erros = [];
    if (!diaValido(b.dia)) erros.push('Informe um dia válido.');
    if (!ALVOS_BLOQUEIO.includes(b.alvo)) erros.push('Escolha o que será bloqueado.');
    if (b.alvo !== 'clinica' && !b.alvoId) erros.push(b.alvo === 'sala' ? 'Escolha a sala.' : 'Escolha o profissional.');
    const ini = Number(b.inicioMin), fim = Number(b.fimMin);
    if (!Number.isInteger(ini) || !Number.isInteger(fim) || ini < 0 || fim > 1440 || ini >= fim) erros.push('O horário final deve ser depois do inicial.');
    if (String(b.motivo || '').length > 120) erros.push('Motivo: no máximo 120 caracteres.');
    return erros;
}

/** Primeiro bloqueio ativo que atinge o horário (clínica toda, a sala ou o profissional). null = livre. */
function acharBloqueio(bloqueios = [], { dia, inicioMin, duracaoMin, profissionalUid, salaId }) {
    return bloqueios.find((b) => b.ativo !== false && b.dia === dia && inicioMin < b.fimMin && b.inicioMin < inicioMin + duracaoMin
        && (b.alvo === 'clinica' || (b.alvo === 'sala' && salaId && b.alvoId === salaId) || (b.alvo === 'profissional' && b.alvoId === profissionalUid))) || null;
}

module.exports = { especialidadesDoMembro, temEspecialidade, salaVinculada, DIAS_SEMANA, ALVOS_BLOQUEIO, normalizarExpediente, temExpediente, dentroDoExpediente, validarBloqueio, acharBloqueio, SITUACOES, ATIVAS, TIPOS, TRANSICOES, PAPEIS_PROFISSIONAL, PAPEIS_RECEPCAO, DURACAO_PADRAO_MIN, validarPedido, acharConflito, profissionalPodeAtender, motivoNegado, ordenarFila, hhmm, diaValido };
