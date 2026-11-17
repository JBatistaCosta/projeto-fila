// src/services/medicoSoloService.js
// Dados do médico no módulo Prescrição (sem unidade): perfil profissional e locais de atendimento.
// Tudo fica sob user_profiles/{uid}; só o próprio médico lê e escreve (ver firestore.rules).
import { db, storage } from '../config/firebase.js';
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js';
import {
    collection, doc, getDoc, getDocs, setDoc, addDoc, deleteDoc, serverTimestamp, query, where, orderBy, limit, writeBatch,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { normalizarLocal } from '../utils/locaisMedico.js';
import { normalizarPaciente } from '../utils/pacientesMedico.js';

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
        nomeImpressao: ['maiusculas', 'digitado', 'capitalizado'].includes(p.nomeImpressao) ? p.nomeImpressao : 'maiusculas',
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

export async function excluirLocal(uid, id, caminhosImagens = []) {
    await deleteDoc(doc(locaisRef(uid), id));
    await Promise.all(caminhosImagens.filter(Boolean).map(apagarImagem));
}

/** Envia a imagem de um canto do cabeçalho. Devolve `{ url, path }`. Só o próprio médico escreve em `medicos/{uid}` (storage.rules). */
export async function enviarImagemLocal(uid, localId, lado, blob) {
    const ext = blob.type === 'image/png' ? 'png' : 'jpg';
    const path = `medicos/${uid}/locais/${localId}/${lado}_${Date.now()}.${ext}`;
    const snap = await uploadBytes(storageRef(storage, path), blob, { contentType: blob.type });
    return { url: await getDownloadURL(snap.ref), path };
}

/** Apaga uma imagem enviada antes; se já não existir, segue em frente. */
export async function apagarImagem(path) {
    try { await deleteObject(storageRef(storage, path)); } catch (e) { console.warn('[Prescrição] imagem não apagada:', e?.code || e); }
}

// --- Pacientes e histórico de receitas do médico (user_profiles/{uid}/pacientes e /receitas_emitidas) ---
const pacientesRef = (uid) => collection(db, 'user_profiles', uid, 'pacientes');
const receitasRef = (uid) => collection(db, 'user_profiles', uid, 'receitas_emitidas');

export async function listarPacientes(uid) {
    const snap = await getDocs(pacientesRef(uid));
    return snap.docs.map(d => ({ id: d.id, ...normalizarPaciente(d.data()), atualizadoMs: d.data().atualizado_em?.toMillis?.() || 0 }));
}

/** Cria (sem id) ou atualiza (com id) um paciente. Devolve o id. */
export async function salvarPaciente(uid, paciente, id = null) {
    const dados = { ...normalizarPaciente(paciente), atualizado_em: serverTimestamp() };
    if (id) { await setDoc(doc(pacientesRef(uid), id), dados, { merge: true }); return id; }
    const ref = await addDoc(pacientesRef(uid), { ...dados, criado_em: serverTimestamp() });
    return ref.id;
}

/** Apaga o paciente e o histórico de receitas e atestados dele. */
export async function excluirPaciente(uid, id) {
    const hist = await getDocs(query(receitasRef(uid), where('pacienteId', '==', id)));
    const lote = writeBatch(db);
    hist.docs.forEach(d => lote.delete(d.ref));
    const atest = await getDocs(query(atestadosRef(uid), where('pacienteId', '==', id)));
    atest.docs.forEach(d => lote.delete(d.ref));
    const exames = await getDocs(query(examesRef(uid), where('pacienteId', '==', id)));
    exames.docs.forEach(d => lote.delete(d.ref));
    lote.delete(doc(pacientesRef(uid), id));
    await lote.commit();
}

/** Grava (ou atualiza) um registro do histórico. O id fixo faz reimprimir a mesma receita não duplicar. */
export async function registrarReceita(uid, registro, id) {
    await setDoc(doc(receitasRef(uid), id), { ...registro, criado_em: serverTimestamp() }, { merge: true });
}

/** Receitas de um paciente, da mais recente para a mais antiga. */
export async function listarReceitasDoPaciente(uid, pacienteId) {
    const snap = await getDocs(query(receitasRef(uid), where('pacienteId', '==', pacienteId)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.emitida_em_ms || 0) - (a.emitida_em_ms || 0));
}

/** Últimas receitas emitidas, de qualquer paciente. */
export async function listarReceitasRecentes(uid, quantas = 10) {
    const snap = await getDocs(query(receitasRef(uid), orderBy('emitida_em_ms', 'desc'), limit(quantas)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// --- Atestados emitidos (user_profiles/{uid}/atestados_emitidos) ---
const atestadosRef = (uid) => collection(db, 'user_profiles', uid, 'atestados_emitidos');
const examesRef = (uid) => collection(db, 'user_profiles', uid, 'exames_emitidos');

/** Ids dos pacientes que têm receita, atestado ou exame emitido (lê as três coleções; usar só sob demanda). */
export async function idsPacientesComHistorico(uid) {
    const ids = new Set();
    for (const ref of [receitasRef(uid), atestadosRef(uid), examesRef(uid)]) {
        const snap = await getDocs(ref);
        snap.docs.forEach(d => { const id = d.data().pacienteId; if (id) ids.add(id); });
    }
    return ids;
}

/** Grava um atestado emitido (impresso). */
export async function registrarAtestado(uid, registro, id) {
    await setDoc(doc(atestadosRef(uid), id), { ...registro, criado_em: serverTimestamp() }, { merge: true });
}

/** Atestados de um paciente, do mais recente para o mais antigo. */
export async function listarAtestadosDoPaciente(uid, pacienteId) {
    const snap = await getDocs(query(atestadosRef(uid), where('pacienteId', '==', pacienteId)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.emitida_em_ms || 0) - (a.emitida_em_ms || 0));
}

/** Últimos atestados emitidos, de qualquer paciente. */
export async function listarAtestadosRecentes(uid, quantas = 10) {
    const snap = await getDocs(query(atestadosRef(uid), orderBy('emitida_em_ms', 'desc'), limit(quantas)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/** Grava (ou atualiza) um pedido de exames. O id fixo por abertura da janela evita linhas repetidas ao salvar duas vezes. */
export async function registrarExame(uid, registro, id) {
    await setDoc(doc(examesRef(uid), id), { ...registro, criado_em: serverTimestamp() }, { merge: true });
}

/** Pedidos de exames de um paciente, do mais recente para o mais antigo. */
export async function listarExamesDoPaciente(uid, pacienteId) {
    const snap = await getDocs(query(examesRef(uid), where('pacienteId', '==', pacienteId)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.emitida_em_ms || 0) - (a.emitida_em_ms || 0));
}

/** Últimos pedidos de exames, de qualquer paciente. */
export async function listarExamesRecentes(uid, quantas = 10) {
    const snap = await getDocs(query(examesRef(uid), orderBy('emitida_em_ms', 'desc'), limit(quantas)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
