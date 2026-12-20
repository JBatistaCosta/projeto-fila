// src/services/revisaoLaudosUsService.js
// Revisões dos modelos de laudo US (laudos_us_revisao). Leitura: usuário logado; gravação: só Super Admin.
import { db } from '../config/firebase.js';
import { collection, doc, getDocs, writeBatch } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

export async function carregarRevisoesLaudos() {
    const snap = await getDocs(collection(db, 'laudos_us_revisao'));
    const r = {}; snap.forEach((d) => { r[d.id] = d.data(); });
    return r;
}

/** `itens`: [{ id, doc }] (poucas dezenas; cabe em um lote). */
export async function salvarRevisoesLaudos(itens) {
    const b = writeBatch(db);
    itens.forEach(({ id, doc: d }) => b.set(doc(db, 'laudos_us_revisao', id), d));
    await b.commit();
}
