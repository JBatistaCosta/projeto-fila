// src/utils/clinicaAtendimento.js
// Perfil de atendimento e fila por sala (aba "Atendimento" da clínica). Só decide o que MOSTRAR; quem decide é o servidor.
import { PAPEIS_PROFISSIONAL, profissionalPodeAtender, ordenarFila, salaVinculada } from './clinicaAgenda.js';

export const ROTULO_PERFIL = { medico: 'Médico', odonto: 'Dentista', enfermeiro: 'Enfermeiro', tecnico_enf: 'Técnico de enfermagem' };
// Tipos de sala que cada perfil usa ('outra' serve a todos). O vínculo da pessoa com a sala é que manda; isto só evita misturar perfis.
export const SALAS_DO_PERFIL = {
    medico: ['consultorio', 'procedimento', 'exames', 'outra'],
    odonto: ['odontologica', 'outra'],
    enfermeiro: ['procedimento', 'exames', 'outra'],
    tecnico_enf: ['procedimento', 'exames', 'outra'],
};

/** Perfis de visualização que a pessoa pode usar = os papéis profissionais que ela tem. */
export const perfisDisponiveis = (papeis = []) => PAPEIS_PROFISSIONAL.filter((p) => papeis.includes(p));

/** Perfil escolhido, se ainda valer; senão o primeiro disponível. */
export const perfilValido = (escolhido, papeis = []) => { const l = perfisDisponiveis(papeis); return l.includes(escolhido) ? escolhido : (l[0] || ''); };

/** Salas ativas vinculadas à pessoa que servem a este perfil. */
export function salasDoPerfil({ perfil, membro = {}, salas = [] }) {
    const tipos = SALAS_DO_PERFIL[perfil] || [];
    return salas.filter((s) => s.ativa !== false && salaVinculada(membro, s.id) && tipos.includes(s.tipo));
}

/** O perfil atende este tipo? (mesma regra da marcação) */
export const perfilAtendeTipo = (perfil, membro = {}, tipo) => profissionalPodeAtender({ papeis: [perfil], procedimentosHabilitados: membro.procedimentosHabilitados || [] }, tipo);

/**
 * Fila e atendimento em curso do perfil: pacientes que chegaram e são meus OU estão em sala vinculada a mim,
 * só dos tipos que o perfil atende. `emAtendimento` = o que eu estou atendendo agora.
 */
export function atendimentoDoPerfil({ agendamentos = [], uid, perfil, membro = {}, salas = [] }) {
    const minhasSalas = salasDoPerfil({ perfil, membro, salas });
    const ids = new Set(minhasSalas.map((s) => s.id));
    const serve = (a) => perfilAtendeTipo(perfil, membro, a.tipo) && (a.profissionalUid === uid || (a.salaId && ids.has(a.salaId)));
    return {
        salas: minhasSalas,
        fila: ordenarFila(agendamentos.filter(serve)),
        emAtendimento: agendamentos.filter((a) => a.situacao === 'em_atendimento' && a.profissionalUid === uid),
        atendidosHoje: agendamentos.filter((a) => a.situacao === 'atendido' && a.profissionalUid === uid).length,
    };
}

/** Que tipo de página de atendimento abrir: depende do tipo do atendimento e do perfil. */
export function modeloAtendimento(a = {}, perfil = '') {
    if (a.tipo === 'exame') return 'exame';
    if (a.tipo === 'procedimento') return 'procedimento';
    return perfil === 'odonto' ? 'consulta_odonto' : 'consulta';
}
