// src/services/pharmacyValidationService.js
// Serviço de validação farmacêutica: fila, validação, intervenções.

import { db } from '../config/firebase.js';
import {
    collection, collectionGroup, doc, getDoc, getDocs,
    addDoc, updateDoc, query, where, orderBy, limit,
    serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Calcula o pharmacy_status inicial de uma prescrição com base nos itens.
 * Gate híbrido: apenas is_high_alert ou lista_344 geram pendente_validacao.
 * @param {Array} items
 * @returns {'pendente_validacao'|'validada'}
 */
export function calcPharmacyStatus(items = []) {
    const needsGate = items.some(it => it.is_high_alert === true || !!it.lista_344);
    return needsGate ? 'pendente_validacao' : 'validada';
}

// ── Fila de Validação ─────────────────────────────────────────────────────────

/**
 * Busca todas as prescrições pendentes de validação para a instituição.
 * As prescrições ficam em patients[].hospitalPrescriptions[] — precisamos
 * varrer todos os pacientes em atendimento que tenham ao menos uma prescrição
 * com pharmacy_status = 'pendente_validacao'.
 *
 * @param {string} institutionId
 * @returns {Promise<Array<{patientId, patientName, bed, prescIndex, presc}>>}
 */
export async function fetchValidationQueue(institutionId) {
    if (!institutionId) return [];

    const patientsSnap = await getDocs(
        query(
            collection(db, 'institutions', institutionId, 'patients'),
            where('status', 'in', ['em-atendimento', 'em-retorno', 'em-observacao', 'internado'])
        )
    );

    const queue = [];
    patientsSnap.forEach(pdoc => {
        const p = pdoc.data();
        const prescs = p.hospitalPrescriptions || [];
        prescs.forEach((presc, idx) => {
            if (presc.pharmacy_status === 'pendente_validacao') {
                queue.push({
                    patientId:   pdoc.id,
                    patientName: p.name || '—',
                    bed:         presc.bed || p.bed || '—',
                    prescIndex:  idx,
                    presc,
                });
            }
        });
    });

    // Ordena por data de criação (mais antiga primeiro)
    queue.sort((a, b) => {
        const ta = new Date(a.presc.createdAt || 0).getTime();
        const tb = new Date(b.presc.createdAt || 0).getTime();
        return ta - tb;
    });

    return queue;
}

// ── Validar Prescrição ────────────────────────────────────────────────────────

/**
 * Marca uma prescrição como validada pelo farmacêutico.
 *
 * @param {string} institutionId
 * @param {string} patientId
 * @param {number} prescIndex  Índice em hospitalPrescriptions[]
 * @param {{ pharmacistId: string, crfDisplay: string, notes?: string }} pharmacist
 */
export async function validatePrescription(institutionId, patientId, prescIndex, pharmacist) {
    const patRef = doc(db, 'institutions', institutionId, 'patients', patientId);
    const snap = await getDoc(patRef);
    if (!snap.exists()) throw new Error('Paciente não encontrado.');

    const prescs = [...(snap.data().hospitalPrescriptions || [])];
    if (!prescs[prescIndex]) throw new Error('Prescrição não encontrada.');

    prescs[prescIndex] = {
        ...prescs[prescIndex],
        pharmacy_status: 'validada',
        validation: {
            pharmacistId: pharmacist.pharmacistId,
            crfDisplay:   pharmacist.crfDisplay || '',
            validatedAt:  new Date().toISOString(),
            notes:        pharmacist.notes || '',
        },
    };

    await updateDoc(patRef, { hospitalPrescriptions: prescs });
}

// ── Suspender Item ────────────────────────────────────────────────────────────

/**
 * Suspende um item específico dentro de uma prescrição.
 * Não altera o pharmacy_status da prescrição — o médico ainda tem acesso.
 */
export async function suspendItem(institutionId, patientId, prescIndex, itemIndex, reason, pharmacistId) {
    const patRef = doc(db, 'institutions', institutionId, 'patients', patientId);
    const snap = await getDoc(patRef);
    if (!snap.exists()) throw new Error('Paciente não encontrado.');

    const prescs = [...(snap.data().hospitalPrescriptions || [])];
    const items  = [...(prescs[prescIndex]?.items || [])];
    if (!items[itemIndex]) throw new Error('Item não encontrado.');

    items[itemIndex] = { ...items[itemIndex], suspended: true, suspendedReason: reason, suspendedBy: pharmacistId, suspendedAt: new Date().toISOString() };
    prescs[prescIndex] = { ...prescs[prescIndex], items };

    await updateDoc(patRef, { hospitalPrescriptions: prescs });
}

// ── Criar Intervenção ─────────────────────────────────────────────────────────

/**
 * Registra uma intervenção farmacêutica (alergia, dose, via, interação, outro).
 *
 * @param {string} institutionId
 * @param {Object} intervention  { prescriptionId, patientId, itemName, type, suggestion, pharmacistId }
 * @returns {Promise<string>} ID do documento criado
 */
export async function createIntervention(institutionId, intervention) {
    const ref = await addDoc(
        collection(db, 'institutions', institutionId, 'pharmacy_interventions'),
        {
            ...intervention,
            status: 'pendente',
            createdAt: serverTimestamp(),
        }
    );
    return ref.id;
}

// ── Aceitar / Recusar Intervenção ─────────────────────────────────────────────

export async function resolveIntervention(institutionId, interventionId, accepted, resolvedBy) {
    await updateDoc(
        doc(db, 'institutions', institutionId, 'pharmacy_interventions', interventionId),
        {
            status: accepted ? 'aceita' : 'recusada',
            resolvedBy,
            resolvedAt: serverTimestamp(),
        }
    );
}
