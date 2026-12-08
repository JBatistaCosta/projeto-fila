// src/services/clinicaService.js
// Leitura da clínica e da equipe (Firestore, só leitura) e chamadas às Functions que gravam
// (criarClinica, gerenciarMembroClinica). O cliente nunca escreve em clinicas/ (ver firestore.rules).
import { db, functions } from '../config/firebase.js';
import { doc, getDoc, getDocs, collection } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { httpsCallable } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js';

/** { superAdmin, clinicaId } do perfil do usuário. `clinicaId` é só um atalho: a leitura da clínica confere o vínculo. */
export async function carregarPerfilClinica(uid) {
    const s = await getDoc(doc(db, 'user_profiles', uid));
    const d = s.exists() ? s.data() : {};
    return { superAdmin: d.isSuperAdmin === true, clinicaId: d.clinicaId || '' };
}

/** Clínica + equipe, ou null se o usuário não for membro ativo (a regra nega a leitura). */
export async function carregarClinica(clinicaId, uid) {
    if (!clinicaId) return null;
    try {
        const [c, eu, todos] = await Promise.all([
            getDoc(doc(db, 'clinicas', clinicaId)),
            getDoc(doc(db, 'clinicas', clinicaId, 'membros', uid)),
            getDocs(collection(db, 'clinicas', clinicaId, 'membros')),
        ]);
        if (!c.exists()) return null;
        return { id: clinicaId, ...c.data(), membros: todos.docs.map((x) => ({ uid: x.id, ...x.data() })), eu: eu.exists() ? { uid, ...eu.data() } : null };
    } catch (e) {
        if (e && e.code === 'permission-denied') return null;
        throw e;
    }
}

const chamar = async (nome, dados) => (await httpsCallable(functions, nome)(dados)).data;
export const criarClinica = (dados) => chamar('criarClinica', dados);
export const gerenciarMembro = (dados) => chamar('gerenciarMembroClinica', dados);

// ── Salas (etapa 2): a regra do Firestore deixa só o admin gravar; ninguém apaga (desativa com ativa=false) ──
import { addDoc, setDoc, updateDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

const salasRef = (clinicaId) => collection(db, 'clinicas', clinicaId, 'salas');

export async function listarSalas(clinicaId) {
    return (await getDocs(salasRef(clinicaId))).docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function criarSala(clinicaId, sala) {
    const r = await addDoc(salasRef(clinicaId), { ...sala, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() });
    return r.id;
}
export async function atualizarSala(clinicaId, id, sala) {
    await updateDoc(doc(db, 'clinicas', clinicaId, 'salas', id), { ...sala, atualizadoEm: serverTimestamp() });
}
export const alternarSala = (clinicaId, id, ativa) => atualizarSala(clinicaId, id, { ativa });
