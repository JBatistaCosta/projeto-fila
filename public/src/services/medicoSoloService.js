// src/services/medicoSoloService.js
// Dados do médico no módulo Prescrição (sem unidade): perfil profissional e locais de atendimento.
// Tudo fica sob user_profiles/{uid}; só o próprio médico lê e escreve (ver firestore.rules).
import { db, storage } from '../config/firebase.js';
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js';
import {
    collection, doc, getDoc, getDocs, setDoc, addDoc, deleteDoc, serverTimestamp, query, where, orderBy, limit, writeBatch,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { normalizarLocal } from '../utils/locaisMedico.js';
import { normalizarPaciente, nascimentoDoTermo } from '../utils/pacientesMedico.js';
import { chavesIndice, chavesConsulta, VERSAO_INDICE, MAX_CANDIDATOS } from '../utils/indiceBusca.js';

const locaisRef = (uid) => collection(db, 'user_profiles', uid, 'locais_atendimento');

/** Dados do profissional (nome, CRM, UF, conselho, CPF) gravados no perfil; `{}` se ainda não houver. */
export async function carregarProfissional(uid) {
    const snap = await getDoc(doc(db, 'user_profiles', uid));
    return snap.exists() ? (snap.data().profissional || {}) : {};
}

/** Local de atendimento em uso, guardado na conta (vale em qualquer navegador e não some ao limpar o navegador); '' se ainda não escolheu. */
export async function carregarLocalAtivo(uid) {
    const snap = await getDoc(doc(db, 'user_profiles', uid));
    return snap.exists() ? String(snap.data().prescricao_local_ativo || '') : '';
}

export async function salvarLocalAtivo(uid, localId) {
    await setDoc(doc(db, 'user_profiles', uid), { prescricao_local_ativo: String(localId || '') }, { merge: true });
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

const paraPaciente = (d) => ({ id: d.id, ...normalizarPaciente(d.data()), atualizadoMs: d.data().atualizado_em?.toMillis?.() || 0 });

/** TODOS os pacientes (leitura inteira). Usar só sob demanda explícita (ex.: Buscar duplicados) e no preenchimento do índice. */
export async function listarPacientes(uid) {
    const snap = await getDocs(pacientesRef(uid));
    return snap.docs.map(paraPaciente);
}

/** Um paciente pelo id (null se não existir). */
export async function carregarPaciente(uid, id) {
    const snap = await getDoc(doc(pacientesRef(uid), id));
    return snap.exists() ? paraPaciente(snap) : null;
}

/**
 * Candidatos de uma busca, pelo índice `buscaChaves` (não lê todos os pacientes). Devolve até MAX_CANDIDATOS;
 * `truncado` avisa que havia mais (o médico deve refinar a busca). A classificação fina fica em `buscarPacientes`.
 */
export async function buscarCandidatosPacientes(uid, termo) {
    const chaves = chavesConsulta(termo, nascimentoDoTermo(termo));
    if (!chaves.length) return { pacientes: [], truncado: false };
    const snap = await getDocs(query(pacientesRef(uid), where('buscaChaves', 'array-contains-any', chaves), limit(MAX_CANDIDATOS + 1)));
    const docs = snap.docs.slice(0, MAX_CANDIDATOS);
    return { pacientes: docs.map(paraPaciente), truncado: snap.docs.length > MAX_CANDIDATOS };
}

/**
 * Garante o índice de busca em todos os pacientes (uma vez por versão do índice; marca em user_profiles/{uid}.pacientesIndiceV).
 * Pacientes salvos depois já nascem com as chaves (salvarPaciente). Devolve quantos foram atualizados.
 */
export async function garantirIndicePacientes(uid) {
    const perfilRef = doc(db, 'user_profiles', uid);
    const perfil = await getDoc(perfilRef);
    if ((perfil.exists() ? perfil.data().pacientesIndiceV : 0) >= VERSAO_INDICE) return 0;
    const snap = await getDocs(pacientesRef(uid));
    let feitos = 0;
    let lote = writeBatch(db);
    let noLote = 0;
    for (const d of snap.docs) {
        const chaves = chavesIndice(normalizarPaciente(d.data()));
        lote.set(d.ref, { buscaChaves: chaves }, { merge: true });
        feitos++;
        if (++noLote >= 400) { await lote.commit(); lote = writeBatch(db); noLote = 0; }
    }
    if (noLote) await lote.commit();
    await setDoc(perfilRef, { pacientesIndiceV: VERSAO_INDICE }, { merge: true });
    return feitos;
}

/** Cria (sem id) ou atualiza (com id) um paciente. Devolve o id. */
export async function salvarPaciente(uid, paciente, id = null) {
    const limpo = normalizarPaciente(paciente);
    const dados = { ...limpo, buscaChaves: chavesIndice(limpo), atualizado_em: serverTimestamp() };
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
    const envios = await getDocs(query(enviosRef(uid), where('pacienteId', '==', id)));
    envios.docs.forEach(d => lote.delete(d.ref));
    const docs = await getDocs(query(documentosRef(uid), where('pacienteId', '==', id)));
    docs.docs.forEach(d => lote.delete(d.ref));
    const laudos = await getDocs(query(laudosUsRef(uid), where('pacienteId', '==', id)));
    laudos.docs.forEach(d => lote.delete(d.ref));
    const coletas = await getDocs(coletasRef(uid, id));
    coletas.docs.forEach(d => lote.delete(d.ref));
    lote.delete(doc(pacientesRef(uid), id));
    await lote.commit();
}

// --- Resultados laboratoriais (user_profiles/{uid}/pacientes/{pid}/coletas) ---
const coletasRef = (uid, pacienteId) => collection(db, 'user_profiles', uid, 'pacientes', pacienteId, 'coletas');

/** Coletas de um paciente (mais antigas primeiro). */
export async function listarColetas(uid, pacienteId) {
    const snap = await getDocs(coletasRef(uid, pacienteId));
    return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.data || '').localeCompare(b.data || '') || (a.criado_em_ms || 0) - (b.criado_em_ms || 0));
}

/** Grava (cria ou substitui) uma coleta já normalizada (utils/resultadosLab.js). Devolve o id. */
export async function salvarColeta(uid, pacienteId, coleta, id = '') {
    const agora = Date.now();
    const docId = id || `co_${agora}_${Math.random().toString(36).slice(2, 8)}`;
    const dados = { ...coleta, atualizado_em_ms: agora, ...(id ? {} : { criado_em_ms: agora }) };
    await setDoc(doc(coletasRef(uid, pacienteId), docId), dados, { merge: true });
    return docId;
}

export async function excluirColeta(uid, pacienteId, id) {
    await deleteDoc(doc(coletasRef(uid, pacienteId), id));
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
const enviosRef = (uid) => collection(db, 'user_profiles', uid, 'envios_documentos');

/** Registra um envio de documento ao paciente (quando, para quem, canal). Não guarda o conteúdo do documento. */
export async function registrarEnvioDocumento(uid, registro) {
    await addDoc(enviosRef(uid), { ...registro, criado_em: serverTimestamp() });
}

/** Marca como revogados os registros de envio que usam esse link. */
export async function marcarEnvioRevogado(uid, linkId) {
    const snap = await getDocs(query(enviosRef(uid), where('linkId', '==', linkId)));
    await Promise.all(snap.docs.map(d => setDoc(d.ref, { revogado: true }, { merge: true })));
}

/** Envios de documentos feitos para um paciente, do mais recente para o mais antigo. */
export async function listarEnviosDoPaciente(uid, pacienteId) {
    const snap = await getDocs(query(enviosRef(uid), where('pacienteId', '==', pacienteId)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.enviado_em_ms || 0) - (a.enviado_em_ms || 0));
}

/** Últimos envios do médico (todos os pacientes), do mais recente para o mais antigo. */
export async function listarEnviosRecentes(uid, max = 200) {
    const snap = await getDocs(query(enviosRef(uid), orderBy('enviado_em_ms', 'desc'), limit(max)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// --- Modelos pessoais de pedido de exames (user_profiles/{uid}/modelos_exames) ---
const modelosExamesRef = (uid) => collection(db, 'user_profiles', uid, 'modelos_exames');

/** Modelos pessoais de um tipo ('lab' | 'imagem'). */
export async function listarModelosExames(uid, tipo) {
    const snap = await getDocs(query(modelosExamesRef(uid), where('tipo', '==', tipo)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/** Grava um modelo novo (devolve o id) ou, com `id`, substitui o existente. */
export async function salvarModeloExame(uid, modelo, id = null) {
    if (id) { await setDoc(doc(db, 'user_profiles', uid, 'modelos_exames', id), { ...modelo, atualizado_em: serverTimestamp() }, { merge: true }); return id; }
    const r = await addDoc(modelosExamesRef(uid), { ...modelo, criado_em: serverTimestamp() });
    return r.id;
}

export async function excluirModeloExame(uid, id) {
    await deleteDoc(doc(db, 'user_profiles', uid, 'modelos_exames', id));
}

const atestadosRef = (uid) => collection(db, 'user_profiles', uid, 'atestados_emitidos');
const examesRef = (uid) => collection(db, 'user_profiles', uid, 'exames_emitidos');
const laudosUsRef = (uid) => collection(db, 'user_profiles', uid, 'laudos_us');
const documentosRef = (uid) => collection(db, 'user_profiles', uid, 'documentos_emitidos');

/** Grava um documento personalizado emitido (curva glicêmica, curva pressórica...). */
export async function registrarDocumento(uid, registro, id) {
    await setDoc(doc(documentosRef(uid), id), { ...registro, criado_em: serverTimestamp() }, { merge: true });
}

/** Grava um laudo de ultrassonografia emitido (guarda o estado do formulário, para reabrir e reimprimir). */
export async function registrarLaudoUs(uid, registro, id) {
    await setDoc(doc(laudosUsRef(uid), id), { ...registro, criado_em: serverTimestamp() }, { merge: true });
}

/** Últimos laudos de ultrassonografia emitidos, de qualquer paciente. */
export async function listarLaudosUsRecentes(uid, quantas = 10) {
    const snap = await getDocs(query(laudosUsRef(uid), orderBy('emitida_em_ms', 'desc'), limit(quantas)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// --- Modelos pessoais de laudo de ultrassonografia (user_profiles/{uid}/modelos_laudo_us) ---
const modelosLaudoUsRef = (uid) => collection(db, 'user_profiles', uid, 'modelos_laudo_us');

export async function listarModelosLaudoUs(uid) {
    const snap = await getDocs(modelosLaudoUsRef(uid));
    return snap.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => String(a.titulo || '').localeCompare(String(b.titulo || ''), 'pt-BR'));
}

/** Grava um modelo novo (devolve o id) ou, com `id`, substitui o existente. */
export async function salvarModeloLaudoUs(uid, modelo, id = null) {
    if (id) { await setDoc(doc(db, 'user_profiles', uid, 'modelos_laudo_us', id), { ...modelo, atualizado_em: serverTimestamp() }); return id; }
    const r = await addDoc(modelosLaudoUsRef(uid), { ...modelo, criado_em: serverTimestamp() });
    return r.id;
}

export async function excluirModeloLaudoUs(uid, id) {
    await deleteDoc(doc(db, 'user_profiles', uid, 'modelos_laudo_us', id));
}

// --- Modelos de documento criados pelo médico (user_profiles/{uid}/modelos_documento) ---
const modelosDocumentoRef = (uid) => collection(db, 'user_profiles', uid, 'modelos_documento');

export async function listarModelosDocumento(uid) {
    const snap = await getDocs(modelosDocumentoRef(uid));
    return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
}

/** Grava um modelo novo (devolve o id) ou, com `id`, substitui o existente. */
export async function salvarModeloDocumento(uid, modelo, id = null) {
    if (id) { await setDoc(doc(db, 'user_profiles', uid, 'modelos_documento', id), { ...modelo, atualizado_em: serverTimestamp() }, { merge: true }); return id; }
    const r = await addDoc(modelosDocumentoRef(uid), { ...modelo, criado_em: serverTimestamp() });
    return r.id;
}

export async function excluirModeloDocumento(uid, id) {
    await deleteDoc(doc(db, 'user_profiles', uid, 'modelos_documento', id));
}

/** Últimos documentos personalizados emitidos, de qualquer paciente. */
export async function listarDocumentosRecentes(uid, quantas = 10) {
    const snap = await getDocs(query(documentosRef(uid), orderBy('emitida_em_ms', 'desc'), limit(quantas)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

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
