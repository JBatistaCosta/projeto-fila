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

/** Pode `papeis`/`uid` mudar a situação? Devolve '' se sim, ou o motivo. */
function motivoNegado({ de, para, papeis = [], uid = '', profissionalUid = '' }) {
    const quem = TRANSICOES[de]?.[para];
    if (!quem) return 'Essa mudança de situação não é permitida.';
    const recepcao = papeis.some((p) => PAPEIS_RECEPCAO.includes(p));
    if (quem === 'recepcao') return recepcao ? '' : 'Só a recepção ou o administrador faz isso.';
    if (papeis.includes('admin') || (profissionalUid === uid && papeis.some((p) => PAPEIS_PROFISSIONAL.includes(p)))) return '';
    return 'Só o profissional deste atendimento (ou o administrador) faz isso.';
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

module.exports = { SITUACOES, ATIVAS, TIPOS, TRANSICOES, PAPEIS_PROFISSIONAL, PAPEIS_RECEPCAO, DURACAO_PADRAO_MIN, validarPedido, acharConflito, profissionalPodeAtender, motivoNegado, ordenarFila, hhmm, diaValido };
