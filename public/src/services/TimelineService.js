// src/services/TimelineService.js
// Event sourcing for patient care — HL7 FHIR R4 aligned schema
// Writes immutable events to institutions/{instId}/patients/{patientId}/care_timeline
// Subcollection persists even after parent doc deletion (archived patients).

import { db, state } from '../core/firebaseConfig.js';
import {
    collection, doc, addDoc, onSnapshot,
    query, orderBy, getDocs, serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// ─── FHIR R4 resource type mapping ───────────────────────────────────────────
export const FHIR_TYPE = {
    // Core workflow events
    status_change:      'AuditEvent',
    triage:             'Encounter',
    soap_note:          'Composition',
    prescription:       'MedicationRequest',
    medication_admin:   'MedicationAdministration',
    exam_request:       'ServiceRequest',
    vital_signs:        'Observation',
    diagnosis:          'Condition',
    observation:        'AuditEvent',
    // Clinical evolution & allied health notes
    medical_evolution:  'Composition',
    nursing_evolution:  'Composition',
    technician_note:    'Composition',
    physiotherapy:      'Composition',
    social_work:        'Composition',
    nutrition:          'Composition',
    psychology:         'Composition',
    interconsult:       'Composition',
};

function _fhirId() {
    return (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function _timelinePath(institutionId, patientId) {
    return `institutions/${institutionId}/patients/${patientId}/care_timeline`;
}

/**
 * Builds a timeline event document (without writing it).
 * Used by patientStatusEngine to include the write inside a transaction.
 */
export function buildTimelineEvent(eventType, payload, authorOverride = {}) {
    return {
        fhirId: _fhirId(),
        fhirResourceType: FHIR_TYPE[eventType] || 'AuditEvent',
        eventType,
        timestamp: serverTimestamp(),
        sector: authorOverride.sector || state.currentSector || null,
        author: {
            id:      authorOverride.id      || state.user?.uid           || null,
            name:    authorOverride.name    || state.userDisplayName     || null,
            role:    authorOverride.role    || state.userTitle           || null,
            cns:     authorOverride.cns     || state.profissional_cns    || null,
            cbo:     authorOverride.cbo     || state.profissional_cbo    || null,
            cboDesc: authorOverride.cboDesc || state.profissional_cboDesc || null,
        },
        payload: payload || {},
    };
}

/**
 * Writes an immutable event to the patient's care_timeline.
 * Non-blocking — failures are logged but never interrupt clinical flow.
 *
 * @param {string} institutionId
 * @param {string} patientId
 * @param {string} eventType  — key of FHIR_TYPE
 * @param {Object} payload    — event-specific clinical data
 * @param {Object} [authorOverride]
 * @returns {Promise<string|undefined>}  auto-generated doc ID
 */
export async function addTimelineEvent(institutionId, patientId, eventType, payload, authorOverride = {}) {
    if (!institutionId || !patientId || !eventType) return;
    try {
        const event = buildTimelineEvent(eventType, payload, authorOverride);
        const ref = await addDoc(collection(db, _timelinePath(institutionId, patientId)), event);
        return ref.id;
    } catch (e) {
        console.warn('[TimelineService] addEvent failed:', e.message);
    }
}

/**
 * Real-time subscription to the patient's care_timeline.
 * @param {string} institutionId
 * @param {string} patientId
 * @param {Function} callback  receives (events: Array)
 * @returns {Function} unsubscribe
 */
export function subscribeTimeline(institutionId, patientId, callback) {
    const q = query(
        collection(db, _timelinePath(institutionId, patientId)),
        orderBy('timestamp', 'desc')
    );
    return onSnapshot(q,
        snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
        err  => { console.warn('[TimelineService] snapshot error:', err.message); callback([]); }
    );
}

/**
 * One-shot fetch (for archived patients where real-time isn't needed).
 * Tries the active patients path first; falls back to atendimentos_historico
 * path for patients that were archived before the dual-write was in place.
 * @param {string} institutionId
 * @param {string} patientId
 * @param {boolean} [archived]  When true also tries atendimentos_historico path
 * @returns {Promise<Array>}
 */
export async function getTimeline(institutionId, patientId, archived = false) {
    const fetchPath = async (path) => {
        try {
            const snap = await getDocs(query(collection(db, path), orderBy('timestamp', 'desc')));
            return snap.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (_) { return []; }
    };

    const primary = await fetchPath(_timelinePath(institutionId, patientId));

    if (!archived || primary.length > 0) return primary;

    // Fallback: archived subcollection path
    const archivePath = `institutions/${institutionId}/atendimentos_historico/${patientId}/care_timeline`;
    return fetchPath(archivePath);
}
