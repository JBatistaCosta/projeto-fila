// src/services/prescriptionService.js

// 1. Importa a instância do banco (certifique-se que firebase.js exporta 'db')
import { db } from '../config/firebase.js'; 

// 2. Importa as funções do SDK (Adicionado deleteDoc que faltava)
import { 
    collection, 
    getDocs, 
    addDoc, 
    deleteDoc, // <--- Faltava esta importação
    query, 
    where, 
    doc, 
    getDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// --- Dados da Instituição ---
export async function getInstitutionData(establishmentId) {
  // Nota: establishmentId deve ser o UID do usuário logado
  try {
    // Busca configurações principais (se estiverem em subcoleção, ajuste o caminho)
    // Exemplo: doc(db, "establishments", establishmentId, "configurations", "main")
    // O código abaixo busca o documento raiz do usuário:
    const docRef = doc(db, "establishments", establishmentId);
    const docSnap = await getDoc(docRef);
    
    if (docSnap.exists()) {
      return docSnap.data();
    } else {
      console.warn("Dados da instituição não encontrados.");
      return null;
    }
  } catch (error) {
    console.error("Erro ao buscar instituição:", error);
    return null;
  }
}

// --- Funções do Catálogo de Medicamentos ---

// AVISO: Esta função falhará se as regras de segurança estiverem como "allow write: if false"
export async function addMedicationToCatalog(medData) {
  try {
      return await addDoc(collection(db, "medications"), medData);
  } catch (error) {
      console.error("Erro de permissão ou rede ao salvar medicamento:", error);
      throw error;
  }
}

export async function getMedicationCatalog() {
  try {
      const snapshot = await getDocs(collection(db, "medications"));
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  } catch (error) {
      console.error("Erro ao carregar catálogo:", error);
      return [];
  }
}

// --- Funções de Templates de Prescrição ---

export async function savePrescriptionTemplate(userId, templateName, items) {
  // Salva com o userId para garantir que a Regra de Segurança permita
  return await addDoc(collection(db, "prescription_templates"), {
    userId,
    templateName,
    items,
    createdAt: serverTimestamp() // Uso correto do timestamp do servidor
  });
}

export async function getUserTemplates(userId) {
  // OBRIGATÓRIO: O 'where' deve bater com a regra de segurança resource.data.userId
  const q = query(
      collection(db, "prescription_templates"), 
      where("userId", "==", userId)
  );
  
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

export async function deleteTemplate(templateId) {
    // Agora deleteDoc está importado e funcionará
    await deleteDoc(doc(db, "prescription_templates", templateId));
}