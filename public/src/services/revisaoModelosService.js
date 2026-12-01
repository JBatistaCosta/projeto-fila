// src/services/revisaoModelosService.js
// Revisões dos modelos de prescrição (modelos_prescricao_revisao). Leitura: usuário logado; gravação: só Super Admin.
import { db } from '../config/firebase.js';
import { collection, doc, getDocs, writeBatch } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

/** Todas as revisões: { idModelo: documento }. */
export async function carregarRevisoesModelos() {
    const snap = await getDocs(collection(db, 'modelos_prescricao_revisao'));
    const r = {}; snap.forEach((d) => { r[d.id] = d.data(); });
    return r;
}

/** Grava as revisões em blocos de até 400 (limite do Firestore é 500 por lote). `itens`: [{ id, doc }]. */
export async function salvarRevisoesModelos(itens) {
    for (let i = 0; i < itens.length; i += 400) {
        const b = writeBatch(db);
        itens.slice(i, i + 400).forEach(({ id, doc: d }) => b.set(doc(db, 'modelos_prescricao_revisao', id), d));
        await b.commit();
    }
}
