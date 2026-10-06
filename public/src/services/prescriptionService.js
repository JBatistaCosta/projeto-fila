// src/services/prescriptionService.js

import { db } from '../config/firebase.js';
import {
  collection,
  getDocs,
  addDoc,
  deleteDoc,
  updateDoc,
  query,
  where,
  doc,
  getDoc,
  serverTimestamp,
  increment
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";

// --- Dados da Instituição ---
export async function getInstitutionData(establishmentId) {
  try {
    const docRef = doc(db, "institutions", establishmentId);
    const docSnap = await getDoc(docRef);
    return docSnap.exists() ? docSnap.data() : null;
  } catch (error) {
    console.error("Erro ao buscar instituição:", error);
    return null;
  }
}

// --- CRUD DE MEDICAMENTOS (ATUALIZADO) ---

export async function addMedicationToCatalog(medData) {
  try {
    const uid = getAuth().currentUser?.uid;
    if (!uid) throw new Error('Usuário não autenticado.');
    // `createdBy` é exigido pelas regras do Firestore (dono do cadastro); nunca vem do formulário
    const { createdBy: _ignorado, ...data } = medData;
    // Adicionamos createdAt para ordenação futura se necessário
    return await addDoc(collection(db, "medications"), {
      ...data,
      createdBy: uid,
      usageCount: 0, // Inicia com 0 usos
      createdAt: serverTimestamp()
    });
  } catch (error) {
    console.error("Erro ao salvar medicamento:", error);
    throw error;
  }
}

export async function getMedicationCatalog() {
  try {
    // DICA: Em produção, podes adicionar orderBy('name') aqui
    const snapshot = await getDocs(collection(db, "medications"));
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  } catch (error) {
    console.error("Erro ao carregar catálogo:", error);
    return [];
  }
}

// NOVAS FUNÇÕES ADICIONADAS
export async function updateMedicationInCatalog(id, medData) {
  const ref = doc(db, "medications", id);
  const { createdBy: _ignorado, ...payload } = medData; // o dono não vem do formulário

  // Cadastro antigo (sem dono): quem edita passa a ser o dono (ver regras de `medications`).
  // Atualizações só de contador (usageCount/protocols) não reivindicam o cadastro.
  const editsMore = Object.keys(payload).some(k => k !== 'usageCount' && k !== 'protocols');
  const uid = getAuth().currentUser?.uid;
  if (editsMore && uid) {
    const current = await getDoc(ref);
    if (current.exists() && !current.data().createdBy) payload.createdBy = uid;
  }

  await updateDoc(ref, payload);
}

export async function deleteMedicationFromCatalog(id) {
  await deleteDoc(doc(db, "medications", id));
}

// --- NOVA FUNÇÃO: Incrementar Uso ---
export async function incrementMedicationUsage(id) {
  if (!id) return;
  try {
    const ref = doc(db, "medications", id);
    // O Firestore incrementa atomicamente (seguro mesmo com vários usuários)
    await updateDoc(ref, {
      usageCount: increment(1)
    });
  } catch (error) {
    console.error("Erro ao computar frequência:", error);
  }
}

// --- Funções de Templates de Prescrição ---

export async function savePrescriptionTemplate(userId, templateName, items) {
  return await addDoc(collection(db, "prescription_templates"), {
    userId,
    templateName,
    items,
    createdAt: serverTimestamp()
  });
}

export async function getUserTemplates(userId) {
  const q = query(
    collection(db, "prescription_templates"),
    where("userId", "==", userId)
  );

  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

export async function deleteTemplate(templateId) {
  await deleteDoc(doc(db, "prescription_templates", templateId));
}