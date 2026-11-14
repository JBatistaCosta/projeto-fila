// src/services/catalogoExamesService.js
// Catálogo de exames (TUSS/SUS) publicado pelo Super Admin em exam_catalog/lab e exam_catalog/imagem.
// Sem documento (ou documento inválido/erro de leitura), cada tela usa o catálogo embutido (public/src/data/exames*Tuss.js).

import { db, auth } from '../config/firebase.js';
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs, query, where, limit } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { LAB_FREQUENTES, LAB_CATALOGO } from '../data/examesLabTuss.js';
import { IMAGEM_CATALOGO } from '../data/examesImagemTuss.js';
import { deDocumento, paraDocumento, tuplasParaItens, montarLab, montarImagem, deDocumentoPacotes, pacotesParaDocumento } from '../utils/examesCatalogo.js';

const TIPOS = ['lab', 'imagem'];
let cache = null;   // { lab: {itens|null, meta}, imagem: {...} } — uma leitura por abertura da página

/** Catálogo embutido (itens planos). */
export function embutido(tipo) {
    if (tipo === 'lab') {
        return tuplasParaItens([...LAB_FREQUENTES.flatMap(([, l]) => l), ...LAB_CATALOGO]).sort((a, b) => (a.t < b.t ? -1 : 1));
    }
    return tuplasParaItens(IMAGEM_CATALOGO, { imagem: true });
}

async function lerUm(tipo) {
    try {
        const snap = await getDoc(doc(db, 'exam_catalog', tipo));
        if (!snap.exists()) return { itens: null, meta: null };
        const d = snap.data();
        const itens = deDocumento(d);
        return { itens, meta: itens ? { fonte: d.fonte, versao: d.versao, atualizado_em_ms: d.atualizado_em_ms, total: d.total } : null };
    } catch (e) {
        console.warn('Catálogo de exames: usando o embutido (', e?.code || e?.message, ')');
        return { itens: null, meta: null };
    }
}

async function lerPacotes() {
    try {
        const snap = await getDoc(doc(db, 'exam_catalog', 'pacotes'));
        return snap.exists() ? deDocumentoPacotes(snap.data()) : [];
    } catch (e) { return []; }
}

/** Lê os catálogos e os pacotes (com cache). Sempre devolve algo utilizável. */
export async function carregarCatalogoExames({ recarregar = false } = {}) {
    if (cache && !recarregar) return cache;
    const [lab, imagem, pacotes] = await Promise.all([...TIPOS.map(lerUm), lerPacotes()]);
    cache = { lab, imagem, pacotes };
    return cache;
}

/** Pronto para as telas: lab {frequentes, resto} e imagem [tuplas] (ou null = usar o embutido). */
export async function catalogoParaTelas() {
    const c = await carregarCatalogoExames();
    return {
        lab: c.lab.itens ? montarLab(c.lab.itens) : null,
        imagem: c.imagem.itens ? montarImagem(c.imagem.itens) : null,
        pacotes: c.pacotes || [],
    };
}

/** Publica (substitui) o catálogo de um tipo. Regras do Firestore: só SuperAdmin escreve. */
export async function publicarCatalogo(tipo, itens, { fonte, versao } = {}) {
    await setDoc(doc(db, 'exam_catalog', tipo), paraDocumento(itens, { fonte, versao, por: auth.currentUser?.uid || null }));
    cache = null;
}

/** Volta ao catálogo embutido apagando o publicado. */
export async function restaurarEmbutido(tipo) {
    await deleteDoc(doc(db, 'exam_catalog', tipo));
    cache = null;
}

/** Publica (substitui) a lista de pacotes. */
export async function publicarPacotes(pacotes) {
    await setDoc(doc(db, 'exam_catalog', 'pacotes'), pacotesParaDocumento(pacotes, { por: auth.currentUser?.uid || null }));
    cache = null;
}

/**
 * Quais destes códigos CID-10 existem no catálogo oficial (official_cid10_catalog)? Código completo (E11.9) ou categoria
 * (E11: vale se houver algum código que comece com ela). Devolve o conjunto dos que existem.
 */
export async function conferirCid10(codigos) {
    const lista = [...new Set(codigos)];
    const ok = new Set();
    const ref = collection(db, 'official_cid10_catalog');
    for (let i = 0; i < lista.length; i += 30) {
        const lote = lista.slice(i, i + 30);
        const snap = await getDocs(query(ref, where('code', 'in', lote)));
        snap.docs.forEach((d) => ok.add(d.data().code));
    }
    for (const c of lista.filter((x) => !ok.has(x))) {   // categoria de 3 caracteres: basta existir um código que comece com ela
        const snap = await getDocs(query(ref, where('code', '>=', c), where('code', '<', c + '\uf8ff'), limit(1)));
        if (!snap.empty) ok.add(c);
    }
    return ok;
}
