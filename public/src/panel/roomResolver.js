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
/**
 * Normaliza string para comparação tolerante: minúsculas, sem acentos, sem
 * espaços duplos, trim. Evita falsos negativos por "Triagem " vs "triagem".
 */
function _normalize(str) {
    return (str || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // remove acentos
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

export function getQueueIdForPatient(patient, queues) {
    if (!patient || !Array.isArray(queues) || queues.length === 0) return null;

    const candidateIds = [
        patient.calledByLocationId,
        patient.origin_location_id,
        patient.location_id,
    ].filter(Boolean);

    // Fallback por nome: normalizado para tolerar case, acentos e espaços.
    const nameNorm = _normalize(patient.calledByRoom);

    for (const q of queues) {
        const ids = [...(q.callerLocationIds || []), ...(q._legacyLocationIds || [])];

        if (ids.length === 0) {
            // Fila sem restrição de salas: aceita qualquer chamado.
            return q.id;
        }

        // Correspondência por ID (precisa exata — IDs são strings canônicas).
        if (candidateIds.some(id => ids.includes(id))) return q.id;

        // Fallback por nome normalizado (chamadas sem location_id configurado).
        // Cruza patient.calledByRoom contra _allowedRoomNames da fila.
        if (nameNorm && Array.isArray(q._allowedRoomNames) && q._allowedRoomNames.length > 0) {
            if (q._allowedRoomNames.some(n => _normalize(n) === nameNorm)) return q.id;
        }
    }
    return null;
}
