// src/services/revisaoCalculadorasService.js
// Revisões clínicas das calculadoras (clinical_reviews). Leitura: usuário logado; gravação: só Super Admin (regras do Firestore).
import { db, auth } from '../config/firebase.js';
import { collection, doc, getDocs, writeBatch, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

/** Todas as revisões: { idCalculadora: documento }. Erro de leitura devolve vazio (tudo "a conferir"). */
export async function carregarRevisoes() {
    try {
        const snap = await getDocs(collection(db, 'clinical_reviews'));
        const r = {}; snap.forEach(d => { r[d.id] = d.data(); });
        return r;
    } catch (e) { console.warn('Revisões das calculadoras: indisponíveis (', e?.code || e?.message, ')'); return {}; }
}

/** Histórico de uma calculadora, do mais novo para o mais antigo. */
export async function carregarHistorico(idCalc, max = 300) {
    const snap = await getDocs(query(collection(db, 'clinical_reviews', idCalc, 'historico'), orderBy('quando_ms', 'desc'), limit(max)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/** Grava o documento da calculadora e as linhas de histórico, juntos. */
export async function salvarRevisao(idCalc, docNovo, linhas) {
    const b = writeBatch(db);
    b.set(doc(db, 'clinical_reviews', idCalc), { ...docNovo, atualizado_por: auth.currentUser?.uid || null });
    for (const l of linhas) b.set(doc(collection(db, 'clinical_reviews', idCalc, 'historico')), { ...l, uid: auth.currentUser?.uid || null });
    await b.commit();
}
