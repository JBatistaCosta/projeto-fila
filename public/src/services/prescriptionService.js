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

// --- Dados da Instituição ---
export async function getInstitutionData(establishmentId) {
  try {
    const docRef = doc(db, "establishments", establishmentId);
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
      // Adicionamos createdAt para ordenação futura se necessário
      return await addDoc(collection(db, "medications"), { 
          ...medData,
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
    await updateDoc(doc(db, "medications", id), medData);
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