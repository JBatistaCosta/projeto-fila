// src/services/posologiasBulaService.js
// Posologias gerais sugeridas a partir das bulas (posologias_bula) e leitura das bulas já coletadas (bula_texts).
// Leitura: usuário logado; gravação: só Super Admin (firestore.rules).
import { db } from '../config/firebase.js';
import { collection, doc, getDocs, writeBatch, query, orderBy, limit, startAfter, documentId } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

/** Todas as sugestões já organizadas: { idBula: documento }. */
export async function carregarSugestoes() {
    const snap = await getDocs(collection(db, 'posologias_bula'));
    const r = {}; snap.forEach((d) => { r[d.id] = d.data(); });
    return r;
}

/** Grava os documentos em blocos de até 400. `itens`: [{ id, doc }]. */
export async function salvarSugestoes(itens) {
    for (let i = 0; i < itens.length; i += 400) {
        const b = writeBatch(db);
        itens.slice(i, i + 400).forEach(({ id, doc: d }) => b.set(doc(db, 'posologias_bula', id), d));
        await b.commit();
    }
}

/**
 * Lê as PRÓXIMAS `n` bulas do banco (bula_texts), em ordem de identificador, a partir de `depois` (último id lido).
 * Cada bula pode ser grande: por isso poucas por vez. Devolve { bulas:[{id,name,source,audience,bula_date,sections}], ultimo }.
 */
export async function lerBulasDoBanco({ n = 30, depois = null } = {}) {
    const q = depois
        ? query(collection(db, 'bula_texts'), orderBy(documentId()), startAfter(depois), limit(n))
        : query(collection(db, 'bula_texts'), orderBy(documentId()), limit(n));
    const snap = await getDocs(q);
    const bulas = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return { bulas, ultimo: snap.docs.length ? snap.docs[snap.docs.length - 1].id : depois, acabou: snap.docs.length < n };
}

/** Pede à IA (Gemini, saída estruturada) para interpretar trechos de bula. Só Super Admin; só texto público de bula. Devolve { itens, tokens_in, tokens_out, modelo }. */
export async function interpretarTrechosComIA({ trechos, nome = '', fonte = 'bula' }) {
    const [{ functions }, { httpsCallable }] = await Promise.all([
        import('../config/firebase.js'),
        import('https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js'),
    ]);
    return (await httpsCallable(functions, 'interpretarPosologiasIA', { timeout: 120000 })({ trechos, nome, fonte })).data;
}

async function chamar(nome, dados, timeout = 120000) {
    const [{ functions }, { httpsCallable }] = await Promise.all([
        import('../config/firebase.js'),
        import('https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js'),
    ]);
    return (await httpsCallable(functions, nome, { timeout })(dados)).data;
}

/** PCDTs do gov.br (só Super Admin): lista os PDFs de uma letra do índice. */
export const listarProtocolosGov = (letra) => chamar('listarProtocolosGov', { letra });
/** Baixa um PDF permitido do gov.br; devolve { nome, bytes, base64 }. */
export const baixarProtocoloGov = (url) => chamar('baixarProtocoloGov', { url });
