// src/services/medicoSoloService.js
// Dados do médico no módulo Prescrição (sem unidade): perfil profissional e locais de atendimento.
// Tudo fica sob user_profiles/{uid}; só o próprio médico lê e escreve (ver firestore.rules).
import { db } from '../config/firebase.js';
import {
    collection, doc, getDoc, getDocs, setDoc, addDoc, deleteDoc, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { normalizarLocal } from '../utils/locaisMedico.js';

const locaisRef = (uid) => collection(db, 'user_profiles', uid, 'locais_atendimento');

/** Dados do profissional (nome, CRM, UF, conselho, CPF) gravados no perfil; `{}` se ainda não houver. */
export async function carregarProfissional(uid) {
    const snap = await getDoc(doc(db, 'user_profiles', uid));
    return snap.exists() ? (snap.data().profissional || {}) : {};
}

export async function salvarProfissional(uid, p) {
    const limpo = {
        name: String(p.name || '').trim(),
        crm: String(p.crm || '').trim(),
        uf: String(p.uf || '').trim().toUpperCase(),
        councilCustomAcronym: String(p.councilCustomAcronym || '').trim(),
        cpf: String(p.cpf || '').trim(),
        // Contato do próprio médico com o sistema: NUNCA vai para a receita (a receita usa o telefone do local)
        email: String(p.email || '').trim(),
        telefone_contato: String(p.telefone_contato || '').trim(),
    };
    await setDoc(doc(db, 'user_profiles', uid), { profissional: limpo, prescricao_solo: true }, { merge: true });
    return limpo;
}

export async function listarLocais(uid) {
    const snap = await getDocs(locaisRef(uid));
    return snap.docs
        .map(d => ({ id: d.id, ...normalizarLocal(d.data()) }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Cria (sem id) ou atualiza (com id) um local. Devolve o id. */
export async function salvarLocal(uid, local, id = null) {
    const dados = { ...normalizarLocal(local), atualizado_em: serverTimestamp() };
    if (id) { await setDoc(doc(locaisRef(uid), id), dados, { merge: true }); return id; }
    const ref = await addDoc(locaisRef(uid), { ...dados, criado_em: serverTimestamp() });
    return ref.id;
}

export async function excluirLocal(uid, id) {
    await deleteDoc(doc(locaisRef(uid), id));
}
