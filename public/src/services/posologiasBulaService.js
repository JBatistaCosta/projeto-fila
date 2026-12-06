// src/services/posologiasBulaService.js
// Posologias gerais sugeridas a partir das bulas (posologias_bula) e leitura das bulas já coletadas (bula_texts).
// Leitura: usuário logado; gravação: só Super Admin (firestore.rules).
import { db } from '../config/firebase.js';
import { collection, doc, getDocs, writeBatch, query, orderBy, limit, startAfter, documentId, where } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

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

/**
 * Linhas do catálogo CMED (medication_profiles) que o app liga a ESTA bula, pelo mesmo pareamento da receita
 * (índice do BulasMed + variantes por apresentação). Só leitura. Devolve [{ forma, conc, via, presentation }].
 */
export async function linhasCmedDaBula(bula) {
    const [{ normalizeText }, { bulasmedUrlPorApresentacao }, { bulaIdFromUrl }, { linhaDoPerfil }, idx, vars] = await Promise.all([
        import('../utils/medFuzzy.js'), import('../utils/bulasmed.js'), import('../utils/bulaLookup.js'), import('../utils/apresentacaoCmed.js'),
        import('../data/bulasmedIndex.js'), import('../data/bulasmedVariantes.js'),
    ]);
    const palavra = normalizeText(String(bula?.name || '').replace(/\(.*?\)/g, '')).split(' ').find((w) => w.length >= 4);
    if (!palavra) return [];
    const snap = await getDocs(query(collection(db, 'medication_profiles'), where('cmed.search_terms', 'array-contains', palavra), limit(200)));
    const ids = new Set([String(bula.id), ...(bula.aliases || []).map(String)]);
    const out = [];
    snap.forEach((d) => {
        const c = d.get('cmed') || {};
        const nomes = c.product_type === 'generico' ? [c.name, c.trade_name] : [c.trade_name, c.name];
        const dica = [c.presentation, c.concentration, c.form, c.name].filter(Boolean).join(' ');
        const url = bulasmedUrlPorApresentacao(idx.BULASMED_INDEX, vars.BULASMED_VARIANTES, idx.BULASMED_PREFIXO, nomes, dica);
        const id = url && bulaIdFromUrl(url, idx.BULASMED_PREFIXO);
        if (id && ids.has(id)) out.push(linhaDoPerfil(c));
    });
    return out;
}
