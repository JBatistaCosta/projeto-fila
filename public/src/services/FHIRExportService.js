// src/services/FHIRExportService.js
// Converts care_timeline events to HL7 FHIR R4 Bundle.
// Supports export compatible with RNDS (Rede Nacional de Dados em Saúde) profiles.

import { getTimeline } from './TimelineService.js';

const FHIR_VERSION = '4.0.1';
const RNDS_SYSTEM  = {
    cns:   'http://rnds.saude.gov.br/fhir/r4/NamingSystem/cns',
    cpf:   'http://rnds.saude.gov.br/fhir/r4/NamingSystem/cpf',
    cnes:  'http://rnds.saude.gov.br/fhir/r4/NamingSystem/cnes',
    cbo:   'http://www.saude.gov.br/fhir/r4/CodeSystem/BRCBO',
    cid10: 'http://rnds.saude.gov.br/fhir/r4/CodeSystem/CID10',
    loinc: 'http://loinc.org',
    tuss:  'http://www.ans.gov.br/fhir/r4/CodeSystem/TUSS',
};

function _uuid() {
    return (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function _now() {
    return new Date().toISOString();
}

function _tsToFhir(ts) {
    if (!ts) return _now();
    if (ts.toDate) return ts.toDate().toISOString();
    return new Date(ts).toISOString();
}

// ─── Resource builders ────────────────────────────────────────────────────────

function _buildPatient(patientId, patientData) {
    const identifiers = [];
    if (patientData?.cns) {
        identifiers.push({ system: RNDS_SYSTEM.cns, value: patientData.cns });
    }
    if (patientData?.cpf) {
        identifiers.push({ system: RNDS_SYSTEM.cpf, value: patientData.cpf });
    }

    return {
        resourceType: 'Patient',
        id: patientId,
        identifier: identifiers,
        name: patientData?.name ? [{ text: patientData.name }] : undefined,
        birthDate: patientData?.birthdate || undefined,
        gender: _mapGender(patientData?.gender || patientData?.sexo),
    };
}

function _mapGender(g) {
    if (!g) return undefined;
    const gLower = String(g).toLowerCase();
    if (gLower === 'masculino' || gLower === 'm' || gLower === 'masc') return 'male';
    if (gLower === 'feminino'  || gLower === 'f' || gLower === 'fem')  return 'female';
    return 'unknown';
}

function _buildPractitioner(author) {
    const identifiers = [];
    if (author?.cns) identifiers.push({ system: RNDS_SYSTEM.cns, value: author.cns });
    return {
        resourceType: 'Practitioner',
        id: author?.id || _uuid(),
        identifier: identifiers,
        name: author?.name ? [{ text: author.name }] : undefined,
        qualification: author?.cbo ? [{
            code: { coding: [{ system: RNDS_SYSTEM.cbo, code: author.cbo, display: author.cboDesc || author.cbo }] }
        }] : undefined,
    };
}

function _buildOrganization(institutionId, config) {
    const identifiers = [];
    if (config?.cnes) identifiers.push({ system: RNDS_SYSTEM.cnes, value: config.cnes });
    return {
        resourceType: 'Organization',
        id: institutionId,
        identifier: identifiers,
        name: config?.nomeInstituicao || undefined,
        address: config?.endereco ? [{ text: `${config.endereco}, ${config.cidade || ''} ${config.uf || ''}`.trim() }] : undefined,
    };
}

function _buildEncounter(patientId, events) {
    const statusEv = [...events].reverse().find(e => e.eventType === 'status_change');
    const firstEv  = events[events.length - 1];
    const lastEv   = events[0];
    return {
        resourceType: 'Encounter',
        id:           _uuid(),
        status:       'finished',
        class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB', display: 'Ambulatório' },
        subject: { reference: `Patient/${patientId}` },
        period: {
            start: firstEv ? _tsToFhir(firstEv.timestamp) : _now(),
            end:   lastEv  ? _tsToFhir(lastEv.timestamp)  : _now(),
        },
    };
}

function _buildObservation(event, patientId, encounterId) {
    const p = event.payload || {};
    const observations = [];

    const vitals = [
        { key: 'bpSys',  code: '8480-6', display: 'Systolic blood pressure',   unit: 'mmHg', ucum: 'mm[Hg]' },
        { key: 'bpDia',  code: '8462-4', display: 'Diastolic blood pressure',  unit: 'mmHg', ucum: 'mm[Hg]' },
        { key: 'hr',     code: '8867-4', display: 'Heart rate',                unit: 'bpm',  ucum: '/min'   },
        { key: 'temp',   code: '8310-5', display: 'Body temperature',          unit: '°C',   ucum: 'Cel'    },
        { key: 'spo2',   code: '2708-6', display: 'Oxygen saturation',         unit: '%',    ucum: '%'      },
        { key: 'fr',     code: '9279-1', display: 'Respiratory rate',          unit: 'irpm', ucum: '/min'   },
        { key: 'weight', code: '29463-7',display: 'Body weight',               unit: 'kg',   ucum: 'kg'     },
        { key: 'height', code: '8302-2', display: 'Body height',               unit: 'cm',   ucum: 'cm'     },
    ];

    for (const vt of vitals) {
        if (p[vt.key] == null) continue;
        observations.push({
            resourceType: 'Observation',
            id:           event.fhirId + '-' + vt.key,
            status:       'final',
            category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
            code: { coding: [{ system: RNDS_SYSTEM.loinc, code: vt.code, display: vt.display }] },
            subject:     { reference: `Patient/${patientId}` },
            encounter:   encounterId ? { reference: `Encounter/${encounterId}` } : undefined,
            effectiveDateTime: _tsToFhir(event.timestamp),
            performer: event.author?.id ? [{ reference: `Practitioner/${event.author.id}` }] : undefined,
            valueQuantity: { value: parseFloat(p[vt.key]), unit: vt.unit, system: 'http://unitsofmeasure.org', code: vt.ucum },
        });
    }
    return observations;
}

function _buildComposition(event, patientId, encounterId, orgId) {
    const p = event.payload || {};
    return {
        resourceType: 'Composition',
        id:           event.fhirId,
        status:       'final',
        type: { coding: [{ system: 'http://loinc.org', code: '11506-3', display: 'Progress note' }] },
        subject:     { reference: `Patient/${patientId}` },
        encounter:   encounterId ? { reference: `Encounter/${encounterId}` } : undefined,
        date:        _tsToFhir(event.timestamp),
        author:      event.author?.id ? [{ reference: `Practitioner/${event.author.id}` }] : [],
        title:       'Nota de Evolução Clínica',
        section: [
            p.subjective && { title: 'Subjetivo',   code: { coding: [{ system: RNDS_SYSTEM.loinc, code: '10164-2' }] }, text: { status: 'generated', div: `<div xmlns="http://www.w3.org/1999/xhtml">${p.subjective}</div>` } },
            p.objective  && { title: 'Objetivo',    code: { coding: [{ system: RNDS_SYSTEM.loinc, code: '10160-0' }] }, text: { status: 'generated', div: `<div xmlns="http://www.w3.org/1999/xhtml">${p.objective}</div>`  } },
            p.assessment && { title: 'Avaliação',   code: { coding: [{ system: RNDS_SYSTEM.loinc, code: '51848-0' }] }, text: { status: 'generated', div: `<div xmlns="http://www.w3.org/1999/xhtml">${p.assessment}</div>` } },
            p.plan       && { title: 'Plano',       code: { coding: [{ system: RNDS_SYSTEM.loinc, code: '18776-5' }] }, text: { status: 'generated', div: `<div xmlns="http://www.w3.org/1999/xhtml">${p.plan}</div>`       } },
            p.cid10?.length && { title: 'Diagnósticos', entry: p.cid10.map(c => ({ reference: `Condition/${c.code || c}` })) },
        ].filter(Boolean),
    };
}

function _buildMedicationRequest(event, patientId, encounterId) {
    const p = event.payload || {};
    const meds = p.medications || [];
    return meds.map((m, i) => ({
        resourceType: 'MedicationRequest',
        id:           `${event.fhirId}-${i}`,
        status:       'active',
        intent:       'order',
        medicationCodeableConcept: { text: [m.name, m.dose].filter(Boolean).join(' ') },
        subject:      { reference: `Patient/${patientId}` },
        encounter:    encounterId ? { reference: `Encounter/${encounterId}` } : undefined,
        authoredOn:   _tsToFhir(event.timestamp),
        requester:    event.author?.id ? { reference: `Practitioner/${event.author.id}` } : undefined,
        dosageInstruction: [{ text: [m.dose, m.via, m.frequency].filter(Boolean).join(' | ') }],
    }));
}

function _buildMedicationAdministration(event, patientId, encounterId) {
    const p = event.payload || {};
    return {
        resourceType: 'MedicationAdministration',
        id:           event.fhirId,
        status:       p.isSuccess ? 'completed' : 'not-done',
        medicationCodeableConcept: { text: [p.medicationName, p.dose].filter(Boolean).join(' ') },
        subject:      { reference: `Patient/${patientId}` },
        context:      encounterId ? { reference: `Encounter/${encounterId}` } : undefined,
        effectiveDateTime: _tsToFhir(event.timestamp),
        performer:    event.author?.id ? [{ actor: { reference: `Practitioner/${event.author.id}` } }] : undefined,
        dosage:       { text: [p.dose, p.via].filter(Boolean).join(' ') },
        note:         p.symptom ? [{ text: `SOS: ${p.symptom}` }] : undefined,
    };
}

function _buildServiceRequest(event, patientId, encounterId) {
    const p = event.payload || {};
    return {
        resourceType: 'ServiceRequest',
        id:           event.fhirId,
        status:       'active',
        intent:       'order',
        code: {
            text: [p.examType, p.description].filter(Boolean).join(' — '),
            coding: p.cid10 ? [{ system: RNDS_SYSTEM.cid10, code: p.cid10 }] : undefined,
        },
        subject:      { reference: `Patient/${patientId}` },
        encounter:    encounterId ? { reference: `Encounter/${encounterId}` } : undefined,
        authoredOn:   _tsToFhir(event.timestamp),
        requester:    event.author?.id ? { reference: `Practitioner/${event.author.id}` } : undefined,
        note:         p.justification ? [{ text: p.justification }] : undefined,
    };
}

function _buildCondition(event, patientId, encounterId) {
    const p = event.payload || {};
    return {
        resourceType: 'Condition',
        id:           event.fhirId,
        clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: p.clinicalStatus || 'active' }] },
        code: {
            coding: p.cid10 ? [{ system: RNDS_SYSTEM.cid10, code: p.cid10, display: p.cid10Desc || p.cid10 }] : [],
            text: p.cid10Desc || p.cid10,
        },
        subject:    { reference: `Patient/${patientId}` },
        encounter:  encounterId ? { reference: `Encounter/${encounterId}` } : undefined,
        recordedDate: _tsToFhir(event.timestamp),
        recorder:   event.author?.id ? { reference: `Practitioner/${event.author.id}` } : undefined,
    };
}

// ─── Bundle assembly ─────────────────────────────────────────────────────────

export const FHIRExportService = {

    /**
     * Builds a FHIR R4 Bundle (type 'document') from care_timeline events.
     * @param {string} institutionId
     * @param {string} patientId
     * @param {Object} patientData  — patient Firestore document
     * @param {Array}  events       — care_timeline events (already fetched)
     * @returns {Object}  FHIR Bundle JSON
     */
    exportEncounterBundle(institutionId, patientId, patientData, events) {
        const config = patientData?._config || window.state?.config || {};
        const entries = [];
        const practitionerIds = new Set();

        const patient      = _buildPatient(patientId, patientData);
        const organization = _buildOrganization(institutionId, config);
        const encounter    = _buildEncounter(patientId, events);
        const encounterId  = encounter.id;

        entries.push({ fullUrl: `urn:uuid:${patientId}`,      resource: patient });
        entries.push({ fullUrl: `urn:uuid:${institutionId}`,  resource: organization });
        entries.push({ fullUrl: `urn:uuid:${encounterId}`,    resource: encounter });

        for (const event of events) {
            if (event.author?.id && !practitionerIds.has(event.author.id)) {
                practitionerIds.add(event.author.id);
                const prac = _buildPractitioner(event.author);
                entries.push({ fullUrl: `urn:uuid:${event.author.id}`, resource: prac });
            }

            switch (event.eventType) {
                case 'soap_note': {
                    const comp = _buildComposition(event, patientId, encounterId, institutionId);
                    entries.push({ fullUrl: `urn:uuid:${event.fhirId}`, resource: comp });
                    break;
                }
                case 'vital_signs': {
                    const obs = _buildObservation(event, patientId, encounterId);
                    obs.forEach(o => entries.push({ fullUrl: `urn:uuid:${o.id}`, resource: o }));
                    break;
                }
                case 'prescription': {
                    const reqs = _buildMedicationRequest(event, patientId, encounterId);
                    reqs.forEach(r => entries.push({ fullUrl: `urn:uuid:${r.id}`, resource: r }));
                    break;
                }
                case 'medication_admin': {
                    const admin = _buildMedicationAdministration(event, patientId, encounterId);
                    entries.push({ fullUrl: `urn:uuid:${event.fhirId}`, resource: admin });
                    break;
                }
                case 'exam_request': {
                    const sr = _buildServiceRequest(event, patientId, encounterId);
                    entries.push({ fullUrl: `urn:uuid:${event.fhirId}`, resource: sr });
                    break;
                }
                case 'diagnosis': {
                    const cond = _buildCondition(event, patientId, encounterId);
                    entries.push({ fullUrl: `urn:uuid:${event.fhirId}`, resource: cond });
                    break;
                }
            }
        }

        const rndsWarnings = [];
        if (!patientData?.cns) rndsWarnings.push('CNS do paciente ausente — exportação RNDS incompleta');
        if (!config?.cnes)     rndsWarnings.push('CNES da instituição ausente — exportação RNDS incompleta');

        return {
            resourceType: 'Bundle',
            id:           _uuid(),
            meta:         { lastUpdated: _now() },
            type:         'document',
            timestamp:    _now(),
            entry:        entries,
            ...(rndsWarnings.length ? { _rndsWarnings: rndsWarnings } : {}),
        };
    },

    /**
     * Generates RNDS-compatible RAC (Registro de Atendimento Clínico) Bundle.
     */
    async exportRAC(institutionId, patientId, patientData) {
        const events = await getTimeline(institutionId, patientId);
        const bundle = this.exportEncounterBundle(institutionId, patientId, patientData, events);
        bundle._rndsProfile = 'RAC';
        return bundle;
    },

    /**
     * Generates RNDS-compatible Sumário de Alta (discharge summary).
     */
    async exportSumarioAlta(institutionId, patientId, patientData) {
        const events = await getTimeline(institutionId, patientId);

        const lastSOAP  = events.find(e => e.eventType === 'soap_note');
        const diagnoses = events.filter(e => e.eventType === 'diagnosis');
        const meds      = events.filter(e => e.eventType === 'prescription');

        const config = patientData?._config || window.state?.config || {};
        const patient      = _buildPatient(patientId, patientData);
        const organization = _buildOrganization(institutionId, config);

        const composition = {
            resourceType: 'Composition',
            id:           _uuid(),
            status:       'final',
            type: { coding: [{ system: 'http://loinc.org', code: '28655-9', display: 'Attending physician Discharge summary' }] },
            subject: { reference: `Patient/${patientId}` },
            date:    _now(),
            title:   'Sumário de Alta',
            author:  lastSOAP?.author?.id ? [{ reference: `Practitioner/${lastSOAP.author.id}` }] : [],
            section: [
                diagnoses.length && {
                    title: 'Diagnósticos',
                    entry: diagnoses.map(d => ({ reference: `Condition/${d.fhirId}` })),
                },
                lastSOAP && {
                    title: 'Evolução Clínica',
                    text: { status: 'generated', div: `<div xmlns="http://www.w3.org/1999/xhtml">${lastSOAP.payload?.assessment || ''}</div>` },
                },
                meds.length && {
                    title: 'Medicamentos de Alta',
                    text: {
                        status: 'generated',
                        div: `<div xmlns="http://www.w3.org/1999/xhtml">${meds.flatMap(e => e.payload?.medications || []).map(m => `${m.name} ${m.dose || ''} ${m.via || ''}`).join('<br/>')}</div>`,
                    },
                },
            ].filter(Boolean),
        };

        return {
            resourceType: 'Bundle',
            id:           _uuid(),
            type:         'document',
            timestamp:    _now(),
            _rndsProfile: 'SumarioAlta',
            entry: [
                { fullUrl: `urn:uuid:${patientId}`,    resource: patient },
                { fullUrl: `urn:uuid:${institutionId}`,resource: organization },
                { fullUrl: `urn:uuid:${composition.id}`, resource: composition },
            ],
        };
    },
};
