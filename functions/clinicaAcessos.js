'use strict';
// Log de acessos da clínica particular (etapa 3a). Ver docs/clinica-particular-plano.md.
// O log guarda QUEM fez o quê e QUANDO, nunca o conteúdo do paciente (minimização, LGPD).

const ACOES = ['criou', 'editou', 'arquivou', 'reativou', 'abriu', 'abriu_clinico', 'editou_clinico'];

/** Ação de uma gravação em clinicas/{c}/pacientes/{p}, a partir dos dados antes/depois (null = não existia/apagado). */
function acaoDaGravacao(antes, depois) {
    if (!depois) return null;                       // apagar não é permitido pelas regras; se acontecer, o servidor ignora
    if (!antes) return 'criou';
    if (antes.arquivado !== true && depois.arquivado === true) return 'arquivou';
    if (antes.arquivado === true && depois.arquivado !== true) return 'reativou';
    return 'editou';
}

/** Linha do log. `uid` vem de `atualizadoPor` (as regras exigem que seja o próprio autor). */
function linhaDeLog({ acao, uid, pacienteId, nomePaciente = '' }) {
    if (!ACOES.includes(acao)) throw new Error('ação inválida');
    return { acao, uid: String(uid || ''), pacienteId: String(pacienteId || ''), paciente: String(nomePaciente || '').slice(0, 120) };
}

module.exports = { ACOES, acaoDaGravacao, linhaDeLog };
