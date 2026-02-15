// src/services/prescriptionService.js

// 1. Importar funções do Firestore (CDN versão 11.6.1)
import { db } from '../config/firebase.js'; // Ajuste o caminho se necessário (ex: '../src/config/firebase.js' se o arquivo estiver na raiz services)
import { 
    collection, 
    getDocs, 
    addDoc, 
    query, 
    where, 
    orderBy,
    serverTimestamp,
    doc,
    getDoc
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

export async function getInstitutionData(establishmentId) {
  const docRef = doc(db, "establishments", establishmentId);
  const docSnap = await getDoc(docRef);
  
  if (docSnap.exists()) {
    return docSnap.data();
  } else {
    console.error("Estabelecimento não encontrado!");
    return null;
  }
}

// --- Funções do Catálogo ---
export async function addMedicationToCatalog(medData) {
  return await addDoc(collection(db, "medications"), medData);
}

export async function getMedicationCatalog() {
  const snapshot = await getDocs(collection(db, "medications"));
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

// --- Funções de Templates ---
export async function savePrescriptionTemplate(userId, templateName, items) {
  return await addDoc(collection(db, "prescription_templates"), {
    userId,
    templateName,
    items,
    createdAt: new Date()
  });
}

export async function getUserTemplates(userId) {
  const q = query(collection(db, "prescription_templates"), where("userId", "==", userId));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

export async function deleteTemplate(templateId) {
    await deleteDoc(doc(db, "prescription_templates", templateId));
}

