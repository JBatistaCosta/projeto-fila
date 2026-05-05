// src/services/pharmacyStockService.js
// Estoque real por lote/validade, dispensação FEFO e pedidos ao almoxarifado.
//
// Coleções Firestore:
//   institutions/{id}/medication_stock/{lotId}
//   institutions/{id}/dispensations/{dispId}
//   institutions/{id}/purchase_orders/{ordId}

import { db } from '../config/firebase.js';
import {
    collection, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc,
    query, where, orderBy, runTransaction, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// ══════════════════════════════════════════════════════════════════════════════
// ── ESTOQUE ───────────────────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Registra entrada de estoque (recebimento de NF ou ajuste manual).
 *
 * @param {string} institutionId
 * @param {Object} entry
 * @param {string}  entry.medicationName   Nome do medicamento
 * @param {string}  [entry.medicationId]   ID no catálogo global (opcional)
 * @param {string}  entry.lot              Número do lote
 * @param {string}  entry.expirationDate   ISO date string 'YYYY-MM-DD'
 * @param {number}  entry.quantity         Quantidade recebida
 * @param {string}  [entry.sectorId]       Setor destino (vazio = central)
 * @param {string}  [entry.sectorName]
 * @param {number}  [entry.minStock]       Estoque mínimo para alerta (0 = sem alerta)
 * @param {number}  [entry.unitCost]       Custo unitário R$
 * @param {string}  [entry.nfNumber]       Número da nota fiscal
 * @param {string}  [entry.supplierId]     Fornecedor
 * @param {string}  [entry.receivedBy]     UID do farmacêutico
 * @returns {Promise<string>} ID do documento criado
 */
export async function addStockEntry(institutionId, entry) {
    if (!institutionId)       throw new Error('institutionId obrigatório.');
    if (!entry.medicationName) throw new Error('Nome do medicamento obrigatório.');
    if (!entry.lot)            throw new Error('Número do lote obrigatório.');
    if (!entry.expirationDate) throw new Error('Data de validade obrigatória.');
    if (!entry.quantity || entry.quantity <= 0) throw new Error('Quantidade inválida.');

    const ref = await addDoc(
        collection(db, 'institutions', institutionId, 'medication_stock'),
        {
            medicationName:  entry.medicationName,
            medicationId:    entry.medicationId    || null,
            lot:             entry.lot,
            expirationDate:  entry.expirationDate,
            quantity:        Number(entry.quantity),
            minStock:        Number(entry.minStock  || 0),
            sectorId:        entry.sectorId         || 'central',
            sectorName:      entry.sectorName       || 'Central',
            unitCost:        Number(entry.unitCost  || 0),
            nfNumber:        entry.nfNumber         || null,
            supplierId:      entry.supplierId       || null,
            receivedBy:      entry.receivedBy       || null,
            receivedAt:      serverTimestamp(),
            institutionId,
        }
    );
    return ref.id;
}

/**
 * Retorna todo o estoque da instituição, opcionalmente filtrado.
 *
 * @param {string} institutionId
 * @param {Object} [filters]
 * @param {string} [filters.sectorId]
 * @param {string} [filters.medicationName]  substring search (client-side)
 * @returns {Promise<Array>}
 */
export async function fetchStock(institutionId, filters = {}) {
    if (!institutionId) return [];

    let q = query(
        collection(db, 'institutions', institutionId, 'medication_stock'),
        orderBy('expirationDate', 'asc')
    );
    if (filters.sectorId) {
        q = query(
            collection(db, 'institutions', institutionId, 'medication_stock'),
            where('sectorId', '==', filters.sectorId),
            orderBy('expirationDate', 'asc')
        );
    }

    const snap = await getDocs(q);
    let docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    if (filters.medicationName) {
        const term = filters.medicationName.toLowerCase();
        docs = docs.filter(d => (d.medicationName || '').toLowerCase().includes(term));
    }

    return docs;
}

/**
 * Retorna lotes FEFO (first-expired-first-out) de um medicamento em um setor.
 * Lotes com qty > 0, ordenados por expirationDate ASC.
 */
export async function fetchFefoLots(institutionId, medicationName, sectorId) {
    const allStock = await fetchStock(institutionId, { sectorId, medicationName });
    return allStock
        .filter(s => s.quantity > 0 && s.medicationName === medicationName)
        .sort((a, b) => new Date(a.expirationDate) - new Date(b.expirationDate));
}

/**
 * Lista medicamentos com estoque abaixo do mínimo configurado.
 */
export async function fetchLowStock(institutionId) {
    const stock = await fetchStock(institutionId);
    // Agrupa por (medicationName + sectorId) e soma quantidades
    const grouped = new Map();
    for (const s of stock) {
        const key = `${s.medicationName}||${s.sectorId}`;
        if (!grouped.has(key)) grouped.set(key, { ...s, quantity: 0 });
        grouped.get(key).quantity += s.quantity;
    }
    return [...grouped.values()].filter(s => s.minStock > 0 && s.quantity <= s.minStock);
}

/**
 * Lista medicamentos com validade próxima (em N dias).
 */
export async function fetchExpiringStock(institutionId, days = 30) {
    const stock = await fetchStock(institutionId);
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + days);
    return stock.filter(s => {
        if (!s.expirationDate || s.quantity <= 0) return false;
        return new Date(s.expirationDate) <= cutoff;
    });
}

// ══════════════════════════════════════════════════════════════════════════════
// ── DISPENSAÇÃO (FEFO) ────────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Registra dispensação de um medicamento aplicando FEFO.
 * Decrementa estoque atomicamente via Firestore transaction.
 *
 * @param {string} institutionId
 * @param {Object} disp
 * @param {string}  disp.medicationName
 * @param {number}  disp.quantity          Total a dispensar
 * @param {string}  disp.sectorId
 * @param {string}  disp.sectorName
 * @param {string}  [disp.patientId]
 * @param {string}  [disp.patientName]
 * @param {number}  [disp.prescriptionIndex]
 * @param {string}  [disp.technicianId]    UID do auxiliar
 * @returns {Promise<Array<{lotId, lot, dispensed}>>}  Lotes consumidos
 */
export async function dispense(institutionId, disp) {
    if (!institutionId)       throw new Error('institutionId obrigatório.');
    if (!disp.medicationName) throw new Error('Nome do medicamento obrigatório.');
    if (!disp.quantity || disp.quantity <= 0) throw new Error('Quantidade inválida.');

    const fefoLots = await fetchFefoLots(institutionId, disp.medicationName, disp.sectorId);

    let remaining = Number(disp.quantity);
    const consumed = [];

    // Verifica disponibilidade total antes de confirmar
    const totalAvailable = fefoLots.reduce((s, l) => s + l.quantity, 0);
    if (totalAvailable < remaining) {
        throw new Error(`Estoque insuficiente. Disponível: ${totalAvailable}, solicitado: ${remaining}.`);
    }

    await runTransaction(db, async (tx) => {
        for (const lotEntry of fefoLots) {
            if (remaining <= 0) break;

            const lotRef  = doc(db, 'institutions', institutionId, 'medication_stock', lotEntry.id);
            const lotSnap = await tx.get(lotRef);
            if (!lotSnap.exists()) continue;

            const available = lotSnap.data().quantity;
            const take = Math.min(available, remaining);

            tx.update(lotRef, { quantity: available - take });
            consumed.push({ lotId: lotEntry.id, lot: lotEntry.lot, dispensed: take, expirationDate: lotEntry.expirationDate });
            remaining -= take;
        }

        // Registra o evento de dispensação
        const dispRef = doc(collection(db, 'institutions', institutionId, 'dispensations'));
        tx.set(dispRef, {
            medicationName:    disp.medicationName,
            medicationId:      disp.medicationId    || null,
            quantityTotal:     Number(disp.quantity),
            lotsConsumed:      consumed,
            sectorId:          disp.sectorId        || 'central',
            sectorName:        disp.sectorName      || '',
            patientId:         disp.patientId        || null,
            patientName:       disp.patientName      || null,
            prescriptionIndex: disp.prescriptionIndex ?? null,
            technicianId:      disp.technicianId     || null,
            dispensedAt:       serverTimestamp(),
            institutionId,
        });
    });

    return consumed;
}

/**
 * Histórico de dispensações por paciente.
 */
export async function fetchDispensationHistory(institutionId, patientId) {
    const q = query(
        collection(db, 'institutions', institutionId, 'dispensations'),
        where('patientId', '==', patientId),
        orderBy('dispensedAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/**
 * Todas as dispensações da instituição no mês.
 */
export async function fetchDispensations(institutionId) {
    const q = query(
        collection(db, 'institutions', institutionId, 'dispensations'),
        orderBy('dispensedAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// ══════════════════════════════════════════════════════════════════════════════
// ── PEDIDOS AO ALMOXARIFADO ───────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Cria um pedido de reposição de estoque.
 */
export async function createPurchaseOrder(institutionId, order) {
    const ref = await addDoc(
        collection(db, 'institutions', institutionId, 'purchase_orders'),
        {
            medicationName:  order.medicationName,
            medicationId:    order.medicationId    || null,
            requestedQty:    Number(order.requestedQty || 0),
            sectorId:        order.sectorId         || 'central',
            sectorName:      order.sectorName       || 'Central',
            status:          'pendente',
            requestedBy:     order.requestedBy      || null,
            notes:           order.notes            || null,
            requestedAt:     serverTimestamp(),
            attendedAt:      null,
        }
    );
    return ref.id;
}

export async function fetchPurchaseOrders(institutionId) {
    const q = query(
        collection(db, 'institutions', institutionId, 'purchase_orders'),
        orderBy('requestedAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function attendPurchaseOrder(institutionId, orderId) {
    await updateDoc(
        doc(db, 'institutions', institutionId, 'purchase_orders', orderId),
        { status: 'atendido', attendedAt: serverTimestamp() }
    );
}

/**
 * Retorna os locais configurados com estoque (hospital_locations com has_stock = true).
 * @param {string} institutionId
 * @returns {Promise<Array<{id, name, type_code}>>}
 */
export async function fetchPharmacySectors(institutionId) {
    if (!institutionId) return [];
    const q = query(
        collection(db, 'hospital_locations'),
        where('institution_id', '==', institutionId),
        where('has_stock', '==', true)
    );
    const snap = await getDocs(q);
    const locs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    // Ordena por posição se disponível
    locs.sort((a, b) => (a.position ?? 99) - (b.position ?? 99));
    return locs;
}
