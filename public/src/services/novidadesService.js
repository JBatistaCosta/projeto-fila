// src/services/novidadesService.js
// Coleção `novidades`. Leitura: usuário logado (só as publicadas); gravação: só Super Admin. Nunca se apaga: despublica.
import { db } from '../config/firebase.js';
import { collection, doc, getDocs, query, where, setDoc, addDoc, writeBatch } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

/** `todas: true` (Super Admin) traz também os rascunhos. */
export async function carregarNovidades({ todas = false } = {}) {
    const col = collection(db, 'novidades');
    const snap = await getDocs(todas ? col : query(col, where('publicado', '==', true)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function salvarNovidade(id, docDados) {
    const agora = Date.now();
    if (id) { await setDoc(doc(db, 'novidades', id), { ...docDados, atualizadoMs: agora }, { merge: true }); return id; }
    const r = await addDoc(collection(db, 'novidades'), { ...docDados, criadoMs: agora, atualizadoMs: agora });
    return r.id;
}

/** Histórico inicial: grava só as entradas cujo id fixo ainda não existe (não sobrescreve o que o João editou). */
export async function semearNovidades(itens, existentes = []) {
    const tem = new Set(existentes.map((e) => e.id));
    const novos = itens.filter((i) => !tem.has(i.id));
    if (!novos.length) return 0;
    const b = writeBatch(db), agora = Date.now();
    novos.forEach(({ id, ...d }) => b.set(doc(db, 'novidades', id), { ...d, criadoMs: agora, atualizadoMs: agora }));
    await b.commit();
    return novos.length;
}
