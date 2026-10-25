// src/services/bulaAnvisaService.js
// Firestore da importação de bulas da Anvisa (tela do Super Admin). Separado da página para ela poder ser testada sem Firebase.

import { db, auth } from '../config/firebase.js';
import {
    doc, getDoc, getDocs, setDoc, collection, query, where, orderBy, limit, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

/** Já existe esse documento no banco de bulas? */
export async function bulaExiste(id) {
    const snap = await getDoc(doc(db, 'bula_texts', id));
    return snap.exists();
}

/**
 * Medicamentos do catálogo cujo registro começa com os 9 dígitos (só informativo: a bula é ligada pelo registro na hora de mostrar).
 * O catálogo guarda o registro como veio da CMED (só dígitos ou com pontuação), então tenta as duas formas.
 */
export async function buscarPerfisPorRegistro(reg9) {
    const d = String(reg9 || '').replace(/\D/g, '');
    if (d.length !== 9) return [];
    const pontuado = `${d[0]}.${d.slice(1, 5)}.${d.slice(5, 9)}`;
    const achados = new Map();
    for (const prefixo of [d, pontuado]) {
        const q = query(collection(db, 'medication_profiles'),
            orderBy('cmed.registro_anvisa'), where('cmed.registro_anvisa', '>=', prefixo), where('cmed.registro_anvisa', '<=', prefixo + ''), limit(30));
        const snap = await getDocs(q);
        snap.docs.forEach((s) => {
            const c = s.data().cmed || {};
            achados.set(s.id, { id: s.id, nome: c.trade_name || c.name || s.id });
        });
    }
    return [...achados.values()];
}

/** Grava o documento no banco de bulas (regras: só SuperAdmin escreve). */
export async function salvarBula({ id, data }) {
    await setDoc(doc(db, 'bula_texts', id), {
        ...data, collected_at: serverTimestamp(), run: 'app', by: auth.currentUser?.uid || null,
    });
}
