// src/panel/roomResolver.js
// Fonte única para resolver nomes de sala / destino de chamadas.
// Substitui as funções duplicadas:
//   • _resolveDestination()  em tv.js
//   • buildCallDest()        em main.js
//   • _resolveCallRoomName() em main.js (parcial — esta agora aceita uma fonte injetada)

/**
 * Determina o texto visível do destino de uma chamada de paciente.
 * Prioriza o campo `calledByRoom` (gravado pelo módulo no momento da chamada);
 * se ausente, infere a partir do status do paciente.
 *
 * @param {object} patient
 * @returns {string}
 */
export function buildCallDest(patient) {
    if (!patient) return 'Atendimento';
    if (patient.calledByRoom) return patient.calledByRoom;
    const s = patient.status || '';
    if (s.includes('triagem'))                          return 'Sala de Triagem';
    if (s.includes('medico') || s.includes('retorno')) return 'Consultório Médico';
    if (s.includes('rx'))                               return 'Sala de Radiologia';
    return 'Atendimento';
}

/**
 * Resolve o nome do ambiente conforme o módulo que está chamando.
 * `source` pode ser:
 *   • 'localStorage' (default) — lê doctorSettings/triageSettings/radiologySettings
 *   • um objeto { doctor, triage, radiology } com nomes pré-definidos.
 *
 * @param {'doctor'|'triage'|'radiology'|string} callType
 * @param {'localStorage'|{doctor?:string, triage?:string, radiology?:string}} [source]
 * @returns {string}
 */
export function resolveRoomName(callType, source = 'localStorage') {
    const defaults = {
        doctor:    'Consultório Médico',
        triage:    'Sala de Triagem',
        radiology: 'Sala de Radiologia',
    };
    if (typeof source === 'object' && source) {
        return source[callType] || defaults[callType] || 'Atendimento';
    }
    // localStorage source
    try {
        if (callType === 'doctor') {
            const s = JSON.parse(localStorage.getItem('doctorSettings') || '{}');
            return s.room || defaults.doctor;
        }
        if (callType === 'triage') {
            const s = JSON.parse(localStorage.getItem('triageSettings') || '{}');
            return s['triage-station'] || defaults.triage;
        }
        if (callType === 'radiology') {
            const s = JSON.parse(localStorage.getItem('radiologySettings') || '{}');
            return s['radiology-station'] || defaults.radiology;
        }
    } catch (_) { /* ignore */ }
    return defaults[callType] || 'Atendimento';
}

/**
 * Dado um paciente e a lista de filas configuradas no painel, descobre se o
 * paciente pertence a alguma delas (via `callerLocationIds`).
 * Retorna o queueId correspondente ou null se nenhum bater.
 *
 * Compatível com o filtro legado `linked_location_ids` da TV antiga: se as
 * filas tiverem o atributo opcional `_legacyLocationIds`, ele também é checado.
 *
 * @param {object} patient
 * @param {Array<{id:string, callerLocationIds?:string[], _legacyLocationIds?:string[]}>} queues
 * @returns {string|null}
 */
export function getQueueIdForPatient(patient, queues) {
    if (!patient || !Array.isArray(queues) || queues.length === 0) return null;
    const candidateIds = [
        patient.calledByLocationId,
        patient.origin_location_id,
        patient.location_id,
    ].filter(Boolean);
    // Sem locationId no paciente: o painel mostra desde que o nome da sala
    // (calledByRoom) bata por texto contra alguma sala da fila — fallback frouxo.
    const nameLower = (patient.calledByRoom || '').toLowerCase().trim();

    for (const q of queues) {
        const ids = [...(q.callerLocationIds || []), ...(q._legacyLocationIds || [])];
        if (ids.length === 0) {
            // Fila sem restrição de salas: aceita tudo.
            return q.id;
        }
        if (candidateIds.some(id => ids.includes(id))) return q.id;
        // Fallback por nome (para chamadas legadas sem location_id):
        if (nameLower && q._allowedRoomNames) {
            if (q._allowedRoomNames.some(n => n.toLowerCase() === nameLower)) return q.id;
        }
    }
    return null;
}
